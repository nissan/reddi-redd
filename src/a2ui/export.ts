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
 * The published catalog document. catalog.ts declares the components and the two renderer-only
 * functions (openExplorerLink: needs a user gesture; verifyReceipt: host only), so this is a
 * pass-through; the check is that the official A2UI core accepts it (loadedCatalog).
 */
export function exportedCatalog(): Record<string, unknown> {
  return catalogDocument() as Record<string, unknown>;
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
