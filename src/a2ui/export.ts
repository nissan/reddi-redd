/**
 * The catalog as other agents and A2UI hosts see it (#77).
 *
 * The component definitions come from catalog.ts (#82, later the @redditech/reddi-ui package,
 * #74); nothing here writes a component schema by hand. This module adds what an outside host
 * needs on top: the functions a view may use, with the A2UI 1.0 caller rules, and a load through
 * the official A2UI core (@a2ui/web_core) so a catalog the spec would refuse never gets published.
 */
import { Catalog, basicCatalog, type CatalogApi } from "@a2ui/web_core/v1_0";
import { catalogDocument, CATALOG_ID } from "./catalog.ts";

export { CATALOG_ID };
export const A2UI_MIME = "application/a2ui+json";
export const A2UI_EXTENSION = "org.a2ui/ui";
/** The A2UI 1.0 basic catalog, which every 1.0 renderer ships. */
export const BASIC_CATALOG_ID = basicCatalog.id;
/** Catalogs this server can answer with, best first. */
export const SUPPORTED_CATALOG_IDS = [CATALOG_ID, BASIC_CATALOG_ID];

/**
 * Functions a view from this catalog may call. Both run in the host's renderer only: an agent
 * can never open a link or claim a receipt checked. Opening the explorer also needs a click
 * (A2UI 1.0 `requiresUserActivation`, which forces `rendererOnly`).
 */
export const FUNCTIONS = {
  openExplorerLink: {
    type: "object",
    description: "Open a Solana explorer page for a transaction, account or Budget from the brief. Needs a user gesture; an agent cannot call it.",
    returnType: "void",
    allowedCallers: "rendererOnly",
    requiresUserActivation: true,
    properties: {
      "@call": { const: "openExplorerLink" },
      args: {
        type: "object",
        properties: { url: { type: "string", format: "uri", pattern: "^https://explorer\\.solana\\.com/" } },
        required: ["url"],
        additionalProperties: false,
      },
    },
    required: ["@call", "args"],
  },
  verifyReceipt: {
    type: "object",
    description: "Check a specialist's signed receipt (ed25519 over the canonical bytes) in the host, and return whether it verifies. The agent cannot call it, so it cannot report a receipt as checked.",
    returnType: "boolean",
    allowedCallers: "rendererOnly",
    properties: {
      "@call": { const: "verifyReceipt" },
      args: {
        type: "object",
        properties: {
          receipt: { type: "object", properties: { "@path": { type: "string", pattern: "^/payments/charges/[0-9]+/receipt$" } }, required: ["@path"], additionalProperties: false },
        },
        required: ["receipt"],
        additionalProperties: false,
      },
    },
    required: ["@call", "args"],
  },
} as const;

/** The published catalog document: catalog.ts's components plus the functions above, unless it already declares them. */
export function exportedCatalog(): Record<string, unknown> {
  const doc = catalogDocument() as Record<string, unknown>;
  const own = (doc.functions ?? {}) as Record<string, unknown>;
  return { ...doc, functions: { ...FUNCTIONS, ...own } };
}

let loaded: CatalogApi | undefined;
/** The exported catalog as the official A2UI 1.0 core loads it. Throws if the core refuses the document. */
export function loadedCatalog(): CatalogApi {
  if (!loaded) {
    const doc = exportedCatalog();
    const cat = Catalog.fromJson(doc, "1.0");
    if (cat.id !== CATALOG_ID) throw new Error(`catalog id ${cat.id} is not ${CATALOG_ID}`);
    loaded = cat;
  }
  return loaded;
}
