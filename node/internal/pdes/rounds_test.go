package pdes

import (
	"context"
	"encoding/json"
	"math"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"

	"github.com/p2p-sim/node/internal/peers"
)

func f64(v float64) *float64 { return &v }

func TestSafeWindows(t *testing.T) {
	cut := Plan{CutLinks: []string{"l1"}, Lookahead: 0.5, Windows: 20}
	cases := []struct {
		name    string
		plan    Plan
		bounds  []*float64
		inbound [][]ArrivalRecord
		want    int
	}{
		{"no cut links can run to the end", Plan{Lookahead: 0.5, Windows: 20}, nil, nil, 20},
		{"before the first step only the next window", cut, nil, nil, 0},
		{"a worker without an EOT holds everyone to the next window", cut, []*float64{f64(5), nil}, nil, 0},
		{"the least EOT plus the lookahead", cut, []*float64{f64(3.2), f64(4)}, nil, 7},
		{"a window ending exactly at EOT plus lookahead is not taken", cut, []*float64{f64(3), f64(4)}, nil, 6},
		{"a pending record arrives before any EOT", cut, []*float64{f64(9), f64(9)},
			[][]ArrivalRecord{{}, {{Arrive: 2.1}}}, 5},
		{"EOT at the run's end runs to the end", cut, []*float64{f64(10), f64(10)}, nil, 20},
		{"NaN is treated as unknown", cut, []*float64{f64(math.NaN())}, nil, 0},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := safeWindows(tc.plan, tc.bounds, tc.inbound); got != tc.want {
				t.Fatalf("safeWindows = %d, want %d", got, tc.want)
			}
		})
	}
}

func TestNextSpanGrowsWhenStepsAreCheapAndShrinksWhenSlow(t *testing.T) {
	if got := nextSpan(4, 0.01, 100); got != 8 {
		t.Fatalf("cheap step: span = %d, want 8", got)
	}
	if got := nextSpan(64, 0.01, 100); got != 100 {
		t.Fatalf("span must not pass the window count: %d", got)
	}
	if got := nextSpan(8, 2, 100); got != 4 {
		t.Fatalf("slow step: span = %d, want 4", got)
	}
	if got := nextSpan(1, 2, 100); got != 1 {
		t.Fatalf("span must stay at least 1: %d", got)
	}
	if got := nextSpan(8, 0.5, 100); got != 8 {
		t.Fatalf("in-band step: span = %d, want 8", got)
	}
}

func TestWindowCostUsesSlowestParticipantRoundedToPowerOfTwoMilliseconds(t *testing.T) {
	participants := []peers.Peer{{ID: "self"}, {ID: "a"}, {ID: "b"}}
	rtts := map[string]time.Duration{"self": 0, "a": 3 * time.Millisecond, "b": 41 * time.Millisecond}
	if got := windowCost(participants, rtts); got != 0.064 {
		t.Fatalf("window cost = %v, want 0.064 (41.5 ms rounded up)", got)
	}
	if got := windowCost(participants[:1], rtts); got != 0.0005 {
		t.Fatalf("local window cost = %v, want 0.0005", got)
	}
}

// eotWorker reports a fixed EOT and records the times it was stepped to.
type eotWorker struct {
	eot    *float64
	mu     *sync.Mutex
	untils *[]float64
}

func (w *eotWorker) Open(context.Context, OpenRequest) error { return nil }

func (w *eotWorker) Step(_ context.Context, req StepRequest) (StepResponse, error) {
	w.mu.Lock()
	*w.untils = append(*w.untils, req.Until)
	w.mu.Unlock()
	return StepResponse{Outbound: []ArrivalRecord{}, ComputeS: 0.001, EOT: w.eot}, nil
}

func (w *eotWorker) Finish(context.Context) (FinishResponse, error) {
	return FinishResponse{Metrics: json.RawMessage(`{}`), State: json.RawMessage(`{}`)}, nil
}

func (w *eotWorker) Close() error { return nil }

type gridPlanner struct {
	cut      []string
	look     float64 // default 0.25
	windows  int     // default 40
	costs    *[]float64
	plainHit *bool
}

func (p gridPlanner) Plan(_ context.Context, _ []byte, parts int) (Plan, error) {
	if p.plainHit != nil {
		*p.plainHit = true
	}
	look, windows := p.look, p.windows
	if look == 0 {
		look, windows = 0.25, 40
	}
	return Plan{OK: true, Parts: parts, Assignment: map[string]int{"a": 0, "b": 1}, CutLinks: p.cut,
		Lookahead: look, Windows: windows, Load: []int{1, 1}}, nil
}

func (p gridPlanner) PlanForCost(ctx context.Context, scenario []byte, parts int, cost float64) (Plan, error) {
	*p.costs = append(*p.costs, cost)
	plan, err := gridPlanner{cut: p.cut, look: p.look, windows: p.windows}.Plan(ctx, scenario, parts)
	plan.WindowCost = &cost
	return plan, err
}

func (gridPlanner) Merge(context.Context, []byte, []json.RawMessage) (json.RawMessage, error) {
	return json.RawMessage(`{}`), nil
}

func runGrid(t *testing.T, cut []string, eot *float64) (Status, []float64, []float64) {
	t.Helper()
	var mu sync.Mutex
	var untils []float64
	return runGridWith(t, cut, func() Worker { return &eotWorker{eot: eot, mu: &mu, untils: &untils} }, &mu, &untils)
}

// runGridWith runs a 2-part, 40-window split run with a local and a remote host.
func runGridWith(t *testing.T, cut []string, factory WorkerFactory, mu *sync.Mutex, untils *[]float64) (Status, []float64, []float64) {
	t.Helper()
	return runPlanned(t, gridPlanner{cut: cut}, `{"duration":10}`, factory, mu, untils)
}

func runPlanned(t *testing.T, planner gridPlanner, scenario string, factory WorkerFactory, mu *sync.Mutex, untils *[]float64) (Status, []float64, []float64) {
	t.Helper()
	host := NewHost(context.Background(), factory, newFakeSlots(4), time.Minute)
	defer host.Close()
	remoteHost := NewHost(context.Background(), factory, newFakeSlots(4), time.Minute)
	defer remoteHost.Close()
	server := newPartitionServer(t, remoteHost)
	var costs []float64
	planner.costs = &costs
	manager := NewManager(context.Background(), planner, host,
		[]peers.Peer{{ID: "self"}, {ID: "remote", URL: server}}, "self", healthyChecker{},
		NewPeerClient(time.Second), time.Second, time.Minute)
	baseline := false
	run, err := manager.Start(context.Background(), RunRequest{
		Scenario: json.RawMessage(scenario), Parts: intPtr(2), BaseSeed: int64Ptr(1), Baseline: &baseline,
	})
	if err != nil {
		t.Fatal(err)
	}
	select {
	case <-run.Done():
	case <-time.After(5 * time.Second):
		t.Fatal("coordinator did not finish")
	}
	mu.Lock()
	defer mu.Unlock()
	return run.Status(), append([]float64(nil), *untils...), costs
}

func newPartitionServer(t *testing.T, host *Host) string {
	t.Helper()
	server := httptestServer(NewHandler(host, nil, nil))
	t.Cleanup(server.Close)
	return server.URL
}

func onGrid(t *testing.T, untils []float64) {
	t.Helper()
	for _, until := range untils {
		if k := until / 0.25; k != math.Round(k) {
			t.Fatalf("step until %v is off the windows grid", until)
		}
	}
}

func TestCoordinatorStepsOneWindowPerRoundWithoutEOT(t *testing.T) {
	status, untils, costs := runGrid(t, []string{"l1"}, nil)
	if status.State != "complete" || status.WindowsDone != 40 || status.Rounds != 40 {
		t.Fatalf("status = %+v", status)
	}
	if len(untils) != 80 {
		t.Fatalf("steps = %d, want 2 partitions x 40 windows", len(untils))
	}
	if len(costs) != 1 || costs[0] > 0.001 {
		t.Fatalf("plan costs = %v; want one cost-aware plan near the local window cost", costs)
	}
}

func TestCoordinatorSkipsWindowsUpToTheEOTBound(t *testing.T) {
	// Every worker promises no output before t=10 (the run's end), so after
	// the first window the coordinator may run straight on, limited only by
	// the adaptive span.
	status, untils, _ := runGrid(t, []string{"l1"}, f64(10))
	if status.State != "complete" || status.WindowsDone != 40 {
		t.Fatalf("status = %+v", status)
	}
	if status.Rounds >= 10 {
		t.Fatalf("rounds = %d; EOT should let rounds cover many windows", status.Rounds)
	}
	onGrid(t, untils)
	if last := untils[len(untils)-1]; last != 10 {
		t.Fatalf("last step until %v, want the run's end", last)
	}
}

func TestCoordinatorRunsPlansWithoutCutLinksInFewRounds(t *testing.T) {
	status, untils, _ := runGrid(t, nil, nil)
	if status.State != "complete" || status.WindowsDone != 40 || status.Rounds >= 10 {
		t.Fatalf("status = %+v", status)
	}
	onGrid(t, untils)
}

func TestCoordinatorKeepsOneWindowWhenEOTIsNow(t *testing.T) {
	// A worker that may send at any moment (EOT equal to its current time)
	// holds every round to a single window.
	var mu sync.Mutex
	var untils []float64
	status, _, _ := runGridWith(t, []string{"l1"}, func() Worker { return &nowWorker{mu: &mu, untils: &untils} }, &mu, &untils)
	if status.State != "complete" || status.Rounds != 40 {
		t.Fatalf("status = %+v", status)
	}
}

type nowWorker struct {
	mu     *sync.Mutex
	untils *[]float64
}

func (w *nowWorker) Open(context.Context, OpenRequest) error { return nil }

func (w *nowWorker) Step(_ context.Context, req StepRequest) (StepResponse, error) {
	w.mu.Lock()
	*w.untils = append(*w.untils, req.Until)
	w.mu.Unlock()
	return StepResponse{Outbound: []ArrivalRecord{}, EOT: f64(req.Until)}, nil
}

func (w *nowWorker) Finish(context.Context) (FinishResponse, error) {
	return FinishResponse{Metrics: json.RawMessage(`{}`), State: json.RawMessage(`{}`)}, nil
}

func (w *nowWorker) Close() error { return nil }

func TestManagerFallsBackToPlainPlanForOnePart(t *testing.T) {
	var costs []float64
	plain := false
	host := NewHost(context.Background(), func() Worker { return &eotWorker{mu: &sync.Mutex{}, untils: new([]float64)} },
		newFakeSlots(4), time.Minute)
	defer host.Close()
	manager := NewManager(context.Background(), gridPlanner{cut: nil, costs: &costs, plainHit: &plain}, host,
		[]peers.Peer{{ID: "self"}}, "self", healthyChecker{}, NewPeerClient(time.Second), time.Second, time.Minute)
	if _, err := manager.Plan(context.Background(), json.RawMessage(`{"duration":10}`), 1); err != nil {
		t.Fatal(err)
	}
	if !plain || len(costs) != 0 {
		t.Fatalf("one-part plan used the cost planner (costs %v)", costs)
	}
}

func httptestServer(handler http.Handler) *httptest.Server { return httptest.NewServer(handler) }

func TestCoordinatorEndsTheLastWindowAtTheDurationDespiteRounding(t *testing.T) {
	// lookahead x 1125 is 29.999999999999996 in float64: the run must still end at 30.
	look := 0.026666666666666665 // a real Regional ISP plan's lookahead
	if look*1125 >= 30 {
		t.Fatalf("test premise: %v * 1125 = %v should round below 30", look, look*1125)
	}
	var mu sync.Mutex
	var untils []float64
	status, got, _ := runPlanned(t, gridPlanner{look: look, windows: 1125}, `{"duration":30}`,
		func() Worker { return &eotWorker{mu: &mu, untils: &untils} }, &mu, &untils)
	if status.State != "complete" || got[len(got)-1] != 30 {
		t.Fatalf("status = %+v, last until = %v", status, got[len(got)-1])
	}
}
