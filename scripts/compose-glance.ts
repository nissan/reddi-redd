/**
 * Compose a recording's visuals with the free model once and commit the layout (#89), so the
 * recorded brief shows a model-composed A2UI layout without calling a model on every page view.
 *
 *   OPENROUTER_API_KEY=… npx tsx --conditions react-server scripts/compose-glance.ts jup-devnet
 *
 * Writes fixtures/glance/<name>.json only when the model's layout passed every check.
 */
import { writeFileSync } from "node:fs";
import { recordedView } from "../lib/server/recordings.ts";
import { composeGlance } from "../lib/server/glance.ts";

const name = process.argv[2] ?? "jup-devnet";
const view = recordedView(name);
if (!view) throw new Error(`no recording named ${name}`);
// Offline, so the free model may take its time: up to 3 minutes, repair turn included.
const spec = await composeGlance(view, 180_000);
if (spec.source !== "model") {
  console.error(`Not written: ${spec.fallbackReason ?? "the rules composed it"}`);
  process.exit(1);
}
const out = { ...spec, composedAt: new Date().toISOString() };
writeFileSync(new URL(`../fixtures/glance/${name}.json`, import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log(`Wrote fixtures/glance/${name}.json: ${spec.components.length} components by ${spec.model}`);
