package dispatch

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"

	"github.com/p2p-sim/node/internal/peers"
	"github.com/p2p-sim/node/internal/task"
)

// slotClient behaves like real nodes: each peer runs at most slots[peer]
// tasks at once and answers task.ErrBusy beyond that, without queueing.
type slotClient struct {
	slots map[string]int
	work  time.Duration

	mu      sync.Mutex
	running map[string]int
	peak    map[string]int
	done    map[string]int
}

func newSlotClient(work time.Duration, slots map[string]int) *slotClient {
	return &slotClient{slots: slots, work: work, running: map[string]int{}, peak: map[string]int{}, done: map[string]int{}}
}

func (c *slotClient) RunTask(ctx context.Context, p peers.Peer, t Task) (Result, error) {
	c.mu.Lock()
	if c.running[p.ID] >= c.slots[p.ID] {
		c.mu.Unlock()
		return Result{}, task.ErrBusy
	}
	c.running[p.ID]++
	c.peak[p.ID] = max(c.peak[p.ID], c.running[p.ID])
	c.mu.Unlock()
	select {
	case <-time.After(c.work):
	case <-ctx.Done():
	}
	c.mu.Lock()
	c.running[p.ID]--
	c.done[p.ID]++
	c.mu.Unlock()
	return okResult(t), nil
}

func (c *slotClient) Health(context.Context, peers.Peer) error { return nil }

func TestDispatcherFillsEveryPeerUpToItsSlots(t *testing.T) {
	c := newSlotClient(20*time.Millisecond, map[string]int{"small": 2, "big": 12})
	tr := NewTracker(GenerateTasks("b", 400, 1, testParams))
	started := time.Now()
	runWithTimeout(t, newDispatcher(c), peerList("small", "big"), tr)
	wall := time.Since(started)

	if got := tr.Counts(); got.Complete != 400 || got.Failed != 0 || got.FailedAttempts != 0 {
		t.Fatalf("counts = %+v", got)
	}
	if c.peak["big"] != 12 || c.peak["small"] != 2 {
		t.Fatalf("peak in flight = %v; want each peer filled to its slots (big 12, small 2)", c.peak)
	}
	if c.done["big"] < 4*c.done["small"] {
		t.Errorf("tasks done = %v; the 12-slot peer should take most of the work", c.done)
	}
	// 14 slots x 20 ms over 400 tasks is about 0.6 s; one task at a time per peer would take 4 s.
	if wall > 2*time.Second {
		t.Errorf("wall = %v; the pool did not run tasks in parallel", wall)
	}
}

func TestRunSerialKeepsOneTaskInFlight(t *testing.T) {
	c := newSlotClient(time.Millisecond, map[string]int{"self": 8})
	tr := NewTracker(GenerateTasks("b", 30, 1, testParams))
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	newDispatcher(c).RunSerial(ctx, peers.Peer{ID: "self"}, tr)
	if got := tr.Counts().Complete; got != 30 {
		t.Fatalf("complete = %d", got)
	}
	if c.peak["self"] != 1 {
		t.Fatalf("peak in flight = %d; the serial baseline must run one task at a time", c.peak["self"])
	}
}

func TestDispatcherSharesAPeerBetweenConcurrentRuns(t *testing.T) {
	// Two runs on the same 6-slot peer: together they never exceed its slots,
	// and both finish without charging attempts for the busy refusals.
	c := newSlotClient(5*time.Millisecond, map[string]int{"p": 6})
	var wg sync.WaitGroup
	trackers := []*Tracker{NewTracker(GenerateTasks("a", 120, 1, testParams)), NewTracker(GenerateTasks("b", 120, 1, testParams))}
	for _, tr := range trackers {
		wg.Add(1)
		go func(tr *Tracker) {
			defer wg.Done()
			runWithTimeout(t, newDispatcher(c), peerList("p"), tr)
		}(tr)
	}
	wg.Wait()
	for _, tr := range trackers {
		if got := tr.Counts(); got.Complete != 120 || got.FailedAttempts != 0 {
			t.Fatalf("counts = %+v", got)
		}
	}
	if c.peak["p"] != 6 {
		t.Fatalf("peak = %d; want the peer's 6 slots used", c.peak["p"])
	}
}

func TestRejectingPeerIsDroppedWithoutChargingAttempts(t *testing.T) {
	// "old" refuses every task as invalid (an older node with lower limits)
	// within a millisecond; "new" runs them. No task may fail because of "old".
	f := newFake()
	f.run["old"] = func(Task, int) (Result, error) {
		return Result{}, &PeerError{StatusCode: 400, Message: "network simulation failed (exit status 1): invalid scenario: nodes must be a list of at most 60 items"}
	}
	d := newDispatcher(f)
	d.Config.MaxAttempts = 1
	tr := NewTracker(GenerateTasks("b", 40, 1, testParams))
	runWithTimeout(t, d, peerList("old", "new"), tr)
	if c := tr.Counts(); c.Complete != 40 || c.Failed != 0 || c.FailedAttempts != 0 {
		t.Fatalf("counts = %+v", c)
	}
	if f.calls["old"] != 1 {
		t.Errorf("old peer got %d calls; it should be dropped after its first rejection", f.calls["old"])
	}
}

func TestRunEndsWhenEveryPeerRejects(t *testing.T) {
	f := newFake()
	reject := func(Task, int) (Result, error) {
		return Result{}, &PeerError{StatusCode: 400, Message: "invalid task JSON: unknown field"}
	}
	f.run["a"], f.run["b"] = reject, reject
	tr := NewTracker(GenerateTasks("b", 5, 1, testParams))
	started := time.Now()
	runWithTimeout(t, newDispatcher(f), peerList("a", "b"), tr)
	if c := tr.Counts(); c.Failed != 5 || c.FailedAttempts != 0 {
		t.Fatalf("counts = %+v", c)
	}
	if time.Since(started) > 2*time.Second {
		t.Error("the run should end as soon as no peer is left, not wait for its timeout")
	}
}

func TestOnlyPreRunRejectionsCountAsRejected(t *testing.T) {
	cases := map[string]bool{
		"network simulation failed (exit status 1): invalid scenario: nodes must be a list of at most 60 items": true,
		"invalid task JSON: json: unknown field \"x\"":                                                          true,
		"network simulation failed: signal: killed":                                                             false,
		"simulation timed out after 25s":                                                                        false,
	}
	for msg, want := range cases {
		err := error(&PeerError{StatusCode: 400, Message: msg})
		if got := errors.Is(err, task.ErrRejected); got != want {
			t.Errorf("%q: rejected = %v, want %v", msg, got, want)
		}
	}
	if errors.Is(&PeerError{StatusCode: 500, Message: "invalid scenario: x"}, task.ErrRejected) {
		t.Error("only a 400 is a rejection")
	}
}

func TestSlowTasksFillSlotsAtOnce(t *testing.T) {
	// Tasks long enough that waiting for one to finish before growing would
	// run them one or two at a time.
	old := growAfter
	growAfter = 20 * time.Millisecond
	t.Cleanup(func() { growAfter = old })
	c := newSlotClient(150*time.Millisecond, map[string]int{"big": 8})
	tr := NewTracker(GenerateTasks("b", 8, 1, testParams))
	start := time.Now()
	runWithTimeout(t, newDispatcher(c), peerList("big"), tr)
	if got := tr.Counts().Complete; got != 8 {
		t.Fatalf("complete = %d", got)
	}
	if c.peak["big"] != 8 {
		t.Fatalf("peak in flight = %d; want all 8 slots used from the start", c.peak["big"])
	}
	if took := time.Since(start); took > 600*time.Millisecond {
		t.Fatalf("8 tasks on 8 slots took %v; they should run side by side", took)
	}
}
