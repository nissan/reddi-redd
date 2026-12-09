/**
 * The due-diligence component catalog an agent may answer with (#82), now from the shared
 * package @redditech/reddi-ui (nissan/reddi-ui, #74). The names the concierge used stay
 * exported here so its code and tests did not change.
 *
 * The agent never writes a figure into a component. It names components and points them at
 * the brief's own data with {"@path": ...}; the server builds the data model from the stored
 * brief, so every value a component shows is one the brief already proved. Prose goes in Text,
 * and the server holds Text to the claim checker's rule (see check.ts), which is why validate()
 * here allows numbers in text by default.
 */
import {
  A2UI_VERSION,
  CATALOG_ID,
  COMPONENT_NAMES,
  COMPONENT_PROPS,
  DESCRIPTIONS,
  METADATA_EXTENSION,
  catalogDocument,
  dataModelOfBrief,
  resolve,
  slice,
  toMessages,
  validate as validateCatalog,
  type A2uiMessage,
  type Bound,
  type Component,
  type ComponentName,
  type DataModel,
  type ValidateOptions,
  type Validation,
} from "@redditech/reddi-ui";
import type { BriefView } from "../view.ts";

export { A2UI_VERSION, CATALOG_ID, METADATA_EXTENSION, catalogDocument, resolve, slice, toMessages };
export type { A2uiMessage, Bound, Component, ComponentName, DataModel };

/**
 * The components a brief's data can fill. GapWatch's wrapper board, the timeline and the
 * whole-brief component are in the published catalog but not offered to the concierge, since
 * a brief's data model has nothing for them to bind to.
 */
export const BRIEF_COMPONENTS = COMPONENT_NAMES.filter(
  (n) => !["DueDiligenceBrief", "WrapperComparisonTable", "GapGauge", "TokenMark", "Timeline"].includes(n),
);

/** What the agent is told about each component it may use, from the shared catalog. */
export const COMPONENTS: Partial<Record<ComponentName, { description: string; signature: string }>> = Object.fromEntries(
  BRIEF_COMPONENTS.map((n) => [n, { description: DESCRIPTIONS[n], signature: COMPONENT_PROPS[n] }]),
);

/** The brief's data, as the components read it. Built only from the stored brief. */
export function dataModelOf(view: BriefView): DataModel {
  return dataModelOfBrief(view);
}

/** Catalog validation. Numbers in Text are allowed here because check.ts claim-checks them. */
export function validate(input: unknown, model: DataModel, opts: ValidateOptions = {}): Validation {
  return validateCatalog(input, model, { textNumbers: "allow", ...opts });
}
