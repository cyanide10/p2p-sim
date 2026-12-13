package dispatch

import (
	"context"
	"errors"
	"log/slog"
	"sync"
	"time"

	"github.com/p2p-sim/node/internal/peers"
	"github.com/p2p-sim/node/internal/task"
)

// Config controls retry and backoff behaviour.
type Config struct {
	MaxAttempts    int           // total tries per task before it is permanently failed
	BackoffInitial time.Duration // pause after a peer's first consecutive failure
	BackoffMax     time.Duration // cap for the doubling backoff
}

// MaxWorkersPerPeer caps how many tasks one run keeps in flight on a single
// peer. The real limit is the peer's own slot count: a full node answers
// "busy" and the extra worker retires. The cap only bounds goroutines.
const MaxWorkersPerPeer = 256

// growAfter is how long a task must run before its worker starts another one
// beside it. Refusals ("busy", "not sharing") return well within it, even
// across the internet. A variable so tests can shorten it.
var growAfter = 500 * time.Millisecond

// Dispatcher runs tasks with an adaptive pool of workers per peer. Each peer
// starts with one worker; until the peer first answers "busy" (all its slots
// are taken, by this run or any other), every task still running after
// growAfter while work is queued adds another, so a node fills its slots in
// seconds even when each task takes minutes. After that, every task it completes adds one more
// try, in case slots freed up. A busy or
// failing peer sheds workers back down to one, which then backs off and
// waits for /health as before. Workers pull from a shared queue, so a task
// that fails on one peer is requeued and picked up by whichever peer is free
// next. Nothing needs to know a peer's size: a 2-core laptop and a 64-core
// server each fill up to their own slot count.
type Dispatcher struct {
	Client PeerClient
	Config Config
	Logger *slog.Logger
}

// Run dispatches every task in tr across peerList and blocks until each task
// is complete or permanently failed, or ctx ends (remaining tasks are then
// marked failed). It returns the wall-clock duration of the run.
func (d *Dispatcher) Run(ctx context.Context, peerList []peers.Peer, tr *Tracker) time.Duration {
	return d.run(ctx, peerList, tr, MaxWorkersPerPeer)
}

// RunSerial runs every task on one peer, one at a time. It measures what the
// work costs without parallelism (the M/M/1 serial baseline).
func (d *Dispatcher) RunSerial(ctx context.Context, peer peers.Peer, tr *Tracker) time.Duration {
	return d.run(ctx, []peers.Peer{peer}, tr, 1)
}

// peerPool is one peer's set of workers within a run.
type peerPool struct {
	peer    peers.Peer
	limit   int
	mu      sync.Mutex
	workers int
	dropped bool // stopped sharing: no new workers
	checked bool // the first worker has health-checked the peer
	full    bool // the peer answered busy: its slots are taken
}

// grow reserves a slot for one more worker, if the pool may have one.
func (p *peerPool) grow() bool {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.dropped || p.workers >= p.limit {
		return false
	}
	p.workers++
	return true
}

// growOnStart reserves a worker for the next queued task once a task has
// been running for growAfter, until the peer has answered busy once. This fills a node's slots as soon
// as the run starts, even when each task takes minutes.
func (p *peerPool) growOnStart() bool {
	p.mu.Lock()
	full := p.full
	p.mu.Unlock()
	return !full && p.grow()
}

func (p *peerPool) markFull() {
	p.mu.Lock()
	p.full = true
	p.mu.Unlock()
}

// firstCheck reports whether the caller is the peer's first worker, which
// health-checks the peer before any task. Later workers are only spawned
// after a task succeeded there, so they need no check.
func (p *peerPool) firstCheck() bool {
	p.mu.Lock()
	defer p.mu.Unlock()
	first := !p.checked
	p.checked = true
	return first
}

// shrink retires the calling worker unless it is the last one.
func (p *peerPool) shrink() bool {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.workers <= 1 {
		return false
	}
	p.workers--
	return true
}

// leave retires the calling worker unconditionally. With drop it also takes
// the peer out of the run, and reports whether this call was the one that did.
func (p *peerPool) leave(drop bool) (dropped bool) {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.workers--
	if drop && !p.dropped {
		p.dropped = true
		return true
	}
	return false
}

type runState struct {
	queue     chan Task
	done      chan struct{}
	closeDone sync.Once
	tr        *Tracker
	finishOne func()
	wg        sync.WaitGroup

	mu    sync.Mutex
	peers int // peers still in the run (not dropped)
}

// finish ends the run: every task is complete or permanently failed.
func (st *runState) finish() { st.closeDone.Do(func() { close(st.done) }) }

// drop takes pool's peer out of the run. When no peer is left, the remaining
// tasks can never run, so they fail now rather than at the phase timeout.
func (d *Dispatcher) drop(pool *peerPool, st *runState) {
	if !pool.leave(true) {
		return
	}
	st.mu.Lock()
	st.peers--
	left := st.peers
	st.mu.Unlock()
	if left == 0 {
		if n := st.tr.failUnfinished("no peer left in the run can take these tasks"); n > 0 {
			d.Logger.Warn("every peer left the run; failing its remaining tasks", "count", n)
		}
		st.finish()
	}
}

func (d *Dispatcher) run(ctx context.Context, peerList []peers.Peer, tr *Tracker, perPeer int) time.Duration {
	start := time.Now()
	tasks := tr.Tasks()

	// Capacity len(tasks) means requeueing never blocks: the queue can never
	// hold more entries than there are unfinished tasks.
	st := &runState{queue: make(chan Task, len(tasks)), done: make(chan struct{}), tr: tr, peers: len(peerList)}
	for _, t := range tasks {
		st.queue <- t
	}

	var mu sync.Mutex
	remaining := len(tasks)
	st.finishOne = func() {
		mu.Lock()
		defer mu.Unlock()
		remaining--
		if remaining == 0 {
			st.finish()
		}
	}
	if remaining == 0 {
		st.finish()
	}

	runCtx, cancel := context.WithCancel(ctx)
	defer cancel()

	for _, p := range peerList {
		pool := &peerPool{peer: p, limit: max(perPeer, 1)}
		if pool.grow() {
			d.spawn(runCtx, pool, st)
		}
	}

	select {
	case <-st.done:
	case <-ctx.Done():
		d.Logger.Warn("dispatch stopped before all tasks finished", "reason", ctx.Err())
	}
	cancel()
	st.wg.Wait()

	if ctx.Err() != nil {
		if n := tr.failUnfinished("dispatch stopped before completion: " + ctx.Err().Error()); n > 0 {
			d.Logger.Warn("marked unfinished tasks failed", "count", n)
		}
	}
	return time.Since(start)
}

// spawn starts a worker whose place in pool was already reserved by grow.
func (d *Dispatcher) spawn(ctx context.Context, pool *peerPool, st *runState) {
	st.wg.Add(1)
	go func() {
		defer st.wg.Done()
		d.worker(ctx, pool, st)
	}()
}

func (d *Dispatcher) worker(ctx context.Context, pool *peerPool, st *runState) {
	p, queue, tr := pool.peer, st.queue, st.tr
	log := d.Logger.With("peer_id", p.ID)
	streak := 0 // consecutive failures on this peer

	// Check a peer before its first task. A machine that is switched off
	// does not refuse the connection: the task would hang for the whole
	// request timeout and use up an attempt. A failed check sends the peer
	// straight into the backoff below, so it takes no task until it answers.
	if pool.firstCheck() {
		if err := d.Client.Health(ctx, p); err != nil {
			if errors.Is(err, task.ErrNotSharing) {
				log.Info("peer is not sharing, leaving it out of this run")
				d.drop(pool, st)
				return
			}
			if ctx.Err() != nil {
				pool.leave(false)
				return
			}
			log.Info("peer did not answer its health check, holding its tasks back", "error", err)
			streak = 1
		}
	}

	for {
		// A failing peer stops taking work: it waits with exponential backoff
		// and only resumes once /health answers. Without this, a dead peer
		// that fails instantly would drain the queue and burn every task's
		// retry budget.
		if streak > 0 {
			if !sleep(ctx, st.done, Backoff(streak, d.Config.BackoffInitial, d.Config.BackoffMax)) {
				pool.leave(false)
				return
			}
			if err := d.Client.Health(ctx, p); err != nil {
				if errors.Is(err, task.ErrNotSharing) {
					log.Info("peer stopped sharing, no more tasks for it in this run")
					d.drop(pool, st)
					return
				}
				streak++
				log.Debug("peer still unhealthy", "error", err, "streak", streak)
				continue
			}
			log.Info("peer healthy again, resuming dispatch", "after_failures", streak)
			streak = 0
		}

		var t Task
		select {
		case <-st.done:
			pool.leave(false)
			return
		case <-ctx.Done():
			pool.leave(false)
			return
		case t = <-queue:
		}

		attempt := tr.assign(t.TaskID, p.ID)
		tlog := log.With("task_id", t.TaskID, "seed", t.Seed, "attempt", attempt)
		tlog.Info("dispatching task")
		started := time.Now()

		// A task still running after growAfter was accepted (a refusal comes
		// back sooner): if work is waiting, start the next task beside it
		// rather than after it, which may be minutes later.
		var grow *time.Timer
		grown := make(chan struct{})
		if streak == 0 {
			grow = time.AfterFunc(growAfter, func() {
				defer close(grown)
				if len(queue) > 0 && pool.growOnStart() {
					d.spawn(ctx, pool, st)
				}
			})
		}
		res, err := d.Client.RunTask(ctx, p, t)
		if grow != nil && !grow.Stop() {
			<-grown // it already fired: let it finish spawning while this worker still counts
		}
		elapsed := time.Since(started)
		if err != nil {
			if ctx.Err() != nil {
				tr.release(t.TaskID)
				pool.leave(false)
				return
			}
			if errors.Is(err, task.ErrNotSharing) {
				// The owner switched sharing off. Nothing ran, so this is not an
				// attempt: hand the task to the other peers and stop using this
				// one for the rest of the run. The coordinator runs its own tasks
				// in-process, so at least one worker always remains.
				tr.release(t.TaskID)
				queue <- t
				tlog.Info("peer is not sharing, requeueing and dropping it from this run")
				d.drop(pool, st)
				return
			}
			if errors.Is(err, task.ErrRejected) {
				// The coordinator accepted this task, but the peer refused it
				// before running anything: it most likely runs another version.
				// Every retry there would fail the same way and burn the task's
				// attempts, so place the task elsewhere and leave this peer out.
				tr.release(t.TaskID)
				queue <- t
				tlog.Warn("peer rejected the task as invalid, requeueing and dropping it from this run; is it running a different version?",
					"error", err)
				d.drop(pool, st)
				return
			}
			if errors.Is(err, task.ErrBusy) {
				// The node refused before running anything, so this is not an
				// attempt: requeue without charging the task's retry budget.
				tr.release(t.TaskID)
				queue <- t
				pool.markFull()
				if pool.shrink() {
					// Its slots are full: this run has found the peer's size.
					tlog.Debug("node busy, retiring an extra worker")
					return
				}
				streak++
				tlog.Info("node busy, requeueing without charging an attempt")
				continue
			}
			if tr.fail(t.TaskID, err, d.Config.MaxAttempts) {
				tlog.Warn("task attempt failed, requeueing", "duration_ms", elapsed.Milliseconds(), "error", err)
				queue <- t
			} else {
				tlog.Error("task permanently failed", "duration_ms", elapsed.Milliseconds(), "error", err)
				st.finishOne()
			}
			// A failing peer falls back to one worker, which does the backoff,
			// so a dead peer does not burn many tasks' attempts at once.
			if pool.shrink() {
				return
			}
			streak++
			continue
		}

		streak = 0
		res.PeerID = p.ID
		tr.complete(t.TaskID, res)
		tlog.Info("task complete",
			"duration_ms", elapsed.Milliseconds(),
			"mean_wait_time", res.MeanWaitTime,
			"mean_queue_length", res.MeanQueueLength,
		)
		st.finishOne()
		// Work is still waiting and the peer kept up: try one more task on it at
		// once, in case slots freed up since it was full.
		if len(queue) > 0 && pool.grow() {
			d.spawn(ctx, pool, st)
		}
	}
}

// Backoff returns initial·2^(streak-1), capped at max.
func Backoff(streak int, initial, max time.Duration) time.Duration {
	d := initial
	for i := 1; i < streak; i++ {
		d *= 2
		if d >= max {
			return max
		}
	}
	if d > max {
		return max
	}
	return d
}

// sleep waits for d; it returns false if the run finished or was cancelled.
func sleep(ctx context.Context, done <-chan struct{}, d time.Duration) bool {
	timer := time.NewTimer(d)
	defer timer.Stop()
	select {
	case <-timer.C:
		return true
	case <-done:
		return false
	case <-ctx.Done():
		return false
	}
}
