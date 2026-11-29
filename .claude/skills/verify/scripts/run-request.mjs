#!/usr/bin/env node
// Prints a POST /api/runs body for one of the GUI's sample networks, built by
// the same code the GUI uses (web/src/lib/network.ts).
//
// run-request.mjs <sample-id> <pdes|network> <coordinator> [parts|replications] [seed]
// Sample ids: dumbbell, campus, ring, isp, wan, backbone.
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const [id, kind, coordinator, count = "3", seed = "2026"] = process.argv.slice(2);
if (!id || !["pdes", "network"].includes(kind) || !coordinator) {
	console.error("usage: run-request.mjs <sample-id> <pdes|network> <coordinator> [parts|replications] [seed]");
	process.exit(64);
}
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const m = await import(pathToFileURL(path.join(root, "web/src/lib/network.ts")).href);
const sample = m.SAMPLES.find((s) => s.id === id);
if (!sample) { console.error(`no sample ${id}; have ${m.SAMPLES.map((s) => s.id).join(", ")}`); process.exit(64); }
const scenario = m.toWire(sample.scenario);
const body = kind === "pdes"
	? { kind, coordinator, scenario, parts: Number(count), base_seed: Number(seed), baseline: true }
	: { kind, coordinator, scenario, replications: Number(count), base_seed: Number(seed) };
console.log(JSON.stringify(body));
