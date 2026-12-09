import type { Metadata } from "next";
import { A2uiPreview } from "../../components/A2uiPreview.tsx";
import { briefMessages } from "../../src/a2ui/brief-view.ts";
import { BASIC_CATALOG_ID, CATALOG_ID } from "../../src/a2ui/export.ts";
import { signedReceipt } from "../../src/receipts.ts";
import type { Recording } from "../../src/verify/recording.ts";
import { buildView } from "../../src/view.ts";
import jupDevnet from "../../fixtures/runs/2026-12-06-jup-devnet.json";

export const metadata: Metadata = { title: "Reddi-REDD as A2UI · for other agents" };

/**
 * How another agent's host shows a Reddi-REDD brief (#77): the A2UI 1.0 messages the MCP tool
 * returns for the recorded JUP run, drawn by the official A2UI React renderer (@a2ui/react) with
 * only the A2UI basic catalog. Nothing here is Reddi-REDD's own UI.
 */
export default function Page() {
  const rec = jupDevnet as unknown as Recording;
  const payees = new Map(rec.providers.map((p) => [p.role, p.payee]));
  const receipts = Object.fromEntries(rec.calls.map((c, i) => [i, signedReceipt(c.receipt, payees.get(c.role) ?? "")]));
  const view = buildView(rec.brief, receipts);
  const basic = briefMessages(view, BASIC_CATALOG_ID, "recorded_jup");
  const own = briefMessages(view, CATALOG_ID, "recorded_jup_own");
  if (!basic.ok) throw new Error(basic.reasons.join("; "));
  return (
    <main className="run a2ui-page">
      <header className="run-head">
        <a href="/" className="back">← Reddi-REDD</a>
        <h1>A brief, as another agent shows it</h1>
      </header>
      <p>
        Agents can call Reddi-REDD over MCP at <code>/api/mcp</code>. A client that advertises A2UI 1.0 gets the brief back as{" "}
        <code>application/a2ui+json</code> beside the usual JSON. Below is the recorded Jupiter brief from 6 Dec, drawn by the official A2UI React
        renderer with only the A2UI basic catalog: Reddi-REDD sends components and evidence-bound data, the host draws it with its own parts.
        Every figure is a <code>{'{"@path"}'}</code> binding into data built from the stored brief, and the server runs each view through the official
        A2UI core before sending it.
      </p>
      <A2uiPreview messages={basic.messages} />
      <h2>Catalog and messages</h2>
      <p>
        Hosts that trust Reddi-REDD's own catalog (<a href="/a2ui/catalog/v1.json">/a2ui/catalog/v1.json</a>, A2UI 1.0) get verdict cards,
        figure tiles and payment steps instead. Its <code>openExplorerLink</code> needs a click and <code>verifyReceipt</code> runs only in the host,
        so an agent can neither open a link nor report a receipt as checked.
      </p>
      <details>
        <summary>A2UI messages, basic catalog ({basic.messages.length})</summary>
        <pre className="a2ui-json">{JSON.stringify(basic.messages, null, 2)}</pre>
      </details>
      {own.ok ? (
        <details>
          <summary>A2UI messages, Reddi-REDD catalog ({own.messages.length})</summary>
          <pre className="a2ui-json">{JSON.stringify(own.messages, null, 2)}</pre>
        </details>
      ) : null}
    </main>
  );
}
