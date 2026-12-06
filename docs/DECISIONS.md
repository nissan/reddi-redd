# Decisions log

Choices made during the autonomous build (Nissan's standing rule, 6 Dec 2026: present options and a recommendation; with no reply in 5 minutes, take the recommendation and log it here for review after the demo). Each entry says who decided.

| Date (Sydney) | Decision | Options considered | Decided by | Revisit |
|---|---|---|---|---|
| 6 Dec | Judges' paid web runs are paid from a server-held **devnet** buyer wallet, one live run at a time, daily cap `REDD_DAILY_RUN_CAP` (default 20), Budget lock capped at `REDD_MAX_BUDGET_USDC` (default 0.1). | Judge connects own wallet; server devnet wallet rate-limited; synthetic only | Nissan (decision card) | If the cap is hit during judging |
| 6 Dec | The web app lives at the repo root as a Next.js 16 app (`app/`, `lib/`, `components/`) importing the same `src/` modules as the CLI, with its own `tsconfig.web.json`. | Separate `web/` package; root app | Builder (recommendation, no conflict) | Before the Vercel project is created |
| 6 Dec | Runs and their events are stored in Supabase schema `redd_web` (migration `20261206090000`) through the existing `provider_kit_app` login; no admin DB credentials in Vercel. Without `REDD_DATABASE_URL` the app uses an in-memory store. | New DB role; reuse provider_kit_app; Vercel KV | Builder | If the providers' and web app's data should be separated |
| 6 Dec | One event stream (`src/events.ts`) feeds the CLI (`--events`), the live view and the replay; events are redacted at emit time and never carry keys, keypairs or model payloads. Synthetic runs emit 0 cost and 0 tokens rather than estimates. | Separate live and replay logs | Builder | — |
| 6 Dec | Replay pacing: 1x, 1/5x (default), 1/10x; each event shows at least 800 ms when slowed; real gaps over 3 s (model think time) are compressed to 2.5 s and labelled with their real duration. | Linear slow-down only | Builder | After the first recorded demo |
| 6 Dec | Deployed the judge app as Vercel project `reddi-redd-web` (Redditech team, sin1, Vercel login only on previews so judges can open production), reusing the devnet BUYER wallet 9psLeV…GGDN. | New project vs reuse providers project; dedicated vs existing devnet wallet | Nissan (deploy card; "please retry 1password" without asking for a separate wallet) | If judge runs drain the wallet |
| 6 Dec | Quote estimates resized to measured devnet usage (reasoning models: output 1k–8k tokens per call), so the quote matches the charge within about 10% instead of 2.5x under. | Keep low estimates; show a range | Builder | After a mainnet model is chosen (#8) |
