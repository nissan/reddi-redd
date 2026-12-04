# Reddi-REDD providers

The four specialists (Market, Liquidity, Safety, Composer) as paid [Reddi Agent Protocol](https://github.com/nissan/reddi-agent-protocol) providers, served from one Vercel project per network, with their state in Supabase Postgres. Built on `@redditech/provider-kit` 0.5.0 (serverless mode), following RAP's own `apps/providers`.

Each role is at `/<role>`: `/market`, `/liquidity`, `/safety`, `/composer`. Its metadata is at `/<role>/.well-known/reddi-agent.json` and its ADL at `/<role>/.well-known/adl.yaml`.

## Pricing (owner decision, 4 Dec 2026)

- Devnet: 0.05 USDC per 1M input tokens and 0.10 USDC per 1M output tokens. No per-call minimum. Free models.
- Mainnet: the model's published OpenRouter rate × 1.30, declared as the ceiling. The mainnet configs keep `REPLACE_…` prices until the rates are read live, and the app refuses to start a provider on a placeholder.

The prompts are in `config/*.json` and public on purpose: a judge can read exactly what each paid specialist is told. Specialists see only their evidence pack. The orchestrator checks every number they return.

## Set up (once per network)

1. **Supabase.** Project `reddi-redd` (Singapore, ap-southeast-1; functions are pinned to Vercel `sin1` to match). Apply `supabase/migrations/*.sql` (from RAP; they create the `provider_kit` schema and the `provider_kit_app` role without login). Then give the role a login by hand, so no password is in a file: `alter role provider_kit_app with login password '<generated>';`. Use the pooled connection string for that role as `PROVIDER_KIT_DATABASE_URL`. If the RAP Supabase project already has the `provider_kit` schema, skip the migrations: rows are keyed by wallet, so REDD providers can share it.
2. **Wallets.** One wallet per role per network (8 in total). Devnet: about 0.5 SOL each from https://faucet.solana.com plus a USDC token account. Mainnet: about 0.05 SOL each (0.01 SOL registration fee, record rent and settle fees) and a USDC token account.
3. **Vercel.** Create a project with root directory `providers`. Set the variables in `.env.example`, every secret marked Sensitive. `<ROLE>_KEYPAIR` is the keypair JSON array. Set `CRON_SECRET` so the per-minute sweep settles Budget slices.
4. **Register.** With the deployment live, run `rap-provider register` once per role and network so the registry and the RAP app list it, then ask the RAP operator to add the four payees to `BUDGET_USDC_PROVIDERS` for that network.

## Check

```bash
npm ci
npm run typecheck
npm test        # every devnet config parses, prices at the floor and passes ADL Level 3; mainnet refuses placeholder prices
npm run build
```
