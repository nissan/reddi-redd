// Records the Reddi-REDD web demo as one silent clip per scene, plus a draft
// voiceover per scene (Kokoro-82M, voice af_heart) and a rough cut with the voice laid over.
//
// Run on a Mac with Google Chrome installed:
//   npm i --no-save playwright-core@1.57.0 marked@18.4.0
//   node scripts/demo/record-web-demo.mjs --out ~/code/reddi-redd-captures/demo
//
// Scenes marked "booth": true (a terminal shot) are not recorded here; record them
// live in the booth. Their voice line is still generated.
//
// Flags:
//   --base <url>     web app (default https://reddi-redd-web.vercel.app)
//   --run <id>       reuse an existing run instead of pressing "Run the agents"
//   --no-voice       skip the voiceover and the rough cut
//   --recut          keep the recorded clips; only remake the voice and both cuts
//   --voice-engine   kokoro (default) or say (macOS fallback, not the demo voice)
//   env KOKORO_PY    python in the Kokoro venv (default ~/code/Kokoro-FastAPI/.venv/bin/python)
//   env KOKORO_SAY   one-shot script (default ~/rap-marketing/scripts/kokoro_say.py)
//   --kokoro-voice   default af_heart;  --kokoro-speed  default 1.0
//   --only <ids>     comma-separated scene ids to re-record (needs --run)
//   --brief <path>   tokenized-stock brief markdown for the closing scene
//                    (default fixtures/rwa-live/brief-tesla-nyse-open.md)
//
// A fresh paid run spends devnet test USDC from the app's demo wallet (about
// 0.002). The owner approved one such run for the video on 7 Dec 2026.
// The recorder never types secrets and only visits the public web app,
// Solana Explorer (devnet) and the public GitHub repository.

import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import os from "node:os";

const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const BASE = flag("--base", "https://reddi-redd-web.vercel.app");
const OUT = resolve(flag("--out", join(os.homedir(), "code/reddi-redd-captures/demo")).replace(/^~/, os.homedir()));
const REUSE = flag("--run", null);
const VOICE = !args.includes("--no-voice");
const ENGINE = flag("--voice-engine", "kokoro"); // kokoro (default) or say
const home = (p) => p.replace(/^~/, os.homedir());
const KOKORO_PY = home(process.env.KOKORO_PY ?? "~/code/Kokoro-FastAPI/.venv/bin/python");
const KOKORO_SAY = home(process.env.KOKORO_SAY ?? "~/rap-marketing/scripts/kokoro_say.py");
const KOKORO_VOICE = flag("--kokoro-voice", "af_heart");
const KOKORO_SPEED = Number(flag("--kokoro-speed", "1.0"));
const RECUT = args.includes("--recut"); // keep recorded clips; only remake voice and cuts
const ONLY = flag("--only", null)?.split(",") ?? null; // re-record just these scenes; others reuse existing clips
const BRIEF = resolve(flag("--brief", join(dirname(fileURLToPath(import.meta.url)), "../../fixtures/rwa-live/brief-tesla-nyse-open.md")).replace(/^~/, os.homedir()));
const here = dirname(fileURLToPath(import.meta.url));
const scenes = JSON.parse(readFileSync(join(here, "scenes.json"), "utf8"));
const W = 1440, H = 900;
mkdirSync(join(OUT, "clips"), { recursive: true });
mkdirSync(join(OUT, "voice"), { recursive: true });
mkdirSync(join(OUT, "raw"), { recursive: true });

const has = (bin) => { try { execFileSync("which", [bin], { stdio: "ignore" }); return true; } catch { return false; } };
const FFMPEG = has("ffmpeg");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 1. Voice first, so each scene can hold for at least its line.
// The draft voice is Kokoro-82M, voice af_heart, the voice of the earlier Reddi
// demos. It runs one shot per line through the Kokoro-FastAPI venv on the owner's
// MacBook and ~/rap-marketing/scripts/kokoro_say.py (PyTorch on MPS, no server),
// the same way as the GapWatch kit. macOS `say` is only a fallback when asked
// for with --voice-engine say.
const voiceSec = {};
const voiceFile = (id) => join(OUT, "voice", `${id}.wav`);
const wavSec = (buf) => { // PCM WAV: data bytes / byte rate
  const rate = buf.readUInt32LE(28);
  let o = 12;
  while (o + 8 <= buf.length) { const id = buf.toString("ascii", o, o + 4), n = buf.readUInt32LE(o + 4); if (id === "data") return Math.min(n, buf.length - o - 8) / rate; o += 8 + n + (n % 2); }
  return (buf.length - 44) / rate;
};
if (VOICE && ENGINE === "kokoro" && !(existsSync(KOKORO_PY) && existsSync(KOKORO_SAY))) {
  console.error(`Kokoro not found (${KOKORO_PY}, ${KOKORO_SAY}). Set KOKORO_PY / KOKORO_SAY or pass --voice-engine say.`);
  process.exit(1);
}
for (const s of scenes) {
  voiceSec[s.id] = s.voice.split(/\s+/).length / 2.6; // estimate when no voice is made
  if (!VOICE) continue;
  const f = voiceFile(s.id);
  if (ENGINE === "kokoro") {
    // kokoro_say.py resolves paths relative to its repo, so run it from there.
    execFileSync(KOKORO_PY, ["-I", KOKORO_SAY, "-", f, KOKORO_VOICE, String(KOKORO_SPEED)], { cwd: dirname(dirname(KOKORO_SAY)), env: { ...process.env, PYTORCH_ENABLE_MPS_FALLBACK: "1" }, input: s.voice, stdio: ["pipe", "inherit", "inherit"] }); // text on stdin ("-")
    const buf = readFileSync(f);
    voiceSec[s.id] = wavSec(buf);
  } else {
    if (!has("say")) continue;
    execFileSync("say", ["-r", "175", "--file-format=WAVE", "--data-format=LEI16@24000", "-o", f, s.voice]);
    voiceSec[s.id] = wavSec(readFileSync(f));
  }
}
console.log("voice seconds", voiceSec);

if (!RECUT) {
// 2. Browser. Headless Chrome records video without a cursor, so draw one.
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [`--window-size=${W},${H}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"] });
const phoneBrowser = await chromium.launch({ channel: "chrome", headless: true, args: ["--window-size=390,844", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"] });
const cursorAndCaption = `
  addEventListener('DOMContentLoaded', () => {
    const c = document.createElement('div');
    c.id = '__cur';
    c.style.cssText = 'position:fixed;z-index:99999;width:18px;height:18px;border-radius:50%;background:rgba(255,255,255,.85);border:2px solid #9945FF;box-shadow:0 0 12px #14F195;pointer-events:none;transform:translate(-50%,-50%);left:-40px;top:-40px;transition:left .05s linear, top .05s linear';
    document.body.appendChild(c);
    addEventListener('mousemove', (e) => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
    addEventListener('mousedown', () => { c.style.transform = 'translate(-50%,-50%) scale(.7)'; }, true);
    addEventListener('mouseup', () => { c.style.transform = 'translate(-50%,-50%)'; }, true);
    const cap = document.createElement('div');
    cap.id = '__cap';
    cap.style.cssText = 'position:fixed;z-index:99998;left:16px;bottom:16px;padding:6px 12px;border-radius:8px;background:rgba(10,10,20,.78);color:#fff;font:600 14px system-ui;letter-spacing:.2px;pointer-events:none;max-width:80vw';
    cap.textContent = window.__caption || '';
    document.body.appendChild(cap);
  });`;

async function scene(id, opts, body) {
  if (ONLY && !ONLY.includes(id)) { console.log("skip", id); return; }
  const s = scenes.find((x) => x.id === id);
  const ctx = await (opts?.isMobile ? phoneBrowser : browser).newContext({ viewport: opts?.viewport ?? { width: W, height: H }, deviceScaleFactor: 1, isMobile: !!opts?.isMobile, hasTouch: !!opts?.isMobile, userAgent: opts?.userAgent, recordVideo: { dir: join(OUT, "raw"), size: opts?.viewport ?? { width: W, height: H } } });
  await ctx.addInitScript(`window.__caption = ${JSON.stringify(s.caption)};` + cursorAndCaption);
  const page = await ctx.newPage();
  const t0 = Date.now();
  const out = await body(page);
  const hold = voiceSec[id] * 1000 + 1200 - (Date.now() - t0);
  if (hold > 0) await sleep(hold);
  const v = page.video();
  await ctx.close();
  const dest = join(OUT, "clips", `${id}.webm`);
  renameSync(await v.path(), dest);
  console.log("clip", dest, ((Date.now() - t0) / 1000).toFixed(1) + "s");
  return out;
}

async function glide(page, locator) {
  const b = await locator.boundingBox();
  if (!b) return;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 25 });
  await sleep(250);
}
async function clickSlow(page, locator) { await glide(page, locator); await locator.click(); }
async function scrollTo(page, locator) {
  await locator.evaluate((el) => el.scrollIntoView({ behavior: "smooth", block: "start" }));
  await sleep(1200);
}

// Scenes 1-4 share one page in reality (home -> quote -> run), but are cut as
// separate clips so each can be paced to its line. Scenes 2-4 replay the
// same steps up to the point each scene starts.
async function homeToQuote(page, upTo) {
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.mouse.move(W / 2, H / 3);
  if (upTo === "home") {
    await sleep(3000);
    await clickSlow(page, page.locator("summary", { hasText: "How the specialists are paid" }));
    return;
  }
  const live = page.locator("button", { hasText: "Paid run on Solana devnet" });
  if (await live.isEnabled()) await clickSlow(page, live);
  const q = page.locator("#q");
  await clickSlow(page, q);
  await q.fill(""); // the field starts with "JUP" prefilled
  await q.pressSequentially("JUP", { delay: 160 });
  await clickSlow(page, page.locator("form.search button[type=submit]"));
  const cand = page.locator("button.cand", { hasText: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN" });
  await cand.waitFor({ timeout: 30000 });
  if (upTo === "find") { await glide(page, cand); return; }
  await clickSlow(page, cand);
  await page.locator(".quote").waitFor({ timeout: 60000 });
  await scrollTo(page, page.locator(".quote"));
  if (upTo === "quote") { await glide(page, page.locator(".quote button.go")); return; }
}

await scene("s1-home", null, (p) => homeToQuote(p, "home"));
await scene("s2-find", null, (p) => homeToQuote(p, "find"));
await scene("s3-quote", null, (p) => homeToQuote(p, "quote"));

let runId = REUSE;
await scene("s4-run", null, async (page) => {
  if (runId) {
    await page.goto(`${BASE}/runs/${runId}`, { waitUntil: "networkidle" });
  } else {
    await homeToQuote(page, "quote");
    await clickSlow(page, page.locator(".quote button.go"));
    await page.waitForURL(/\/runs\//, { timeout: 60000 });
    runId = page.url().split("/runs/")[1].split(/[?#]/)[0];
    console.log("run id", runId);
  }
  await page.mouse.move(W - 200, H - 120, { steps: 10 });
  await page.locator("section.brief2").waitFor({ timeout: 8 * 60000 });
  await sleep(1500);
});
writeFileSync(join(OUT, "run-id.txt"), runId + "\n");

const openFinished = async (page) => {
  await page.goto(`${BASE}/runs/${runId}`, { waitUntil: "networkidle" });
  await page.locator("input.scrub:not([disabled])").waitFor({ timeout: 60000 }); // disabled until the run has loaded
  await page.locator("input.scrub").focus();
  await page.keyboard.press("End");
  await page.locator("section.brief2").waitFor({ timeout: 30000 });
  await sleep(800);
};

await scene("s5-brief", null, async (page) => {
  await openFinished(page);
  const brief = page.locator("section.brief2");
  await scrollTo(page, brief.locator("header.result-card"));
  await glide(page, brief.locator(".rui-glance .rui-tiles"));
  await sleep(1500);
  await scrollTo(page, brief.locator(".rui-glance section.rui-pools"));
  await glide(page, brief.locator(".rui-glance section.rui-pools .cite-value").first());
  await sleep(1500);
  await glide(page, brief.locator(".rui-glance section.rui-holders .cite-value").first());
  await sleep(1200);
  await scrollTo(page, brief.locator(".answers"));
  await glide(page, brief.locator(".answers article").last());
  await sleep(2000);
  // Open one citation to show the CoinGecko endpoint and field behind a figure.
  await scrollTo(page, brief.locator("section.summary"));
  await clickSlow(page, brief.locator("section.summary .cite-value").first());
  await sleep(2500);
});

await scene("s6-pay", null, async (page) => {
  await openFinished(page);
  const pay = page.locator("section.brief2 .payments");
  await scrollTo(page, pay);
  await glide(page, pay.locator(".tablewrap tr").last());
  await sleep(1500);
  // The Budget account is deleted when it closes, so show the close transaction instead.
  const closeTx = pay.locator("a[href*='/tx/']", { hasText: "closed" }).first();
  await glide(page, closeTx);
  await sleep(1500);
  const href = await closeTx.getAttribute("href");
  if (href?.startsWith("https://explorer.solana.com/")) {
    await page.goto(href, { waitUntil: "domcontentloaded" });
    await page.getByText("Success", { exact: true }).first().waitFor({ timeout: 30000 }).catch(() => {});
    await sleep(4000);
  }
});

await scene("s7-replay", null, async (page) => {
  await page.goto(`${BASE}/runs/${runId}`, { waitUntil: "networkidle" });
  await page.locator("input.scrub:not([disabled])").waitFor({ timeout: 60000 }); // disabled until the run has loaded
  await page.locator("input.scrub").focus();
  await page.keyboard.press("End");
  await sleep(500);
  await page.locator("select[aria-label='Replay speed']").selectOption({ label: "1/10x" });
  await clickSlow(page, page.locator(".controls button", { hasText: "Replay" }));
  await page.mouse.move(W - 200, H - 120, { steps: 10 });
});

await scene("s8-phone", { viewport: { width: 390, height: 844 }, isMobile: true, userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36" }, async (page) => {
  await page.goto(BASE, { waitUntil: "networkidle" });
  await sleep(2500);
  await page.mouse.wheel(0, 500);
  await sleep(2000);
  await page.goto(`${BASE}/runs/${runId}`, { waitUntil: "networkidle" });
  await page.locator("input.scrub:not([disabled])").waitFor({ timeout: 60000 });
  await sleep(3000);
});

await scene("s9-close", null, async (page) => {
  const md = readFileSync(BRIEF, "utf8");
  const { marked } = await import("marked"); // npm i --no-save marked@18.4.0 next to the recorder
  const body = marked.parse(md);
  await page.setContent(`<!doctype html><meta charset="utf-8"><title>Tokenized stock brief</title>
<style>body{margin:0;background:#0b0b14;color:#e8e8f0;font:16px/1.5 system-ui}article{max-width:1240px;margin:0 auto;padding:40px 48px 120px}
h1{font-size:30px;margin:0 0 12px}h2{font-size:22px;margin:28px 0 10px;color:#14F195}table{border-collapse:collapse;font-size:13px;width:100%}
th,td{border:1px solid #2a2a40;padding:6px 8px;text-align:left;vertical-align:top}th{background:#16162a}code{color:#c9b6ff}
li{font-size:12px;color:#aab;margin:2px 0;overflow-wrap:anywhere}strong{color:#fff}.src{font-size:12px;color:#889;margin-bottom:16px}</style>
<article><div class="src">fixtures/rwa-live/${BRIEF.split("/").pop()} · generated by the Reddi-REDD researcher from live CoinGecko data and Solana mainnet mint reads</div>${body}</article>`, { waitUntil: "load" });
  await page.mouse.move(W / 2, H / 2);
  await sleep(4000);
  await page.mouse.wheel(0, 380);
  await sleep(3500);
  await page.mouse.wheel(0, 380);
});

await browser.close();
await phoneBrowser.close();
} // end of recording (skipped with --recut)

// 3. Rough cut: each clip padded or sped up to its line, voice laid over, then joined.
if (!FFMPEG) {
  console.log("ffmpeg not found: silent clips and voice files are ready; no rough cut made.");
  process.exit(0);
}
const probe = (f) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString().trim());
const parts = [];
for (const s of scenes.filter((x) => !x.booth)) {
  const clip = join(OUT, "clips", `${s.id}.webm`);
  const silent = join(OUT, "clips", `${s.id}.mp4`);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", clip, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-r", "30", "-vf", `scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=0x0b0b14`, silent]);
  const voice = voiceFile(s.id);
  if (!existsSync(voice)) continue;
  const v = probe(silent), a = probe(voice) + 0.8;
  const speed = v > a + 2 ? v / a : 1; // long live run: speed up to fit the line
  const part = join(OUT, "clips", `${s.id}.voiced.mp4`);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", silent, "-i", voice, "-filter_complex", `[0:v]setpts=PTS/${speed.toFixed(3)},tpad=stop_mode=clone:stop_duration=2[v];[1:a]apad[a]`, "-map", "[v]", "-map", "[a]", "-t", a.toFixed(2), "-r", "30", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-ar", "48000", part]);
  if (speed > 1) console.log(`${s.id}: sped up ${speed.toFixed(1)}x in the rough cut (silent clip keeps real time)`);
  parts.push(part);
}
const list = join(OUT, "concat.txt");
writeFileSync(list, parts.map((p) => `file '${p}'`).join("\n"));
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", join(OUT, "reddi-redd-demo-roughcut.mp4")]);
// Silent full-length version for re-recording the voice in the booth.
const silentList = join(OUT, "concat-silent.txt");
writeFileSync(silentList, scenes.filter((x) => !x.booth).map((s) => `file '${join(OUT, "clips", `${s.id}.mp4`)}'`).join("\n"));
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", silentList, "-c", "copy", join(OUT, "reddi-redd-demo-silent.mp4")]);
console.log("rough cut", join(OUT, "reddi-redd-demo-roughcut.mp4"), probe(join(OUT, "reddi-redd-demo-roughcut.mp4")).toFixed(1) + "s");
console.log("silent", join(OUT, "reddi-redd-demo-silent.mp4"), probe(join(OUT, "reddi-redd-demo-silent.mp4")).toFixed(1) + "s");
