import "server-only";
import { agentBrief as serve, findToken as find, runView as view, type AgentDeps, type AgentMode, type AgentRun } from "../../src/agent.ts";
import { admit, candidates, quote, RunRefused } from "./runs.ts";
import { liveConfig } from "./config.ts";
import { store } from "./store.ts";

/** The hosted app's pieces behind the agent API (src/agent.ts). */
const deps: AgentDeps = {
  config: () => liveConfig(),
  candidates,
  quote,
  admit,
  get: (id) => store().get(id) as Promise<AgentRun | undefined>,
  async failure(id) {
    const finished = (await store().events(id, 0)).findLast((e) => e.type === "run.finished");
    return finished && finished.type === "run.finished" ? finished.error : undefined;
  },
  refusal: (e) => (e instanceof RunRefused ? { message: e.message, status: e.status, runningId: e.runningId } : undefined),
};

export const agentBrief = (input: unknown, origin: string) => serve(deps, input, origin);
export const findToken = (mode: AgentMode, query: string) => find(deps, mode, query);
export const runView = (run: AgentRun, origin: string) => view(deps, run, origin);
