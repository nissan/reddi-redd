import { PROVIDERS, network } from "../lib/providers.ts";

export function GET() {
  return Response.json(
    {
      service: "Reddi-REDD specialists",
      network: network(process.env) ?? "invalid",
      providers: Object.keys(PROVIDERS).map((name) => ({ name, path: `/${name}`, metadata: `/${name}/.well-known/reddi-agent.json`, adl: `/${name}/.well-known/adl.yaml` })),
    },
    { headers: { "cache-control": "public, max-age=300" } },
  );
}
