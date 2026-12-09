/**
 * Which A2UI catalogs an MCP client can render (#77), read as the A2UI 1.0 MCP extension says:
 * https://a2ui.org/specification/v1.0-mcp-extension-specification/
 *
 * Order: (1) MCP 2026-07-28 per-request client capabilities in
 * `_meta["io.modelcontextprotocol/clientCapabilities"].extensions["org.a2ui/ui"]`, (2) legacy
 * per-request `_meta.a2ui`, (3) capabilities from `initialize`. The first non-empty
 * `rendererCapabilities` wins. This server is stateless, so (3) applies only to the
 * `initialize` call itself; clients must send (1) or (2) on each `tools/call` to get A2UI.
 */
import { A2UI_EXTENSION, SUPPORTED_CATALOG_IDS } from "./export.ts";

export const MODERN_CAPS_KEY = "io.modelcontextprotocol/clientCapabilities";

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | undefined => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : undefined);

/** The `"1.0"` renderer capabilities' catalog ids, or null when the client advertised none. */
function catalogsOf(rendererCapabilities: unknown): string[] | null {
  const v1 = obj(obj(rendererCapabilities)?.["1.0"]);
  const ids = v1?.supportedCatalogIds;
  if (!Array.isArray(ids)) return null;
  const out = ids.filter((x): x is string => typeof x === "string");
  return out.length ? out : null;
}

/** Catalog ids the client says it renders, from a tools/call `params` (or initialize `params`). Null: no A2UI. */
export function rendererCatalogs(params: unknown): string[] | null {
  const p = obj(params);
  const meta = obj(p?._meta);
  const modern = obj(obj(obj(meta?.[MODERN_CAPS_KEY])?.extensions)?.[A2UI_EXTENSION]);
  const legacy = obj(meta?.a2ui);
  const session = obj(obj(p?.capabilities)?.a2ui) ?? obj(obj(obj(p?.capabilities)?.extensions)?.[A2UI_EXTENSION]);
  for (const source of [modern, legacy, session]) {
    const ids = catalogsOf(source?.rendererCapabilities);
    if (ids) return ids;
  }
  return null;
}

/** The catalog to answer with: ours when the client lists it, else the basic catalog, else none. */
export function pickCatalog(clientIds: string[] | null): string | null {
  if (!clientIds) return null;
  return SUPPORTED_CATALOG_IDS.find((id) => clientIds.includes(id)) ?? null;
}

/** What this server advertises at initialize: A2UI 1.0, our catalog and the basic one, no inline catalogs. */
export function agentCapabilities() {
  return { "1.0": { supportedCatalogIds: [...SUPPORTED_CATALOG_IDS], acceptsInlineCatalogs: false } };
}
