import "server-only";
import { parseModelReply, repairPrompt } from "../../src/a2ui/concierge.ts";
import { checkGlance, glancePrompt, ruleGlance, type GlanceSpec } from "../../src/a2ui/glance.ts";
import type { BriefView } from "../../src/view.ts";
import { allowModelCall, callModel, conciergeConfig, type Turn } from "./concierge.ts";

/**
 * The brief waits for this step, so the whole step, repair turn included, stays inside a budget:
 * 60 s at the end of a run (free models need 30-60 s for a full layout), longer for the offline
 * script that composes a recording's layout once.
 */
const BUDGET_MS = 60_000;
const MIN_REPAIR_MS = 8_000;

/**
 * Compose the brief's visuals once, when a run finishes: a free model if one is configured and
 * its layout passes every check (one repair turn allowed), otherwise the fixed rules. The result
 * is stored with the run, so reopening it never calls the model again.
 */
export async function composeGlance(view: BriefView, budgetMs = BUDGET_MS): Promise<GlanceSpec> {
  const rules = (fallbackReason: string): GlanceSpec => ({ source: "rules", fallbackReason, components: ruleGlance(view) });
  const { model, key, modelReady } = conciergeConfig();
  if (!modelReady) return rules(key ? "the configured model is not a free model" : "no model is configured on this deployment");
  if (!allowModelCall()) return rules("the model is busy");
  const turns: Turn[] = [
    { role: "system", content: glancePrompt(view) },
    { role: "user", content: "Lay out the visuals for this brief." },
  ];
  const started = Date.now();
  try {
    const reply = await callModel(turns, model, key, budgetMs, 4000);
    let checked = checkGlance(parseModelReply(reply), view);
    const left = budgetMs - (Date.now() - started);
    if (!checked.ok && left >= MIN_REPAIR_MS) {
      const second = await callModel([...turns, { role: "assistant", content: reply }, { role: "user", content: repairPrompt(checked.reasons) }], model, key, left, 4000);
      checked = checkGlance(parseModelReply(second), view);
    }
    if (!checked.ok) return rules(`the model's layout failed the checks: ${checked.reasons.slice(0, 3).join("; ")}`);
    return { source: "model", model, components: checked.components };
  } catch (e) {
    return rules(`the model call failed (${e instanceof Error ? e.message : String(e)})`);
  }
}
