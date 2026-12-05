// Vercel loads @redditech/provider-kit unbundled, and its Solana stack reaches
// rpc-websockets through require(). rpc-websockets 9.3.9 asks for uuid 14,
// which is ESM-only, so the kit failed to load on Vercel (ERR_REQUIRE_ESM).
// package.json overrides that nested uuid to 11.1.0, which still ships CommonJS.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

test("rpc-websockets loads through require() (the path Vercel uses)", () => {
  assert.doesNotThrow(() => require("rpc-websockets"));
});

test("the nested uuid is a CommonJS-capable version", () => {
  const fromRpc = createRequire(require.resolve("rpc-websockets"));
  const pkg = fromRpc("uuid/package.json") as { version: string };
  assert.equal(pkg.version.split(".")[0], "11");
});
