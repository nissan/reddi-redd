// Records the Reddi-REDD web demo as one silent clip per scene, plus a draft
// voiceover per scene (Kokoro-82M, voice af_heart) and a rough cut with the voice laid over.
//
// Run on a Mac with Google Chrome installed:
//   npm i --no-save playwright-core@1.57.0
//   node scripts/demo/record-web-demo.mjs --out ~/code/reddi-redd-captures/demo
//
// Scenes marked "booth": true (a terminal shot) are not recorded here; record them
// live in the booth. Their voice line is still generated.
//
// Flags:
//   --base <url>     web app (default https://reddi-redd-web.vercel.app)
//   --run <id>       the finished paid devnet run to show (default: the 10 Dec JUP run below)
//   --withheld-run <id>  a finished paid run whose checker withheld sentences, for the opening scene
//   --bonk-run <id>  a finished paid meme-coin run, shown after JUP in the post-quantum Go deeper
//   --no-voice       skip the voiceover and the rough cut
//   --recut          keep the recorded clips; only remake the voice and both cuts
//   --voice-engine   kokoro (default) or say (macOS fallback, not the demo voice)
//   env KOKORO_PY    python in the Kokoro venv (default ~/code/Kokoro-FastAPI/.venv/bin/python)
//   env KOKORO_SAY   one-shot script (default ~/rap-marketing/scripts/kokoro_say.py)
//   --kokoro-voice   default af_heart;  --kokoro-speed  default 1.0
//   --only <ids>     comma-separated scene ids to re-record; the others keep their clips
//
// Nothing here spends: scene 4 replays a finished paid run, Go deeper reads the stored
// run (its Budget is closed, so no specialist is hired), the Tesla comparison hires no
// agents, and the closing Ride the beam scene replays the same finished run. The recorder never presses
// "Run the agents" or "Open a budget", never types secrets, and only visits the public
// web app, Solana Explorer (devnet) and the public GitHub repository.

import { chromium } from "playwright-core";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import os from "node:os";

const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const BASE = flag("--base", "https://reddi-redd-web.vercel.app");
const OUT = resolve(flag("--out", join(os.homedir(), "code/reddi-redd-captures/demo")).replace(/^~/, os.homedir()));
const RUN = flag("--run", "63dfc3d9-8128-4c23-b9bc-3911e0986093"); // Jupiter, paid devnet run, report v6, 10 Dec 2026
const BONK_RUN = flag("--bonk-run", "9a89144d-d47c-467e-adf2-f5317e6473dd"); // BONK, paid devnet run, report v6, Budget closed
const WITHHELD_RUN = flag("--withheld-run", "355b8436-5b5e-494d-99f2-82fb6608be0f"); // PYTH, paid devnet run, 3 sentences withheld
const VOICE = !args.includes("--no-voice");
const ENGINE = flag("--voice-engine", "kokoro"); // kokoro (default) or say
const home = (p) => p.replace(/^~/, os.homedir());
const KOKORO_PY = home(process.env.KOKORO_PY ?? "~/code/Kokoro-FastAPI/.venv/bin/python");
const KOKORO_SAY = home(process.env.KOKORO_SAY ?? "~/rap-marketing/scripts/kokoro_say.py");
const KOKORO_VOICE = flag("--kokoro-voice", "af_heart");
const KOKORO_SPEED = Number(flag("--kokoro-speed", "1.0"));
const RECUT = args.includes("--recut"); // keep recorded clips; only remake voice and cuts
const ONLY = flag("--only", null)?.split(",") ?? null; // re-record just these scenes; others reuse existing clips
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
// The 3D flow view and brief visuals are WebGL: SwiftShader draws them at about 1.5 fps and stalls
// the page, so use the Mac's GPU through ANGLE Metal (60 fps on an M3). --swiftshader forces software.
const GL = args.includes("--swiftshader") ? ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] : ["--use-angle=metal", "--enable-gpu"];
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [`--window-size=${W},${H}`, ...GL, "--ignore-gpu-blocklist"] });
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
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, recordVideo: { dir: join(OUT, "raw"), size: { width: W, height: H } } });
  await ctx.addInitScript(`window.__caption = ${JSON.stringify(s.caption)};` + cursorAndCaption);
  const page = await ctx.newPage();
  // Recording starts with the context, on a blank white page; paint the app's dark background
  // first so the clip does not open on a white flash (the cut also drops any blank lead-in).
  await page.setContent("<html style='background:#0b0b14'><body style='margin:0;background:#0b0b14'></body></html>");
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

// Scenes 2 and 3 share one page in reality (home -> candidates -> quote), but are
// cut as separate clips so each can be paced to its line. Scene 3 replays the
// steps of scene 2 up to the point it starts. Nothing here presses "Run the agents".
async function homeToQuote(page, upTo) {
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.mouse.move(W / 2, H / 3);
  if (upTo === "find") {
    // The examples gallery: finished briefs open in one tap.
    const gallery = page.locator("a.example");
    await scrollTo(page, page.locator("h2", { hasText: "Finished briefs" }));
    for (let i = 0; i < Math.min(4, await gallery.count()); i++) await glide(page, gallery.nth(i));
    await sleep(600);
  }
  const live = page.locator("button", { hasText: "Paid run on Solana devnet" });
  if (await live.isEnabled()) await clickSlow(page, live);
  const q = page.locator("#q");
  await scrollTo(page, page.locator("#start"));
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
  await glide(page, page.locator(".quote button.go").last()); // hover only: no run is started
}

// A finished run opens at its last event with the brief below the flow view.
async function openRun(page, id) {
  await page.goto(`${BASE}/runs/${id}`, { waitUntil: "networkidle" });
  await page.locator("section.brief2").waitFor({ timeout: 60000 });
  await sleep(800);
}

await scene("s1-open", null, async (page) => {
  // A finished paid run whose checker withheld sentences: the reason in red, then the count on the result card.
  await openRun(page, WITHHELD_RUN);
  const why = page.locator("section.brief2 .why", { hasText: "withheld" }).first();
  await why.evaluate((el) => el.scrollIntoView({ behavior: "smooth", block: "center" }));
  await sleep(1200);
  await glide(page, why);
  await sleep(4500);
  await scrollTo(page, page.locator("section.brief2 header.result-card").first());
  await glide(page, page.locator("section.brief2 header.result-card .amber").first());
  await sleep(2000);
});

await scene("s2-find", null, (p) => homeToQuote(p, "find"));
await scene("s3-quote", null, (p) => homeToQuote(p, "quote"));

await scene("s4-run", null, async (page) => {
  // Replay of the finished paid devnet run in the 3D flow view; no new run is paid for.
  await openRun(page, RUN);
  await page.locator("section.stage").evaluate((el) => el.scrollIntoView({ block: "start" }));
  await sleep(600);
  const three = page.locator("section.stage button", { hasText: /^3D$/ });
  if (await three.count()) await three.first().click();
  await page.locator("select[aria-label='Replay speed']").selectOption({ label: "1x" });
  await clickSlow(page, page.locator("section.stage button", { hasText: /^Replay$/ }));
  await page.mouse.move(W / 2, H - 80, { steps: 10 });
  await sleep(1500);
  const ready = page.locator("section.stage").getByText("Report ready.", { exact: false });
  await ready.waitFor({ state: "visible", timeout: 4 * 60000 });
  await sleep(1500);
  await clickSlow(page, page.locator("section.stage a", { hasText: "Read the brief" }).last());
  await sleep(1500);
});
writeFileSync(join(OUT, "run-id.txt"), `${RUN}\nwithheld example: ${WITHHELD_RUN}\nmeme coin: ${BONK_RUN}\n`);

await scene("s5-brief", null, async (page) => {
  await openRun(page, RUN);
  const brief = page.locator("section.brief2");
  await scrollTo(page, brief.locator("header.result-card").first());
  await sleep(1500);
  await scrollTo(page, brief.locator("article.answer").first());
  await glide(page, brief.locator("article.answer").nth(0));
  await glide(page, brief.locator("article.answer").nth(1));
  await glide(page, brief.locator("article.answer").nth(2));
  await sleep(1000);
  // The visuals, then the one 3D / 2D pick that switches every visual on the page.
  const pools = () => brief.locator("h3:visible", { hasText: "Where the liquidity sits" }).first();
  await scrollTo(page, pools());
  await sleep(1500);
  await page.mouse.wheel(0, -260);
  await sleep(600);
  await clickSlow(page, page.locator("button", { hasText: "Traditional (2D)" }).first());
  await scrollTo(page, pools());
  await sleep(1800);
  await scrollTo(page, page.locator("section.xc.kx"));
  await sleep(2200);
  // Open one citation to show the CoinGecko endpoint and field behind a figure.
  await scrollTo(page, brief.locator("section.summary"));
  await clickSlow(page, brief.locator("section.summary .cite-value").first());
  await sleep(2500);
});

await scene("s6-deeper", null, async (page) => {
  // Go deeper on post-quantum exposure, for a blue chip (JUP) and then a meme coin (BONK). Both
  // Budgets are closed, so the panel reads the stored run (POST /api/ask only); no specialist is hired.
  for (const [id, scroll] of [[RUN, true], [BONK_RUN, false]]) {
    await openRun(page, id);
    const b = page.locator("button.go-deeper[aria-label='Go deeper on Post-quantum exposure']").first();
    await b.evaluate((el) => el.scrollIntoView({ behavior: "smooth", block: "center" }));
    await sleep(1000);
    await clickSlow(page, b);
    await page.locator(".concierge-close").waitFor({ timeout: 60000 });
    await page.mouse.move(W / 2, H / 2, { steps: 10 });
    await sleep(5000);
    if (scroll) {
      await page.mouse.wheel(0, 460);
      await sleep(2500);
      await clickSlow(page, page.locator(".concierge-close"));
      await sleep(600);
    }
  }
});

await scene("s7-stock", null, async (page) => {
  // A tokenized-stock comparison: live CoinGecko data and mainnet mint reads, no agents hired, nothing paid.
  await page.goto(BASE, { waitUntil: "networkidle" });
  await scrollTo(page, page.locator("#start"));
  const q = page.locator("#q");
  await clickSlow(page, q);
  await q.fill("");
  await q.pressSequentially("Tesla", { delay: 140 });
  await clickSlow(page, page.locator("form.search button[type=submit]"));
  const go = page.locator("button.go", { hasText: "Compare Solana wrappers" });
  await go.waitFor({ timeout: 30000 });
  await clickSlow(page, go);
  await page.waitForURL(/\/runs\//, { timeout: 90000 });
  console.log("stock comparison", page.url());
  const table = page.locator("table").first();
  await table.waitFor({ timeout: 3 * 60000 });
  await sleep(1000);
  await table.evaluate((el) => el.scrollIntoView({ behavior: "smooth", block: "center" }));
  await sleep(1500);
  const rows = table.locator("tbody tr");
  for (let i = 0; i < await rows.count(); i++) { await glide(page, rows.nth(i)); await sleep(500); }
  const pick = page.locator("p", { hasText: "Closest to the reference" }).first();
  await glide(page, pick);
  await sleep(2500);
});

await scene("s9-pay", null, async (page) => {
  await openRun(page, RUN);
  const pay = page.locator("section.brief2 section.payments");
  await scrollTo(page, pay);
  const rows = pay.locator("tbody tr");
  for (let i = 0; i < await rows.count(); i++) await glide(page, rows.nth(i));
  await sleep(1000);
  // The Budget account is deleted when it closes, so show the close transaction instead.
  const closeTx = pay.locator("a[href*='/tx/']", { hasText: "closed" }).first();
  await glide(page, closeTx);
  await sleep(1000);
  const href = await closeTx.getAttribute("href");
  if (href?.startsWith("https://explorer.solana.com/")) {
    await page.goto(href, { waitUntil: "domcontentloaded" });
    await page.getByText("Success", { exact: true }).first().waitFor({ timeout: 30000 }).catch(() => {});
    await sleep(4000);
  }
});

await scene("s11-assemble", null, async (page) => {
  // The closing beat: the same finished paid JUP run, replayed at 3x, ridden with "Ride the beam",
  // through the robot assembly. The 3D stage is pinned full-frame for the video and its buttons are
  // hidden; it is the app's own view. Times are saved so the cut can speed the ride and land the
  // assembly on the song's chorus. Nothing is paid: it is a replay.
  const t0 = Date.now();
  await openRun(page, RUN);
  await page.locator("section.stage").evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.locator("select[aria-label='Replay speed']").selectOption({ label: "3x" });
  await sleep(800);
  const ride = (Date.now() - t0) / 1000;
  await page.locator("section.stage button", { hasText: /^Ride the beam$/ }).click();
  await page.addStyleTag({ content: ".flow-stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;z-index:9990!important;margin:0!important;border-radius:0!important} .flow-stage .view-toggle, .flow-stage .flow-views, .flow-stage .sound-toggle, .flow-stage .sound-track{display:none!important}" });
  await page.evaluate(() => window.dispatchEvent(new Event("resize")));
  await page.mouse.move(W - 30, H - 30);
  await page.locator("section.stage").getByText("Report ready.", { exact: false }).waitFor({ state: "visible", timeout: 5 * 60000 });
  const ready = (Date.now() - t0) / 1000;
  await sleep(26000); // the robot assembles, then holds
  writeFileSync(join(OUT, "clips", "s11-assemble.times.json"), JSON.stringify({ ride, ready }));
});

// The end card laid over the last seconds of s11 (transparent PNG).
{
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  await page.setContent(`<!doctype html><style>html,body{margin:0;background:transparent}
.card{position:absolute;left:50%;transform:translateX(-50%);bottom:96px;padding:22px 40px 20px;border-radius:18px;background:rgba(11,11,20,.82);border:1px solid rgba(153,69,255,.55);box-shadow:0 0 40px rgba(20,241,149,.25);text-align:center;color:#fff;font-family:system-ui,-apple-system}
.k{font:700 13px system-ui;letter-spacing:.22em;color:#14F195;text-transform:uppercase}
.u{font:800 44px system-ui;margin:6px 0 4px;letter-spacing:-.01em}
.t{font:600 18px system-ui;color:#d9d3ff}
.s{font:500 13px system-ui;color:#a9a9c2;margin-top:10px}</style>
<div class=card><div class=k>Reddi-REDD · research you can verify</div><div class=u>reddi-redd-web.vercel.app</div><div class=t>Open source · callable by link, HTTP or MCP</div><div class=s>Market data from CoinGecko · Solana devnet · Not investment advice</div></div>`);
  await page.screenshot({ path: join(OUT, "clips", "endcard.png"), omitBackground: true });
  await page.close();
}

await browser.close();
} // end of recording (skipped with --recut)

// 3. Rough cut: each clip padded or sped up to its line, voice laid over, then joined.
if (!FFMPEG) {
  console.log("ffmpeg not found: silent clips and voice files are ready; no rough cut made.");
  process.exit(0);
}
const probe = (f) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString().trim());
// s11: 26 s. The ride (click to "Report ready") sped into 5 s, the robot assembly (22.5 s) at
// about 2.1x into 10.5 s, then a 10.5 s hold on the finished robot with the end card fading in at
// 16 s. Under it, the final chorus of the app's own song "Reddi Assemble" (1:56.3-2:22.3, so
// "Ready, ready for the team" lands as the assembly starts), and the closing line at 19 s with
// the music ducked. Also writes the song+line mix as the booth's reference audio for s11.
const SONG = join(here, "../../public/audio/assemble-song.mp3");
function assemble(silent, voice) {
  const { ride, ready } = JSON.parse(readFileSync(join(OUT, "clips", "s11-assemble.times.json"), "utf8"));
  const card = join(OUT, "clips", "endcard.png");
  const part = join(OUT, "clips", "s11-assemble.voiced.mp4");
  const a1 = ready - ride, b0 = ready, b1 = ready + 22.5, c1 = ready + 25.3;
  const audio = `[2:a]afade=t=in:d=0.6,afade=t=out:st=23.4:d=2.6,volume='0.6*if(between(t,18.7,24.9),0.32,1)':eval=frame[m];[3:a]adelay=19000|19000[vo];[m][vo]amix=inputs=2:normalize=0:duration=first[a]`;
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", silent, "-loop", "1", "-t", "26", "-i", card, "-ss", "116.3", "-t", "26", "-i", SONG, "-i", voice, "-filter_complex",
    `[0:v]fps=30,split=3[x][y][z];[x]trim=${ride.toFixed(2)}:${ready.toFixed(2)},setpts=(PTS-STARTPTS)/${(a1 / 5).toFixed(4)}[va];` +
    `[y]trim=${b0.toFixed(2)}:${b1.toFixed(2)},setpts=(PTS-STARTPTS)/2.142857[vb];[z]trim=${b1.toFixed(2)}:${c1.toFixed(2)},setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop_duration=7.7[vc];` +
    `[va][vb][vc]concat=n=3:v=1:a=0[v0];[1:v]format=rgba,fade=t=in:st=16:d=1:alpha=1[card];[v0][card]overlay=0:0:shortest=1,trim=0:26,setpts=PTS-STARTPTS[v];` + audio,
    "-map", "[v]", "-map", "[a]", "-t", "26", "-r", "30", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-ar", "48000", part]);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", "116.3", "-t", "26", "-i", SONG, "-i", voice, "-filter_complex", audio.replace("[2:a]", "[0:a]").replace("[3:a]", "[1:a]"), "-map", "[a]", "-ar", "48000", join(OUT, "voice", "s11-assemble-mix.wav")]);
  return part;
}
// Leading frames that are nearly all white (average luma > 150 of 255): the blank page before
// the first paint. The app is dark, so its own frames sit far below that.
function blankLead(clip) {
  const r = spawnSync("ffmpeg", ["-i", clip, "-vf", "fps=30,trim=end_frame=90,signalstats,metadata=print:key=lavfi.signalstats.YAVG", "-f", "null", "-"], { encoding: "utf8" });
  const y = [...r.stderr.matchAll(/YAVG=([0-9.]+)/g)].map((m) => Number(m[1]));
  const n = y.findIndex((v) => v < 150);
  return n > 0 ? n : 0;
}
const parts = [];
for (const s of scenes.filter((x) => !x.booth)) {
  const clip = join(OUT, "clips", `${s.id}.webm`);
  const silent = join(OUT, "clips", `${s.id}.mp4`);
  // Any blank white frames before the first page paints are replaced by a hold on the first
  // painted frame, so the clip keeps its length but never opens on a white flash.
  const lead = blankLead(clip);
  const hold = lead ? `,trim=start_frame=${lead},setpts=PTS-STARTPTS,tpad=start_mode=clone:start_duration=${(lead / 30).toFixed(6)}` : "";
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", clip, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-r", "30", "-vf", `fps=30,scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=0x0b0b14${hold}`, silent]);
  if (lead) console.log(`${s.id}: ${lead} blank lead-in frame(s) held on the first painted frame`);
  const voice = voiceFile(s.id);
  if (!existsSync(voice)) continue;
  if (s.id === "s11-assemble") { parts.push(assemble(silent, voice)); continue; }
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
// Silent full-length version for re-recording the voice in the booth: the rough cut's
// pictures with the draft voice taken out, so each scene keeps the pace of its line.
const silentParts = parts.map((p) => {
  const out = p.replace(/\.voiced\.mp4$/, ".paced.mp4");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", p, "-an", "-c:v", "copy", out]);
  return out;
});
const silentList = join(OUT, "concat-silent.txt");
writeFileSync(silentList, silentParts.map((p) => `file '${p}'`).join("\n"));
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", silentList, "-c", "copy", join(OUT, "reddi-redd-demo-silent.mp4")]);
console.log("rough cut", join(OUT, "reddi-redd-demo-roughcut.mp4"), probe(join(OUT, "reddi-redd-demo-roughcut.mp4")).toFixed(1) + "s");
console.log("silent", join(OUT, "reddi-redd-demo-silent.mp4"), probe(join(OUT, "reddi-redd-demo-silent.mp4")).toFixed(1) + "s");
