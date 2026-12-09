# Agent API and MCP server

Reddi-REDD can run with no person in the loop. Another agent, a script or a single link hands over an exact Solana mint and gets a checked brief back. This is the free, rate-limited interface from [issue #60](https://github.com/nissan/reddi-redd/issues/60). Selling briefs per call over x402 is a separate owner decision ([#41](https://github.com/nissan/reddi-redd/issues/41)).

Base URL: `https://reddi-redd-web.vercel.app`. Every path below also works on `http://localhost:3000` after `npm run dev`. Without keys, only `mode: "synthetic"` is available locally.

## Safety rules that do not change

- **A mint is required to hire anyone.** A name or symbol only returns candidate mints, because names collide. Nothing is hired and nothing is charged.
- **The unattended cap.** A live run starts on its own only when the plan's quote is at or below `REDD_AUTO_MAX_USDC`, which defaults to 0.01 USDC. A typical plan quotes about 0.0016 to 0.0018 USDC. A caller may send `max_usdc` to lower the cap for its own call, but never to raise it. Above the cap, nothing starts and the quote is returned for a person to accept on the web page.
- **The same limits as the web page.** Only one paid devnet run can be in progress at a time, and the deployment allows `REDD_DAILY_RUN_CAP` live runs per 24 hours (default 20). A refusal says why, and nothing is charged.
- **Devnet only.** Live runs use live CoinGecko data for Solana mainnet tokens, but the specialists are paid in devnet test USDC from the app's demo wallet. The caller pays nothing and needs no key.

## One-link run

```
https://reddi-redd-web.vercel.app/?mint=<exact mint>&auto=1
```

The page quotes the plan and starts it with no clicks when the quote is under the cap, then shows the live agent flow and the brief. Add `&mode=synthetic` for a run on recorded made-up tokens (try `F8ZJwgFP3Nihc39goyHXNfdTtgMauw6bEMjSpn6P94Lp`, Acme Protocol). Without `auto=1`, the page stops at the plan. A `?q=<name>&auto=1` link only searches and asks you to pick the mint. The plan card on the home page links the one-link run for the mint you picked.

## HTTP: `POST /api/brief`

Request (JSON):

| Field | Required | Meaning |
|---|---|---|
| `mint` | yes, to run | Exact Solana mint, base58 |
| `mode` | no | `live` (default) or `synthetic` |
| `max_usdc` | no | Your cap for this call; lowers the deployment's cap |
| `wait_seconds` | no | 0 to 240, default 240. A longer run answers `202` with a URL to poll |
| `query` | instead of `mint` | A name or symbol: returns candidates only |

```bash
curl -s https://reddi-redd-web.vercel.app/api/brief \
  -H 'content-type: application/json' \
  -d '{"mint":"JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN","mode":"live"}'
```

A live run takes one to three minutes. Responses:

| Status | `error` | When |
|---|---|---|
| 200 | | The brief is done (below) |
| 202 | | Still running after `wait_seconds`; `GET` the `poll` URL until `status` is `done` or `failed` |
| 400 | `bad_request` | Missing or malformed mint, mode, cap or wait |
| 404 | `not_found` | The mint has no Solana pools on CoinGecko |
| 409 | `quote_over_cap` | The quote is above the cap; `quote` holds the plan. Nothing was hired |
| 409 | `run_in_progress` | Another paid run is in progress; `runningId` names it |
| 422 | `mint_required` | You sent a name; `candidates` lists the mints. Nothing was hired |
| 429 | `daily_cap_reached` | Today's live runs are used. Nothing was charged |
| 502 | | The run failed; `error` says why, and `chargedUsdc` shows what was charged |
| 503 | `live_unavailable` | This deployment has no live configuration; use `synthetic` |

A finished brief (abridged):

```json
{
  "id": "…", "status": "done", "mode": "live", "mint": "JUPy…vCN",
  "runUrl": "https://reddi-redd-web.vercel.app/runs/…",
  "poll": "https://reddi-redd-web.vercel.app/api/brief/…",
  "planner": { "steps": [{ "role": "market", "reason": "price and volume" }, "…"],
               "decisions": ["No deep Safety pass: no live authority and no concentration trigger in the baseline."],
               "quoteUsdc": "0.001615", "capUsdc": "0.010000" },
  "brief": {
    "asset": { "mint": "…", "name": "Jupiter", "symbol": "JUP", "confirmedBy": "selection", "pools": ["…"] },
    "synthetic": false,
    "summary": { "status": "ok", "text": "…", "checkNext": ["…"], "reasons": [] },
    "findings": [{ "role": "market", "text": "Listed price $0.42 [M2] …", "citations": ["M2", "M5"] }],
    "withheld": [{ "role": "safety", "text": "…", "reasons": ["…"] }],
    "evidence": [{ "id": "M2", "metric": "price_usd", "value": 0.42, "unit": "USD", "coverage": "present",
                   "source": "/coins/solana/contract/{mint}", "retrievedAt": "…", "synthetic": false }],
    "charges": { "network": "solana-devnet", "currency": "USDC", "totalChargedUsdc": "0.001687",
                 "budget": "…", "explorer": "https://explorer.solana.com/address/…?cluster=devnet",
                 "calls": [{ "role": "market", "status": 200, "inputTokens": 912, "outputTokens": 3120,
                             "costUsdc": "0.000358", "receiptVerified": true }] }
  },
  "markdown": "# Due-diligence brief: …"
}
```

- `findings` passed the claim checker. Each cites evidence IDs, and every cited ID is listed in `evidence` with its CoinGecko endpoint and retrieval time.
- `withheld` lists what the checker or a failed call removed, with the reasons. `text` is null when a specialist returned nothing usable.
- `charges.calls` lists one entry per hired specialist. `receiptVerified` means the specialist's signed receipt names this Budget.

`GET /api/brief/<id>` returns the same shape for any run, including runs started from the web page. `GET /api/brief` describes the endpoint and the current caps.

## MCP: `https://reddi-redd-web.vercel.app/api/mcp`

This is a stateless MCP server over Streamable HTTP. It answers every POST with JSON and uses no sessions or event streams. It offers two tools:

| Tool | What it does |
|---|---|
| `find_token` | `{query, mode?}`: candidate mints for a name or symbol. Read-only and free |
| `due_diligence_brief` | `{mint, mode?, max_usdc?}`: the same as `POST /api/brief`, waiting up to 240 s. The result is the JSON above, as text and as `structuredContent`. Refusals come back with `isError: true` and the same `error` codes |

Add it to an MCP client as a remote HTTP server. For example, in Claude Code:

```bash
claude mcp add --transport http reddi-redd https://reddi-redd-web.vercel.app/api/mcp
```

Then ask: "Find the JUP mint and get a due-diligence brief on it."

Raw JSON-RPC, for checking by hand:

```bash
curl -s https://reddi-redd-web.vercel.app/api/mcp -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

### The brief as A2UI 1.0 (#77)

A client that renders [A2UI 1.0](https://a2ui.org/specification/v1.0-mcp-extension-specification/) can ask for the finished brief as `application/a2ui+json`. It says which catalogs it renders on each `tools/call`, in either place the A2UI MCP extension defines:

```json
"_meta": { "io.modelcontextprotocol/clientCapabilities": { "extensions": { "org.a2ui/ui": {
  "rendererCapabilities": { "1.0": { "supportedCatalogIds": ["https://reddi-redd-web.vercel.app/a2ui/catalog/v1.json"] } } } } } }
```

or the legacy `"_meta": { "a2ui": { "rendererCapabilities": { "1.0": { "supportedCatalogIds": [...] } } } }`. The server is stateless, so capabilities sent only at `initialize` are not remembered; `initialize` reports what the server offers under `capabilities.extensions["org.a2ui/ui"].agentCapabilities`.

- Listing Reddi-REDD's catalog ([`/a2ui/catalog/v1.json`](https://reddi-redd-web.vercel.app/a2ui/catalog/v1.json)) gets verdict cards, figure tiles, payment steps and the cost summary. Listing only the A2UI basic catalog (`https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json`) gets the same brief built from `Column`, `Card`, `Text` and `Button`, which any 1.0 renderer draws.
- The view arrives as an extra `content` item, `{"type": "resource", "resource": {"uri": "a2ui://reddi-redd/brief/<run id>", "mimeType": "application/a2ui+json", "text": "<createSurface, updateComponents, updateDataModel>"}}`. The text item and `structuredContent` are the same as for any other client.
- No component carries a figure. Each value is a `{"@path"}` binding into a data model the server builds from the stored run. Before the view is sent, it runs through the official A2UI core (`@a2ui/web_core` 0.17, strict validation). A view the core refuses is not sent; `_meta["tech.reddi/a2ui"].withheld` says why. A run that is still going, an error or a run without a stored view gets no A2UI.
- The catalog's two functions only run in the host. An agent can't trigger them: `openExplorerLink` needs a click (`requiresUserActivation`) and `verifyReceipt` is `rendererOnly`.
- `GET /api/a2ui/card?mint=<mint>` returns the newest finished brief on that mint as a compact card in the same A2UI 1.0 envelope (`{runId, startedAt, synthetic, catalogId, messages}`): three verdict cards, up to four key figures and the cited sources. It is free, reads only the stored run and starts nothing. `404 no_brief` when there is none; `422 view_refused` if the official core rejects the view. GapWatch uses it for its due-diligence card (afterhours #65).
- [`/a2ui`](https://reddi-redd-web.vercel.app/a2ui) shows the recorded JUP brief as the official A2UI React renderer draws it with the basic catalog.

## Not included yet

- A scheduled re-check of a saved mint that reports what changed (stretch item 5 of #60) is not built.
- There is no per-caller key. The limits are per deployment, which is enough for judging. A public launch would need per-caller keys or x402 ([#41](https://github.com/nissan/reddi-redd/issues/41)).
