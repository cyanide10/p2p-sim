// Package aggregate builds the cluster view: each node's health and latency
// as probed by the gateway, plus that node's own view of its peers.
package aggregate

import (
	"context"
	"encoding/json"
	"math"
	"sync"
	"time"

	"github.com/p2p-sim/gateway/internal/config"
	"github.com/p2p-sim/gateway/internal/nodeclient"
)

type Node struct {
	ID         string          `json:"id"`
	URL        string          `json:"url"`
	Healthy    bool            `json:"healthy"`
	ObserverID *string         `json:"observer_id"`
	LatencyMS  *float64        `json:"latency_ms"`
	PeersSeen  map[string]bool `json:"peers_seen"`
	// Sharing is whether the node takes work from other machines; null when
	// the node is down or predates the sharing switch.
	Sharing *bool `json:"sharing"`
	// Local marks the nodes on this gateway's machine (GATEWAY_LOCAL_NODES),
	// whose sharing this gateway can switch. Set by the server.
	Local bool `json:"local"`
	// Resources is the node's GET /resources body, or null when the node did
	// not provide one (an older node, or the call failed).
	Resources json.RawMessage `json:"resources"`
	Error     string          `json:"error,omitempty"`
}

type Snapshot struct {
	Nodes     []Node    `json:"nodes"`
	UpdatedAt time.Time `json:"updated_at"`
}

// Cluster probes every peer concurrently (at most `concurrency` at once).
// Per-node failures are reported in that node's row.
func Cluster(ctx context.Context, client *nodeclient.Client, peers []config.Peer, concurrency int) Snapshot {
	if concurrency < 1 {
		concurrency = 1
	}
	nodes := make([]Node, len(peers))
	sem := make(chan struct{}, concurrency)
	var wg sync.WaitGroup
	for i, peer := range peers {
		wg.Add(1)
		go func() {
			defer wg.Done()
			sem <- struct{}{}
			defer func() { <-sem }()
			nodes[i] = probe(ctx, client, peer, func(Node) {})
		}()
	}
	wg.Wait()
	return Snapshot{Nodes: nodes, UpdatedAt: time.Now().UTC()}
}

// probe checks one node. publish receives the row as soon as the node has
// answered /health, before the slower /peers and /resources calls.
func probe(ctx context.Context, client *nodeclient.Client, peer config.Peer, publish func(Node)) (node Node) {
	node = Node{ID: peer.ID, URL: peer.URL, PeersSeen: map[string]bool{}}
	start := time.Now()
	health, err := client.Health(ctx, peer.URL)
	if err != nil {
		node.Error = err.Error()
		return node
	}
	node.Sharing = health.Sharing
	latency := math.Round(float64(time.Since(start).Microseconds())/100) / 10
	node.Healthy = true
	node.LatencyMS = &latency
	early := node
	early.PeersSeen = map[string]bool{}
	publish(early)

	// /peers makes the node probe every peer, so fetch usage alongside it.
	usage := make(chan json.RawMessage, 1)
	go func() {
		body, _ := client.Resources(ctx, peer.URL)
		usage <- body
	}()
	defer func() { node.Resources = <-usage }()

	view, err := client.Peers(ctx, peer.URL)
	if err != nil {
		node.Error = "peer view unavailable: " + err.Error()
		return node
	}
	observer := view.NodeID
	node.ObserverID = &observer
	for _, seen := range view.Peers {
		node.PeersSeen[seen.ID] = seen.Healthy
	}
	return node
}

// Prober keeps every node's latest row and answers from it at once, so an
// offline node, whose probe waits for its timeout, never holds back the rows
// of the nodes that are up. Each node is re-probed in the background when its
// row is older than refresh.
type Prober struct {
	client  *nodeclient.Client
	refresh time.Duration
	sem     chan struct{}

	mu   sync.Mutex
	rows map[string]*row // by peer ID and URL
}

type row struct {
	node    Node
	known   bool      // a probe has published this node's row
	started time.Time // when the latest probe began
	running bool
}

// NewProber probes at most concurrency nodes at once.
func NewProber(client *nodeclient.Client, refresh time.Duration, concurrency int) *Prober {
	if concurrency < 1 {
		concurrency = 1
	}
	return &Prober{client: client, refresh: refresh, sem: make(chan struct{}, concurrency), rows: map[string]*row{}}
}

// Snapshot returns one row per peer. It starts a probe of every node whose
// row is stale, then waits at most wait for nodes that have no row yet. Such
// a node is reported down with "no answer yet" until its probe finishes.
func (p *Prober) Snapshot(peers []config.Peer, wait time.Duration) Snapshot {
	now := time.Now()
	keep := map[string]bool{}
	p.mu.Lock()
	for _, peer := range peers {
		key := peer.ID + "\x00" + peer.URL
		keep[key] = true
		r := p.rows[key]
		if r == nil {
			r = &row{}
			p.rows[key] = r
		}
		if !r.running && now.Sub(r.started) >= p.refresh {
			r.running, r.started = true, now
			go p.probe(key, peer)
		}
	}
	for key := range p.rows {
		if !keep[key] {
			delete(p.rows, key) // left the peer list
		}
	}
	p.mu.Unlock()

	deadline := now.Add(wait)
	for {
		nodes, missing := p.read(peers)
		if !missing || !time.Now().Before(deadline) {
			return Snapshot{Nodes: nodes, UpdatedAt: time.Now().UTC()}
		}
		time.Sleep(20 * time.Millisecond)
	}
}

func (p *Prober) read(peers []config.Peer) ([]Node, bool) {
	p.mu.Lock()
	defer p.mu.Unlock()
	nodes := make([]Node, len(peers))
	missing := false
	for i, peer := range peers {
		r := p.rows[peer.ID+"\x00"+peer.URL]
		if r == nil || !r.known {
			missing = true
			nodes[i] = Node{ID: peer.ID, URL: peer.URL, PeersSeen: map[string]bool{}, Error: "no answer yet"}
			continue
		}
		nodes[i] = r.node
	}
	return nodes, missing
}

func (p *Prober) probe(key string, peer config.Peer) {
	p.sem <- struct{}{}
	defer func() { <-p.sem }()
	store := func(node Node, done bool) {
		p.mu.Lock()
		defer p.mu.Unlock()
		r := p.rows[key]
		if r == nil {
			return
		}
		r.node, r.known = node, true
		if done {
			r.running = false
		}
	}
	// The early row only stands in until this probe's full row: a node that
	// was up keeps its last full row (peer view and usage) meanwhile.
	node := probe(context.Background(), p.client, peer, func(early Node) {
		p.mu.Lock()
		known := p.rows[key] != nil && p.rows[key].known && p.rows[key].node.Healthy
		p.mu.Unlock()
		if !known {
			store(early, false)
		}
	})
	store(node, true)
}

// SetSharing records a sharing switch the gateway just made, so the next
// snapshot shows it, and has the node probed again on the next snapshot.
func (p *Prober) SetSharing(id string, sharing bool) {
	p.mu.Lock()
	defer p.mu.Unlock()
	for _, r := range p.rows {
		if r.node.ID == id {
			if r.known && r.node.Healthy {
				r.node.Sharing = &sharing
			}
			r.started = time.Time{}
		}
	}
}
