package server

import (
	"context"
	"io"
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/p2p-sim/gateway/internal/config"
	"github.com/p2p-sim/gateway/internal/nodeclient"
	"github.com/p2p-sim/gateway/internal/runs"
	"github.com/p2p-sim/gateway/internal/store"
	"github.com/p2p-sim/gateway/internal/testnode"
)

// setupLocal is setup with node-1 as this machine's node and an admin token.
func setupLocal(t *testing.T, admin string) *env {
	t.Helper()
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	nodes, peers := testnode.Pool(t, 3)
	for _, n := range nodes {
		n.SetAdminToken("node-secret-" + n.ID)
	}
	content := "peers:\n"
	for _, p := range peers {
		content += "  - id: " + p.ID + "\n    url: " + p.URL + "\n"
	}
	path := filepath.Join(t.TempDir(), "peers.yaml")
	os.WriteFile(path, []byte(content), 0o600)
	src, err := config.NewPeerSource(path, log)
	if err != nil {
		t.Fatal(err)
	}
	db, err := store.Open(":memory:")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	local := peers[0].URL
	client := nodeclient.New(300*time.Millisecond).WithAdminToken(admin, func(base string) bool { return base == local })
	manager := runs.New(runs.Options{Store: db, Nodes: client, Peers: src, Defaults: config.BuiltinDefaults(),
		PollInterval: 5 * time.Millisecond, LostAfter: 3, HistoryLimit: 100, MaxTrackers: 8, Log: log})
	t.Cleanup(func() { manager.Shutdown(context.Background()) })
	h := Handler(Options{Peers: src, Nodes: client, Runs: manager, Defaults: config.BuiltinDefaults(),
		LocalNodes: []string{"node-1"}, SharingControl: admin != "",
		Version: "test", Static: bundle, Log: log})
	return &env{nodes: nodes, handler: h, runs: manager, store: db}
}

func TestSetSharingOnLocalNode(t *testing.T) {
	e := setupLocal(t, "node-secret-node-1")

	rec := e.do("POST", "/api/nodes/node-1/sharing", `{"sharing":false}`)
	if rec.Code != http.StatusOK || e.nodes[0].Sharing() {
		t.Fatalf("switch off: %d %s, sharing=%v", rec.Code, rec.Body, e.nodes[0].Sharing())
	}

	var snap struct {
		Nodes []struct {
			ID      string `json:"id"`
			Local   bool   `json:"local"`
			Sharing *bool  `json:"sharing"`
		} `json:"nodes"`
	}
	decode(t, e.do("GET", "/api/cluster", ""), &snap)
	for _, n := range snap.Nodes {
		wantLocal, wantSharing := n.ID == "node-1", n.ID != "node-1"
		if n.Local != wantLocal || n.Sharing == nil || *n.Sharing != wantSharing {
			t.Fatalf("cluster row %+v", n)
		}
	}

	var cfg struct {
		LocalNodes []string        `json:"local_nodes"`
		Features   map[string]bool `json:"features"`
	}
	decode(t, e.do("GET", "/api/config", ""), &cfg)
	if len(cfg.LocalNodes) != 1 || cfg.LocalNodes[0] != "node-1" || !cfg.Features["sharing_control"] {
		t.Fatalf("config = %+v", cfg)
	}
}

func TestSetSharingRefused(t *testing.T) {
	e := setupLocal(t, "node-secret-node-1")
	cases := []struct {
		target, body string
		want         int
	}{
		{"/api/nodes/node-2/sharing", `{"sharing":false}`, http.StatusForbidden}, // another machine's node
		{"/api/nodes/node-9/sharing", `{"sharing":false}`, http.StatusNotFound},
		{"/api/nodes/node-1/sharing", `{}`, http.StatusBadRequest},
	}
	for _, c := range cases {
		if rec := e.do("POST", c.target, c.body); rec.Code != c.want {
			t.Errorf("POST %s %s = %d %s, want %d", c.target, c.body, rec.Code, rec.Body, c.want)
		}
	}
	if !e.nodes[1].Sharing() {
		t.Fatal("node-2 changed")
	}

	// The admin token must reach only the local node: node-2 would accept
	// its own secret, never node-1's.
	if rec := e.do("POST", "/api/nodes/node-1/sharing", `{"sharing":false}`); rec.Code != http.StatusOK {
		t.Fatalf("local switch: %d %s", rec.Code, rec.Body)
	}

	// Without an admin token the gateway cannot switch anything.
	e = setupLocal(t, "")
	rec := e.do("POST", "/api/nodes/node-1/sharing", `{"sharing":false}`)
	if rec.Code != http.StatusForbidden || !strings.Contains(rec.Body.String(), "NODE_ADMIN_TOKEN") {
		t.Fatalf("no admin token: %d %s", rec.Code, rec.Body)
	}
}
