#!/usr/bin/env node
// Opens a GUI page in headless Chromium, clicks buttons by their visible text,
// screenshots it, and prints console errors plus an optional evaluated value.
//
// drive.mjs <url> <out.png> [--width 1440] [--height 1800] [--click "Text"]...
//           [--wait ms] [--eval "js expression"] [--full]
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const puppeteer = createRequire(path.join(here, "../.deps/package.json"))("puppeteer-core");

const [url, out, ...rest] = process.argv.slice(2);
if (!url || !out) {
	console.error("usage: drive.mjs <url> <out.png> [--width N] [--height N] [--click TEXT]... [--wait MS] [--eval JS] [--full]");
	process.exit(64);
}
const opts = { width: 1440, height: 1800, clicks: [], wait: 1500, evalJs: null, full: false };
for (let i = 0; i < rest.length; i += 1) {
	const flag = rest[i];
	if (flag === "--full") opts.full = true;
	else if (flag === "--click") opts.clicks.push(rest[++i]);
	else if (flag === "--eval") opts.evalJs = rest[++i];
	else if (flag === "--width" || flag === "--height" || flag === "--wait") opts[flag.slice(2)] = Number(rest[++i]);
	else { console.error(`unknown flag ${flag}`); process.exit(64); }
}

const browser = await puppeteer.launch({ executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium", args: ["--no-sandbox"] });
const page = await browser.newPage();
await page.setViewport({ width: opts.width, height: opts.height });
const consoleErrors = [];
page.on("pageerror", (e) => consoleErrors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
let status = 0;
try {
	await page.goto(url, { waitUntil: "networkidle2" });
	for (const text of opts.clicks) {
		const button = await page.waitForSelector(`xpath/.//button[normalize-space()=${JSON.stringify(text)}]`, { timeout: 10_000 });
		await button.click();
		await new Promise((r) => setTimeout(r, 500));
	}
	await new Promise((r) => setTimeout(r, opts.wait));
	const value = opts.evalJs ? await page.evaluate(opts.evalJs) : undefined;
	await page.screenshot({ path: out, fullPage: opts.full });
	console.log(JSON.stringify({ url, out, consoleErrors, value }, null, 1));
	if (consoleErrors.length) status = 1;
} catch (error) {
	console.error(String(error));
	status = 2;
} finally {
	await browser.close();
}
process.exit(status);
