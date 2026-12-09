/**
 * A minimal, stateless MCP server over Streamable HTTP (JSON responses only) for
 * issue #60: agent clients add `https://<app>/api/mcp` and get two tools that wrap
 * the same service as `POST /api/brief`. No sessions, no server-sent events.
 */

import type { BriefView } from "./view.ts";
import { briefMessages } from "./a2ui/brief-view.ts";
import { A2UI_EXTENSION, A2UI_MIME } from "./a2ui/export.ts";
import { agentCapabilities, pickCatalog, rendererCatalogs } from "./a2ui/negotiate.ts";

export const PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

export interface ToolResult {
  /** The JSON the tool returns; sent as text and as structured content. */
  body: Record<string, unknown>;
  isError: boolean;
}

export interface McpTools {
  findToken(args: { query: string; mode?: string }): Promise<ToolResult>;
  brief(args: { mint: string; mode?: string; max_usdc?: number }): Promise<ToolResult>;
  /**
   * The stored brief's reading view for a finished due_diligence_brief result, so the answer can
   * also go out as A2UI (#77). Null when the run is not done or not stored. Optional: without it
   * the server answers JSON only.
   */
  briefView?(body: Record<string, unknown>): Promise<BriefView | null>;
}

/** Our own `_meta` key: why an A2UI view the client asked for was not sent. */
export const REDD_A2UI_META = "tech.reddi/a2ui";

const MODE = { type: "string", enum: ["live", "synthetic"], description: "live = CoinGecko live data, specialists paid in devnet test USDC from the app's demo wallet (rate-limited). synthetic = recorded made-up tokens, nothing paid." };

export const TOOLS = [
  {
    name: "find_token",
    title: "Find a Solana token's mint",
    description:
      "Look up Solana tokens by name or symbol on CoinGecko's onchain pools and return candidate mints with their deepest pool. Hires no agent and costs nothing. Names collide, so pick the exact mint before calling due_diligence_brief.",
    inputSchema: { type: "object", properties: { query: { type: "string", description: "Token name, symbol or mint" }, mode: MODE }, required: ["query"] },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: "due_diligence_brief",
    title: "Checked due-diligence brief for a Solana token",
    description:
      "Run Reddi-REDD on one exact Solana mint: a planner reads CoinGecko evidence, hires Market, Liquidity, Safety (plus a deep Safety pass when the evidence calls for it) and a Composer, and a claim checker withholds any figure that does not match its cited CoinGecko source. Returns findings with citations, withheld items with reasons, the planner's decisions and the charges with receipts. Refuses without running when the quote is above the app's unattended cap or the daily cap is used. Takes 1 to 3 minutes live.",
    inputSchema: {
      type: "object",
      properties: {
        mint: { type: "string", description: "Exact Solana mint address (base58)" },
        mode: MODE,
        max_usdc: { type: "number", description: "Your own spending cap for this run in USDC; it can lower the app's cap, never raise it" },
      },
      required: ["mint"],
    },
    annotations: { readOnlyHint: false, openWorldHint: true },
  },
];

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };

function error(id: Rpc["id"], code: number, message: string) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

/** Handle one JSON-RPC message. Returns null for a notification (the route answers 202 with no body). */
export async function handleMcp(msg: unknown, tools: McpTools, server: { name: string; version: string }): Promise<Record<string, unknown> | null> {
  if (Array.isArray(msg)) return error(null, -32600, "batches are not supported");
  const m = (msg && typeof msg === "object" ? msg : {}) as Rpc;
  if (m.jsonrpc !== "2.0" || typeof m.method !== "string") return error(m.id, -32600, "invalid JSON-RPC request");
  if (m.id === undefined) return null; // notifications (initialized, cancelled) need no answer
  const ok = (result: unknown) => ({ jsonrpc: "2.0", id: m.id, result });
  switch (m.method) {
    case "initialize": {
      const asked = String(m.params?.protocolVersion ?? "");
      return ok({
        protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
        // A2UI 1.0 MCP extension: the catalogs this server can answer with (legacy servers MAY say so here).
        capabilities: { tools: { listChanged: false }, extensions: { [A2UI_EXTENSION]: { agentCapabilities: agentCapabilities() } } },
        serverInfo: server,
        instructions: "Find the exact mint with find_token, then call due_diligence_brief with it. Figures in the brief are checked against CoinGecko; withheld items say why.",
      });
    }
    case "ping":
      return ok({});
    case "tools/list":
      return ok({ tools: TOOLS });
    case "tools/call": {
      const name = String(m.params?.name ?? "");
      const args = (m.params?.arguments ?? {}) as Record<string, unknown>;
      let r: ToolResult;
      if (name === "find_token") r = await tools.findToken({ query: String(args.query ?? ""), mode: args.mode as string | undefined });
      else if (name === "due_diligence_brief")
        r = await tools.brief({ mint: String(args.mint ?? ""), mode: args.mode as string | undefined, max_usdc: args.max_usdc === undefined ? undefined : Number(args.max_usdc) });
      else return error(m.id, -32602, `unknown tool ${name}`);
      const result: Record<string, unknown> = { content: [{ type: "text", text: JSON.stringify(r.body, null, 2) }], structuredContent: r.body, isError: r.isError };
      if (name === "due_diligence_brief") await addA2ui(result, r, m.params, tools);
      return ok(result);
    }
    default:
      return error(m.id, -32601, `method not found: ${m.method}`);
  }
}

/**
 * Add the brief as an embedded `application/a2ui+json` resource when the client advertised an
 * A2UI 1.0 catalog we can answer with (A2UI MCP extension, catalog-negotiated tool). The text and
 * structuredContent stay exactly as for any other client. Errors and unfinished runs get no view.
 */
async function addA2ui(result: Record<string, unknown>, r: ToolResult, params: Record<string, unknown> | undefined, tools: McpTools) {
  const catalogId = pickCatalog(rendererCatalogs(params));
  if (!catalogId || r.isError || !tools.briefView) return;
  const id = typeof r.body.id === "string" ? r.body.id : "";
  const why = (reasons: string[]) => (result._meta = { [REDD_A2UI_META]: { catalogId, withheld: reasons } });
  if (r.body.status !== "done" || !id) return why(["the brief is still running; its JSON arrives at the poll URL (calling the tool again starts a new run)"]);
  const view = await tools.briefView(r.body).catch(() => null);
  if (!view) return why(["the stored brief has no reading view"]);
  const built = briefMessages(view, catalogId, `brief_${id.replace(/[^A-Za-z0-9_]/g, "_")}`, { extensions: { reddi_redd: { runId: id } } });
  if (!built.ok) return why(built.reasons);
  (result.content as unknown[]).push({
    type: "resource",
    resource: { uri: `a2ui://reddi-redd/brief/${id}`, mimeType: A2UI_MIME, text: JSON.stringify(built.messages) },
    annotations: { audience: ["user"] },
  });
}
