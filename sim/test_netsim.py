import copy
import hashlib
import json
import math
import random
import subprocess
import sys
from pathlib import Path

import pytest
import simpy

from netsim import (
    ArrivalRecord,
    Network,
    PartitionWorker,
    ScenarioError,
    _entity_rng,
    compute_routes,
    main,
    merge_partition_states,
    partition_plan,
    path_of,
    run_replication,
    stream_replication,
    validate,
)

SCRIPT = Path(__file__).with_name("netsim.py")


def _partitioned_metrics(scenario, parts, seed):
    sc = validate(scenario, partitioned=True)
    plan = partition_plan(sc, parts)
    workers = [PartitionWorker(scenario, plan, part, seed) for part in range(parts)]
    inbound = [[] for _ in range(parts)]
    until = 0.0
    for _ in range(plan["windows"]):
        until = min(sc["duration"], until + plan["lookahead"])
        next_inbound = [[] for _ in range(parts)]
        replies = [worker.step(until, inbound[part]) for part, worker in enumerate(workers)]
        for reply in replies:
            for record in reply["outbound"]:
                next_inbound[plan["assignment"][record["to"]]].append(record)
        inbound = next_inbound
    states = [worker.finish()["state"] for worker in workers]
    return merge_partition_states(scenario, states)


LINE = {
    "duration": 200,
    "nodes": [
        {"id": "h1", "kind": "host"}, {"id": "h2", "kind": "host"},
        {"id": "r1", "kind": "router", "service_rate": 50, "buffer": 1000},
    ],
    "links": [
        {"id": "a", "a": "h1", "b": "r1", "bandwidth": 1000, "delay": 0},
        {"id": "b", "a": "r1", "b": "h2", "bandwidth": 1000, "delay": 0},
    ],
    "flows": [{"id": "f", "src": "h1", "dst": "h2", "rate": 25}],
}

DIAMOND = {
    "duration": 100,
    "nodes": [
        {"id": "h1", "kind": "host"}, {"id": "h2", "kind": "host"},
        {"id": "r1", "kind": "router"}, {"id": "r2", "kind": "router"},
        {"id": "r3", "kind": "router"}, {"id": "r4", "kind": "router"},
    ],
    "links": [
        {"id": "e1", "a": "h1", "b": "r1"}, {"id": "e2", "a": "r4", "b": "h2"},
        {"id": "fast1", "a": "r1", "b": "r2", "delay": 0.001}, {"id": "fast2", "a": "r2", "b": "r4", "delay": 0.001},
        {"id": "slow1", "a": "r1", "b": "r3", "delay": 0.05}, {"id": "slow2", "a": "r3", "b": "r4", "delay": 0.05},
    ],
    "flows": [{"id": "f", "src": "h1", "dst": "h2", "rate": 20}],
    "events": [{"t": 40, "target": "fast1", "action": "down"}, {"t": 70, "target": "fast1", "action": "up"}],
}


def test_router_queue_matches_mm1():
    # Links are 20x faster than the router, so the router dominates: ~M/M/1 with rho = 0.5.
    flows = [run_replication(LINE, seed)["metrics"]["flows"]["f"] for seed in range(8)]
    delay = sum(f["mean_delay"] for f in flows) / len(flows)
    assert delay == pytest.approx(1 / (50 - 25) + 2 / 1000, rel=0.15)
    assert all(f["dropped"] == 0 for f in flows)


def test_same_seed_is_deterministic():
    a, b = run_replication(DIAMOND, 3), run_replication(DIAMOND, 3)
    assert a["metrics"] == b["metrics"]
    assert run_replication(DIAMOND, 4)["metrics"] != a["metrics"]


def test_link_traversal_returns_receiver_arrival_record():
    scenario = validate(LINE)
    env = simpy.Environment()
    network = Network(scenario, 3, env)
    process = env.process(network._traverse_link(
        pkt=1, seq=7, born=0.0, flow=scenario["flows"]["f"], source="h1",
    ))
    env.run()

    arrival = process.value
    assert isinstance(arrival, ArrivalRecord)
    assert arrival.flow == "f"
    assert arrival.seq == 7
    assert arrival.born == 0.0
    assert arrival.link == "a"
    assert arrival.source == "h1" and arrival.target == "r1"
    assert arrival.start == 0.0
    assert arrival.arrive == pytest.approx(0.001)
    assert arrival.as_dict() == {
        "flow": "f", "seq": 7, "born": 0.0, "link": "a",
        "from": "h1", "to": "r1", "start": 0.0, "arrive": pytest.approx(0.001),
        "hops": 0,
    }
    assert arrival.order_key() == (arrival.arrive, "a", "f", 7)


def test_single_partition_worker_matches_replication_metrics():
    plan = partition_plan(validate(DIAMOND, partitioned=True), 1)
    worker = PartitionWorker(DIAMOND, plan, 0, 42)
    worker.step(DIAMOND["duration"], [])
    assert worker.finish()["metrics"] == run_replication(DIAMOND, 42)["metrics"]


def test_single_partition_worker_sliced_steps_match_one_step():
    plan = partition_plan(validate(DIAMOND, partitioned=True), 1)
    whole = PartitionWorker(DIAMOND, plan, 0, 42)
    whole.step(DIAMOND["duration"], [])
    sliced = PartitionWorker(DIAMOND, plan, 0, 42)
    duration = DIAMOND["duration"]
    bounds = sorted({e["t"] for e in DIAMOND["events"]} | {duration * i / 7 for i in range(1, 7)} | {duration})
    for until in bounds:
        sliced.step(until, [])
    assert sliced.finish()["metrics"] == whole.finish()["metrics"]


@pytest.mark.parametrize("parts", [2, 3, 4])
def test_partitioned_metrics_match_single_process_with_failures(parts):
    scenario = copy.deepcopy(DIAMOND)
    scenario["duration"] = 80
    for link in scenario["links"]:
        link.update(bandwidth=10, delay=0.2)
    baseline = run_replication(scenario, 11)["metrics"]
    partitioned = _partitioned_metrics(scenario, parts, 11)
    assert partitioned == baseline


def test_partition_worker_emits_cross_partition_records():
    sc = copy.deepcopy(DIAMOND)
    sc["duration"] = 2
    sc["events"] = []
    plan = partition_plan(validate(sc, partitioned=True), 2)
    worker = PartitionWorker(sc, plan, 0, 21)
    emitted = []
    while worker.env.now < sc["duration"] and not emitted:
        result = worker.step(min(sc["duration"], worker.env.now + plan["lookahead"]), [])
        emitted.extend(result["outbound"])
    assert emitted
    record = emitted[0]
    assert record["from"] in plan["assignment"]
    assert record["to"] in plan["assignment"]
    assert plan["assignment"][record["from"]] == 0
    assert plan["assignment"][record["to"]] != 0
    assert record["arrive"] >= record["start"] + plan["lookahead"] - 1e-12


def test_partition_worker_rejects_inbound_arrival_in_the_past():
    plan = partition_plan(validate(DIAMOND, partitioned=True), 1)
    worker = PartitionWorker(DIAMOND, plan, 0, 2)
    worker.step(1.0, [])
    record = {
        "flow": "f", "seq": 1, "born": 0.0, "link": "e1", "from": "h1", "to": "r1",
        "start": 0.0, "arrive": 0.02,
    }
    with pytest.raises(ScenarioError, match="past"):
        worker.step(2.0, [record])


def test_entity_random_streams_follow_the_seed_kind_and_id():
    seed, kind, entity_id = 17, "flow", "f"
    stream_seed = int.from_bytes(hashlib.sha256(f"{seed}:{kind}:{entity_id}".encode()).digest()[:8], "big")
    expected = random.Random(stream_seed)
    actual = _entity_rng(seed, kind, entity_id)
    assert [actual.random() for _ in range(3)] == [expected.random() for _ in range(3)]

    assert _entity_rng(seed, "flow", entity_id).random() != _entity_rng(seed, "router", "r1").random()
    assert _entity_rng(seed, "flow", entity_id).random() != _entity_rng(seed, "flow", "other").random()
    assert _entity_rng(seed, kind, entity_id).random() == random.Random(stream_seed).random()


def test_shortest_path_and_reroute_on_failure():
    sc = validate(DIAMOND)
    assert path_of(sc, compute_routes(sc, set()), "h1", "h2") == ["h1", "r1", "r2", "r4", "h2"]
    assert path_of(sc, compute_routes(sc, {"fast1"}), "h1", "h2") == ["h1", "r1", "r3", "r4", "h2"]
    assert path_of(sc, compute_routes(sc, {"fast1", "slow1"}), "h1", "h2") == []


def test_partition_plan_is_deterministic_balanced_and_uses_minimum_cut_latency():
    sc = validate(DIAMOND)
    plan = partition_plan(sc, 2)
    assert plan == partition_plan(sc, 2)
    assert plan["load"] == [2, 2]
    assert plan["assignment"]["h1"] == plan["assignment"]["r1"]
    assert plan["assignment"]["h2"] == plan["assignment"]["r4"]
    assert plan["cut_links"]
    assert plan["lookahead"] == min(
        1 / sc["links"][lid]["bandwidth"] + sc["links"][lid]["delay"]
        for lid in plan["cut_links"]
    )
    assert plan["windows"] == math.ceil(sc["duration"] / plan["lookahead"])


def test_partition_plan_rejects_invalid_part_counts_and_too_many_windows():
    with pytest.raises(ScenarioError, match="positive integer"):
        partition_plan(validate(DIAMOND), 0)
    with pytest.raises(ScenarioError, match="router count"):
        partition_plan(validate(DIAMOND), 5)

    scenario = copy.deepcopy(DIAMOND)
    scenario["duration"] = 3600
    for link in scenario["links"]:
        link.update(bandwidth=1_000_000, delay=0)
    with pytest.raises(ScenarioError, match="200000 windows"):
        partition_plan(validate(scenario), 2)


def test_failure_shifts_traffic_and_recovers():
    m = run_replication(DIAMOND, 1)["metrics"]
    assert m["links"]["slow1"]["packets"] > 0, "traffic moved to the backup path while fast1 was down"
    assert m["links"]["fast1"]["packets"] > m["links"]["slow1"]["packets"]
    f = m["flows"]["f"]
    assert f["delivered"] + f["dropped"] <= f["sent"]
    assert m["totals"]["sent"] == f["sent"]


def test_hosts_do_not_forward():
    sc = copy.deepcopy(LINE)
    sc["nodes"].append({"id": "h3", "kind": "host"})
    sc["links"] = [{"id": "a", "a": "h1", "b": "h3"}, {"id": "b", "a": "h3", "b": "h2"}]
    m = run_replication(sc, 1)["metrics"]["flows"]["f"]
    assert m["delivered"] == 0 and m["dropped"] == m["sent"] > 0


def test_finite_buffer_drops_under_overload():
    sc = copy.deepcopy(LINE)
    sc["nodes"][2].update(service_rate=10, buffer=5)
    f = run_replication(sc, 2)["metrics"]["flows"]["f"]
    assert f["loss_rate"] > 0.4


def test_schedule_and_onoff_shape_traffic():
    sc = copy.deepcopy(LINE)
    sc["flows"] = [
        {"id": "s", "src": "h1", "dst": "h2", "pattern": {"type": "schedule", "points": [{"t": 0, "rate": 2}, {"t": 100, "rate": 20}]}},
        {"id": "o", "src": "h2", "dst": "h1", "rate": 10, "pattern": {"type": "onoff", "on_mean": 1, "off_mean": 3}},
    ]
    m = run_replication(sc, 5)["metrics"]
    series = m["series"]["flows"]["s"]
    assert sum(series[25:]) > 5 * sum(series[:15]), "rate rises after t = 100"
    assert m["flows"]["o"]["sent"] == pytest.approx(10 * 200 * 0.25, rel=0.35), "on a quarter of the time"


@pytest.mark.parametrize("mutate, message", [
    (lambda s: s["links"].append({"id": "x", "a": "h1", "b": "nope"}), "existing nodes"),
    (lambda s: s["flows"].append({"id": "g", "src": "h1", "dst": "r1", "rate": 1}), "not a host"),
    (lambda s: s["nodes"].append({"id": "h1", "kind": "host"}), "duplicate"),
    (lambda s: s.update(duration=0), "duration"),
    (lambda s: s["flows"][0].update(rate=10_000), "too much traffic"),
    (lambda s: s.update(events=[{"t": 1, "target": "h1", "action": "down"}]), "link or router"),
    (lambda s: s.update(flows=[]), "at least one flow"),
])
def test_validation_errors(mutate, message):
    sc = copy.deepcopy(LINE)
    mutate(sc)
    with pytest.raises(ScenarioError, match=message):
        validate(sc)


def test_stream_events_are_consistent():
    events = []
    stream_replication(DIAMOND, 9, speed=1.0, emit=events.append, realtime=False)
    assert events[0]["type"] == "meta" and events[0]["routes"]["f"][0] == "h1"
    assert events[-1]["type"] == "done"
    kinds = {e["type"] for e in events}
    assert {"send", "hop", "deliver", "stats", "failure"} <= kinds
    sent = sum(e["type"] == "send" for e in events)
    assert sent == events[-1]["metrics"]["flows"]["f"]["sent"]
    failures = [e for e in events if e["type"] == "failure"]
    assert failures[0]["routes"]["f"] == ["h1", "r1", "r3", "r4", "h2"]


def test_stream_rejects_too_fast_playback():
    with pytest.raises(ScenarioError, match="lower the speed"):
        stream_replication(DIAMOND, 1, speed=100.0, emit=lambda e: None, realtime=False)


def _cli(args, scenario):
    return subprocess.run([sys.executable, str(SCRIPT), *args], input=json.dumps(scenario),
                          capture_output=True, text=True, timeout=60)


def test_cli_modes():
    ok = _cli(["--validate"], LINE)
    assert ok.returncode == 0 and json.loads(ok.stdout)["ok"] is True
    run = _cli(["--seed", "4"], LINE)
    assert run.returncode == 0, run.stderr
    lines = run.stdout.splitlines()
    assert len(lines) == 1 and json.loads(lines[0])["seed"] == 4
    plan = _cli(["--plan", "--parts", "1"], DIAMOND)
    assert plan.returncode == 0, plan.stderr
    assert json.loads(plan.stdout)["load"] == [4]
    bad = _cli(["--validate"], {"duration": 1})
    assert bad.returncode == 1 and bad.stdout == "" and "invalid scenario" in bad.stderr


def test_partition_cli_metrics_only_finish_omits_state():
    plan = partition_plan(validate(DIAMOND, partitioned=True), 1)
    requests = [
        {"op": "open", "scenario": DIAMOND, "plan": plan, "part": 0, "seed": 4, "metrics_only": True},
        {"op": "step", "until": DIAMOND["duration"], "inbound": []},
        {"op": "finish"},
    ]
    result = subprocess.run(
        [sys.executable, str(SCRIPT), "--partition"],
        input="".join(json.dumps(request) + "\n" for request in requests),
        capture_output=True, text=True, timeout=30,
    )
    assert result.returncode == 0, result.stdout + result.stderr
    finished = json.loads(result.stdout.splitlines()[2])
    assert "state" not in finished
    assert finished["metrics"] == run_replication(DIAMOND, 4)["metrics"]


def test_partition_cli_json_lines_protocol():
    plan = partition_plan(validate(DIAMOND, partitioned=True), 1)
    requests = [
        {"op": "open", "scenario": DIAMOND, "plan": plan, "part": 0, "seed": 4},
        {"op": "step", "until": DIAMOND["duration"], "inbound": []},
        {"op": "finish"},
    ]
    result = subprocess.run(
        [sys.executable, str(SCRIPT), "--partition"],
        input="".join(json.dumps(request) + "\n" for request in requests),
        capture_output=True,
        text=True,
        timeout=30,
    )
    assert result.returncode == 0, result.stdout + result.stderr
    responses = [json.loads(line) for line in result.stdout.splitlines()]
    assert responses[0] == {"ok": True}
    assert responses[1]["outbound"] == []
    assert responses[2]["metrics"] == run_replication(DIAMOND, 4)["metrics"]
    merge_worker = PartitionWorker(DIAMOND, plan, 0, 4)
    merge_worker.step(DIAMOND["duration"], [])
    merge_request = {"scenario": DIAMOND, "states": [merge_worker.finish()["state"]]}
    merged = subprocess.run(
        [sys.executable, str(SCRIPT), "--merge"],
        input=json.dumps(merge_request),
        capture_output=True,
        text=True,
        timeout=30,
    )
    assert merged.returncode == 0, merged.stderr
    assert json.loads(merged.stdout) == run_replication(DIAMOND, 4)["metrics"]


def test_stream_matches_the_batch_replication_for_the_same_seed():
    events = []
    stream_replication(DIAMOND, 21, speed=1.0, emit=events.append, realtime=False)
    assert events[-1]["metrics"] == run_replication(DIAMOND, 21)["metrics"]


def test_stream_can_start_mid_run():
    full, late = [], []
    stream_replication(DIAMOND, 8, speed=1.0, emit=full.append, realtime=False)
    stream_replication(DIAMOND, 8, speed=1.0, emit=late.append, realtime=False, start=50.0)
    assert late[0]["type"] == "meta" and late[0]["start"] == 50.0
    seek = late[1]
    assert seek["type"] == "seek" and seek["t"] == 50.0
    assert seek["down"] == ["fast1"], "fast1 failed at t=40 and is still down at t=50"
    assert seek["routes"]["f"] == ["h1", "r1", "r3", "r4", "h2"]
    assert all(e.get("t", 50.0) >= 50.0 for e in late[2:])
    # The same packets as the full run from t = 50 on.
    tail = [e for e in full if e["type"] in ("hop", "deliver", "drop") and e["t"] >= 50.0]
    assert [e for e in late if e["type"] in ("hop", "deliver", "drop")] == tail
    assert late[-1]["metrics"] == full[-1]["metrics"]
    with pytest.raises(ScenarioError, match="start"):
        stream_replication(DIAMOND, 8, speed=1.0, emit=lambda e: None, realtime=False, start=1000.0)


def _three_sites(wan_delay=0.04):
    """Three sites of three routers; fast links inside a site, slow WAN links between sites."""
    nodes, links, flows = [], [], []
    for site in "abc":
        for i in range(3):
            nodes.append({"id": f"{site}r{i}", "kind": "router", "service_rate": 400})
            nodes.append({"id": f"{site}h{i}", "kind": "host"})
            links.append({"id": f"{site}e{i}", "a": f"{site}h{i}", "b": f"{site}r{i}", "bandwidth": 1000, "delay": 0.0005})
        links += [
            {"id": f"{site}l01", "a": f"{site}r0", "b": f"{site}r1", "bandwidth": 1000, "delay": 0.001},
            {"id": f"{site}l12", "a": f"{site}r1", "b": f"{site}r2", "bandwidth": 1000, "delay": 0.001},
        ]
        flows.append({"id": f"{site}local", "src": f"{site}h0", "dst": f"{site}h2", "rate": 40})
    # The WAN ring touches each site's r0; the fastest link overall is inside a site.
    for a, b in (("a", "b"), ("b", "c"), ("c", "a")):
        links.append({"id": f"wan{a}{b}", "a": f"{a}r0", "b": f"{b}r0", "bandwidth": 1000, "delay": wan_delay})
        flows.append({"id": f"{a}to{b}", "src": f"{a}h1", "dst": f"{b}h2", "rate": 5})
    return {"duration": 20, "nodes": nodes, "links": links, "flows": flows,
            "events": [{"t": 8, "target": "wanab", "action": "down"}, {"t": 12, "target": "wanab", "action": "up"}]}


def test_partition_plan_cuts_only_slow_links_between_sites():
    sc = validate(_three_sites(), partitioned=True)
    plan = partition_plan(sc, 3)
    assert plan["cut_links"] == ["wanab", "wanbc", "wanca"]
    assert plan["lookahead"] == pytest.approx(0.001 + 0.04)
    assert plan["load"] == [3, 3, 3]
    for site in "abc":  # each site, hosts included, lives on one partition
        assert len({plan["assignment"][f"{site}{kind}{i}"] for kind in "rh" for i in range(3)}) == 1
    assert plan == partition_plan(sc, 3)


def test_partition_plan_falls_back_when_clusters_are_unbalanced():
    scenario = _three_sites()
    scenario["nodes"] += [{"id": f"ar{i}", "kind": "router"} for i in range(3, 9)]  # site a is now 3x larger
    scenario["links"] += [{"id": f"al{i}", "a": f"ar{i - 1}", "b": f"ar{i}", "delay": 0.001} for i in range(3, 9)]
    plan = partition_plan(validate(scenario, partitioned=True), 3)
    assert max(plan["load"]) <= 6  # region growing splits site a instead of overloading one node


def test_partitioned_three_site_run_matches_single_process():
    scenario = _three_sites()
    single = run_replication(scenario, 5)["metrics"]
    assert _partitioned_metrics(scenario, 3, 5) == single


def test_partition_step_reports_running_totals_and_owned_load():
    scenario = _three_sites()
    sc = validate(scenario, partitioned=True)
    plan = partition_plan(sc, 3)
    workers = [PartitionWorker(scenario, plan, part, 3) for part in range(3)]
    replies = [w.step(5.0, [], stats=part == 0) for part, w in enumerate(workers)]
    assert all(set(r["totals"]) == {"sent", "delivered", "dropped"} for r in replies)
    assert sum(r["totals"]["sent"] for r in replies) > 0
    assert "links" not in replies[1]  # load only when asked
    owned = {rid for rid, part in plan["assignment"].items() if part == 0}
    assert set(replies[0]["routers"]) == {rid for rid in owned if sc["nodes"][rid]["kind"] == "router"}
    for lid, ends in replies[0]["links"].items():
        assert set(ends) <= owned and all(v["busy"] >= 0 for v in ends.values())


def test_hop_limit_carries_across_partitions():
    """A route longer than the 64-hop limit drops packets the same way however the network is split."""
    n = 80
    nodes = [{"id": f"r{i:03d}", "kind": "router", "service_rate": 1000} for i in range(n)]
    nodes += [{"id": "ha", "kind": "host"}, {"id": "hb", "kind": "host"}]
    links = [{"id": f"l{i:03d}", "a": f"r{i:03d}", "b": f"r{i + 1:03d}", "bandwidth": 1000, "delay": 0.01} for i in range(n - 1)]
    links += [{"id": "la", "a": "ha", "b": "r000", "bandwidth": 1000, "delay": 0.001},
              {"id": "lb", "a": "hb", "b": f"r{n - 1:03d}", "bandwidth": 1000, "delay": 0.001}]
    scenario = {"duration": 5, "nodes": nodes, "links": links, "events": [],
                "flows": [{"id": "f", "src": "ha", "dst": "hb", "rate": 5}]}
    single = _partitioned_metrics(scenario, 1, 1)  # over the 60-node replication limit, so run it as one partition
    assert single["totals"]["delivered"] == 0  # every packet hits the hop limit
    assert _partitioned_metrics(scenario, 3, 1) == single


def _star(hosts: int) -> dict:
    """One router with many hosts: past the live-stream limits, within the large ones."""
    nodes = [{"id": "r", "kind": "router"}] + [{"id": f"h{i}", "kind": "host"} for i in range(hosts)]
    links = [{"id": f"l{i}", "a": f"h{i}", "b": "r", "bandwidth": 1000, "delay": 0.001, "buffer": 50}
             for i in range(hosts)]
    flows = [{"id": "f", "src": "h0", "dst": "h1", "rate": 5}]
    return {"duration": 5, "nodes": nodes, "links": links, "flows": flows}


def test_averaged_copies_take_networks_too_big_to_stream():
    sc = _star(70)
    with pytest.raises(ScenarioError):
        validate(sc)
    assert run_replication(sc, 1)["metrics"]["flows"]["f"]["sent"] > 0


def test_validate_cli_large_flag(capsys, monkeypatch):
    import io
    sc = json.dumps(_star(70))
    monkeypatch.setattr("sys.stdin", io.StringIO(sc))
    assert main(["--validate"]) == 1
    monkeypatch.setattr("sys.stdin", io.StringIO(sc))
    assert main(["--validate", "--large"]) == 0
    assert json.loads(capsys.readouterr().out.strip().splitlines()[-1])["nodes"] == 71


def _eot_partitioned_metrics(scenario, parts, seed, plan=None):
    """Step like the coordinator does with EOTs: as far as every partition's bound allows.

    Also checks the bound itself: no partition sends a record that starts
    before the EOT it reported at the end of the previous step, or before the
    arrival of a record delivered to it in this step (which can cause a send).
    """
    sc = validate(scenario, partitioned=True)
    plan = plan or partition_plan(sc, parts)
    lookahead, windows = plan["lookahead"], plan["windows"]
    workers = [PartitionWorker(scenario, plan, part, seed) for part in range(parts)]
    inbound = [[] for _ in range(parts)]
    eots, done, rounds = None, 0, 0
    while done < windows:
        target = done + 1
        if eots is not None:
            earliest = min(eots + [r["arrive"] for box in inbound for r in box])
            horizon = earliest + lookahead - 1e-9
            safe = math.floor(horizon / lookahead)
            while safe > 0 and lookahead * safe > horizon:
                safe -= 1
            target = max(target, min(safe, windows))
        until = min(sc["duration"], lookahead * target)
        replies = [worker.step(until, inbound[part]) for part, worker in enumerate(workers)]
        rounds += 1
        next_inbound = [[] for _ in range(parts)]
        for part, reply in enumerate(replies):
            for record in reply["outbound"]:
                if eots is not None:
                    bound = min([eots[part]] + [r["arrive"] for r in inbound[part]])
                    assert record["start"] >= bound, (record, bound)
                assert record["arrive"] >= until - 1e-12
                next_inbound[plan["assignment"][record["to"]]].append(record)
        inbound = next_inbound
        eots = [reply["eot"] for reply in replies]
        assert all(until <= eot <= sc["duration"] for eot in eots)
        done = target
        if until >= sc["duration"]:
            break
    states = [worker.finish()["state"] for worker in workers]
    return merge_partition_states(scenario, states), rounds, windows


def _sparse_sites():
    """Three sites whose WAN traffic comes in rare bursts, so the cut is mostly quiet."""
    scenario = _three_sites()
    for flow in scenario["flows"]:
        if "to" in flow["id"]:
            flow["pattern"] = {"type": "onoff", "on_mean": 0.2, "off_mean": 4}
        else:
            flow["rate"] = 2
    return scenario


@pytest.mark.parametrize("make", [_three_sites, _sparse_sites])
@pytest.mark.parametrize("parts", [2, 3])
def test_eot_stepping_matches_single_process(make, parts):
    scenario = make()
    single = run_replication(scenario, 4)["metrics"]
    metrics, rounds, windows = _eot_partitioned_metrics(scenario, parts, 4)
    assert metrics == single
    assert rounds <= windows


def test_eot_stepping_skips_quiet_windows():
    metrics, rounds, windows = _eot_partitioned_metrics(_sparse_sites(), 3, 4)
    assert rounds < windows / 2


def test_eot_holds_with_failures_and_partitions_of_diamond():
    scenario = copy.deepcopy(DIAMOND)
    scenario["duration"] = 80
    for link in scenario["links"]:
        link.update(bandwidth=10, delay=0.2)
    baseline = run_replication(scenario, 11)["metrics"]
    for parts in (2, 3, 4):
        assert _eot_partitioned_metrics(scenario, parts, 11)[0] == baseline


def test_eot_is_the_run_end_when_nothing_can_reach_the_cut():
    """A partition whose traffic never reaches a cut link reports the run's end."""
    scenario = _three_sites()
    scenario["flows"] = [f for f in scenario["flows"] if f["id"] == "blocal"]
    scenario["events"] = []
    sc = validate(scenario, partitioned=True)
    plan = partition_plan(sc, 3)
    part = plan["assignment"]["ar0"]
    worker = PartitionWorker(scenario, plan, part, 1)  # site a sends nothing at all
    assert worker.step(1.0, [])["eot"] == scenario["duration"]


def test_window_cost_plan_cuts_only_slow_links_even_when_unbalanced():
    sc = validate(_three_sites(), partitioned=True)
    plain = partition_plan(sc, 2)
    assert plain["lookahead"] < 0.01  # balance first: one site is split over a fast link
    costed = partition_plan(sc, 2, window_cost=0.05)
    assert set(costed["cut_links"]) <= {"wanab", "wanbc", "wanca"}
    assert costed["lookahead"] == pytest.approx(0.001 + 0.04)
    assert sorted(costed["load"]) == [3, 6]
    assert costed["window_cost"] == 0.05
    assert costed == partition_plan(sc, 2, window_cost=0.05)
    assert "window_cost" not in plain
    # The unbalanced plan still runs to the single-process result.
    single = run_replication(_three_sites(), 9)["metrics"]
    assert _eot_partitioned_metrics(_three_sites(), 2, 9, plan=costed)[0] == single


def test_window_cost_zero_prefers_balance():
    sc = validate(_three_sites(), partitioned=True)
    plan = partition_plan(sc, 3, window_cost=0.0)
    assert plan["load"] == [3, 3, 3]


def test_plan_cli_takes_a_window_cost():
    proc = subprocess.run([sys.executable, str(SCRIPT), "--plan", "--parts", "2", "--window-cost", "0.05"],
                          input=json.dumps(_three_sites()), capture_output=True, text=True, check=True)
    plan = json.loads(proc.stdout)
    assert plan["window_cost"] == 0.05 and sorted(plan["load"]) == [3, 6]
    bad = subprocess.run([sys.executable, str(SCRIPT), "--plan", "--parts", "2", "--window-cost", "-1"],
                         input=json.dumps(_three_sites()), capture_output=True, text=True)
    assert bad.returncode == 1 and "window cost" in bad.stderr
