package dispatch

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/p2p-sim/node/internal/peers"
	"github.com/p2p-sim/node/internal/task"
)

// A peer that stops sharing mid-run is dropped for the rest of the run, its
// task goes elsewhere, and no retry attempt is charged.
func TestNotSharingPeerIsDroppedWithoutChargingAttempts(t *testing.T) {
	f := newFake()
	f.run["p2"] = func(Task, int) (Result, error) {
		return Result{}, &PeerError{StatusCode: http.StatusLocked, Message: "not sharing"}
	}
	tr := NewTracker(GenerateTasks("b", 30, 1, testParams))
	runWithTimeout(t, newDispatcher(f), peerList("p1", "p2", "p3"), tr)

	c := tr.Counts()
	if c.Complete != 30 || c.Failed != 0 {
		t.Fatalf("counts = %+v", c)
	}
	if f.calls["p2"] != 1 {
		t.Fatalf("p2 should be asked once and then dropped, got %d calls", f.calls["p2"])
	}
	for _, r := range tr.Results() {
		if r.PeerID == "p2" {
			t.Fatalf("result placed on the non-sharing peer: %+v", r)
		}
	}
}

// With every remote peer refusing, the coordinator (always sharing with
// itself) still finishes the run alone.
func TestOnlySelfLeftStillFinishes(t *testing.T) {
	f := newFake()
	refuse := func(Task, int) (Result, error) {
		return Result{}, fmt.Errorf("wrapped: %w", task.ErrNotSharing)
	}
	f.run["p2"], f.run["p3"] = refuse, refuse
	tr := NewTracker(GenerateTasks("b", 10, 1, testParams))
	runWithTimeout(t, newDispatcher(f), peerList("p1", "p2", "p3"), tr)
	if c := tr.Counts(); c.Complete != 10 {
		t.Fatalf("counts = %+v", c)
	}
}

func TestHTTPClientNotSharing(t *testing.T) {
	mux := http.NewServeMux()
	mux.HandleFunc("POST /task", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusLocked, map[string]any{"error": "not sharing", "sharing": false})
	})
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, 200, map[string]any{"status": "ok", "sharing": false})
	})
	srv := httptest.NewServer(mux)
	defer srv.Close()

	p := peers.Peer{ID: "srv", URL: srv.URL}
	c := NewHTTPClient(time.Second, time.Second)
	if _, err := c.RunTask(context.Background(), p, Task{TaskID: "x"}); !errors.Is(err, task.ErrNotSharing) {
		t.Fatalf("RunTask err = %v, want ErrNotSharing", err)
	}
	if err := c.Health(context.Background(), p); !errors.Is(err, task.ErrNotSharing) {
		t.Fatalf("Health err = %v, want ErrNotSharing", err)
	}
}
