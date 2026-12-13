package aggregate

import (
	"context"
	"encoding/json"
	"testing"
	"time"

	"github.com/p2p-sim/gateway/internal/nodeclient"
	"github.com/p2p-sim/gateway/internal/testnode"
)

func TestClusterHealthy(t *testing.T) {
	_, peers := testnode.Pool(t, 4)
	snap := Cluster(context.Background(), nodeclient.New(time.Second), peers, 2)
	if len(snap.Nodes) != 4 {
		t.Fatalf("%d nodes; want 4", len(snap.Nodes))
	}
	for i, n := range snap.Nodes {
		if n.ID != peers[i].ID || !n.Healthy || n.ObserverID == nil || *n.ObserverID != n.ID || n.LatencyMS == nil {
			t.Fatalf("node %d: %+v", i, n)
		}
		if len(n.PeersSeen) != 4 || !n.PeersSeen["node-4"] {
			t.Fatalf("node %d peers_seen %v", i, n.PeersSeen)
		}
	}
}

func TestClusterNodeDownAndDisagreement(t *testing.T) {
	nodes, peers := testnode.Pool(t, 3)
	nodes[1].SetDown(true)
	nodes[0].SetSees("node-2", true) // node-1 still thinks node-2 is up
	nodes[2].SetSees("node-2", false)
	snap := Cluster(context.Background(), nodeclient.New(time.Second), peers, 8)
	down := snap.Nodes[1]
	if down.Healthy || down.Error == "" || down.ObserverID != nil || down.LatencyMS != nil {
		t.Fatalf("down node row: %+v", down)
	}
	if !snap.Nodes[0].PeersSeen["node-2"] || snap.Nodes[2].PeersSeen["node-2"] {
		t.Fatal("observer views were not reported per observer")
	}
}

func TestClusterAllDown(t *testing.T) {
	nodes, peers := testnode.Pool(t, 2)
	for _, n := range nodes {
		n.SetDown(true)
	}
	snap := Cluster(context.Background(), nodeclient.New(time.Second), peers, 8)
	for _, n := range snap.Nodes {
		if n.Healthy {
			t.Fatalf("%s reported healthy", n.ID)
		}
	}
}

func TestClusterResources(t *testing.T) {
	nodes, peers := testnode.Pool(t, 2)
	nodes[1].SetNoResources(true)
	snap := Cluster(context.Background(), nodeclient.New(time.Second), peers, 8)

	var usage struct {
		NodeID string `json:"node_id"`
		Slots  struct {
			InUse int `json:"in_use"`
			Total int `json:"total"`
		} `json:"slots"`
	}
	if err := json.Unmarshal(snap.Nodes[0].Resources, &usage); err != nil {
		t.Fatalf("resources %q: %v", snap.Nodes[0].Resources, err)
	}
	if usage.NodeID != "node-1" || usage.Slots.InUse != 1 || usage.Slots.Total != 2 {
		t.Fatalf("resources %+v", usage)
	}
	// A node without the endpoint is still healthy; it just has no figures.
	old := snap.Nodes[1]
	if !old.Healthy || old.Error != "" || old.Resources != nil {
		t.Fatalf("node without /resources: %+v", old)
	}
	body, _ := json.Marshal(old)
	var row map[string]any
	_ = json.Unmarshal(body, &row)
	if v, ok := row["resources"]; !ok || v != nil {
		t.Fatalf("resources should serialize as null: %s", body)
	}
}

func TestProberDoesNotWaitForASlowNode(t *testing.T) {
	nodes, peers := testnode.Pool(t, 3)
	nodes[2].SetDelay(1500 * time.Millisecond)
	p := NewProber(nodeclient.New(5*time.Second), time.Hour, 8)

	start := time.Now()
	snap := p.Snapshot(peers, 300*time.Millisecond)
	if took := time.Since(start); took > time.Second {
		t.Fatalf("snapshot took %v; a slow node must not hold it back", took)
	}
	if !snap.Nodes[0].Healthy || !snap.Nodes[1].Healthy {
		t.Fatalf("answering nodes must be healthy at once: %+v", snap.Nodes)
	}
	if slow := snap.Nodes[2]; slow.Healthy || slow.Error != "no answer yet" {
		t.Fatalf("slow node before its first answer: %+v", slow)
	}

	// Once its probe finishes, the slow node's real row is served at once.
	deadline := time.Now().Add(5 * time.Second)
	for {
		snap = p.Snapshot(peers, 0)
		if snap.Nodes[2].Healthy || time.Now().After(deadline) {
			break
		}
		time.Sleep(50 * time.Millisecond)
	}
	if !snap.Nodes[2].Healthy {
		t.Fatalf("slow node never reported: %+v", snap.Nodes[2])
	}
}

func TestProberSetSharingShowsAtOnce(t *testing.T) {
	_, peers := testnode.Pool(t, 1)
	p := NewProber(nodeclient.New(time.Second), time.Hour, 8)
	if snap := p.Snapshot(peers, 2*time.Second); !snap.Nodes[0].Healthy {
		t.Fatalf("node not healthy: %+v", snap.Nodes[0])
	}
	p.SetSharing("node-1", false)
	if s := p.Snapshot(peers, 0).Nodes[0].Sharing; s == nil || *s {
		t.Fatalf("sharing = %v; want false right after the switch", s)
	}
}
