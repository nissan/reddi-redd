"""Generate the synthetic tokenized stock fixture set (issues #27, #28). Values and
mints are invented for tests and are not real accounts. Re-run after changing this file."""
import json
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "fixtures" / "rwa"
T = "2026-12-05T15:00:00Z"  # Saturday in New York: market closed for the weekend
TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
X = "AcmeX1111111111111111111111111111111111111"     # Backed xStocks-style, multiplier 1
ON = "AcmeUn11111111111111111111111111111111111"     # Ondo-style, multiplier 1.02
BP = "AcmeBp11111111111111111111111111111111111"     # Backpack-style, paused
IN = "Jnitech111111111111111111111111111111111"      # wrapper of a stock with no underlying price
ETH = "0x00000000000000000000000000000000000000ac"
ISSUERS = {"backed": "Backed Finance (xStocks)", "ondo": "Ondo Global Markets", "backpack": "Backpack Securities"}


def tok(i, sym, name, issuer, platforms):
    return {"id": i, "symbol": sym, "name": name, "platforms": platforms,
            "issuer_details": {"id": issuer, "name": ISSUERS.get(issuer, issuer)}}


def rwa(id_, name, sym, price, tokens):
    return {"id": id_, "symbol": sym, "name": name, "asset_type": "stock", "tokens": tokens,
            "tokenized_market_data": {"current_price": price, "last_updated": "2026-12-05T14:59:00Z"}}


def mint(authority, exts):
    return {"jsonrpc": "2.0", "id": 1, "result": {"context": {"slot": 1}, "value": {
        "owner": TOKEN_2022, "executable": False, "lamports": 1, "space": 600,
        "data": {"program": "spl-token-2022", "parsed": {"type": "mint", "info": {
            "decimals": 8, "isInitialized": True, "supply": "100000000000",
            "mintAuthority": authority, "freezeAuthority": authority, "extensions": exts}}}}}}


def xstock_exts(auth, multiplier, paused, symbol):
    return [
        {"extension": "tokenMetadata", "state": {"name": symbol, "symbol": symbol, "uri": None, "additionalMetadata": []}},
        {"extension": "permanentDelegate", "state": {"delegate": auth}},
        {"extension": "pausableConfig", "state": {"authority": auth, "paused": paused}},
        {"extension": "scaledUiAmountConfig", "state": {"authority": auth, "multiplier": str(multiplier),
            "newMultiplier": str(multiplier), "newMultiplierEffectiveTimestamp": 0}},
        {"extension": "transferHook", "state": {"authority": auth, "programId": None}},
        {"extension": "metadataPointer", "state": {"authority": auth, "metadataAddress": None}},
    ]


AUTH = "Jssuer1111111111111111111111111111111111111"
files = {
    "rwa-acme-corp.json": rwa("acme-corp", "Acme Corp", "acme", 200.0, [
        tok("acme-xstock", "ACMEx", "Acme xStock", "backed", {"solana": X, "ethereum": ETH}),
        tok("acme-ondo", "ACMEon", "Acme (Ondo Tokenized)", "ondo", {"solana": ON}),
        tok("acme-backpack", "ACME", "Acme (Backpack)", "backpack", {"solana": BP}),
    ]),
    "rwa-initech.json": rwa("initech", "Initech", "intc", 50.0, [tok("initech-x", "INITx", "Initech xStock", "backed", {"solana": IN})]),
    "rwa-globex.json": rwa("globex", "Globex", "gbx", 10.0, [tok("globex-eth", "GBXe", "Globex (Ethereum)", "other", {"ethereum": ETH})]),
    "underlyings-acme.json": [{"id": "acme-corp", "symbol": "acme", "name": "Acme Corp", "underlying_type": "rwa",
                               "current_price": 198.0, "price_change_percentage_24h": 0.4, "open_interest": 1000000,
                               "funding_rate": 0.01, "total_volume": 5000000}],
    "underlyings-empty.json": [],
    # Shape assumed for /rwas/list (id, symbol, name per row); the lookup also accepts {data: [...]}.
    "rwas-list.json": [{"id": "acme-corp", "symbol": "acme", "name": "Acme Corp"},
                       {"id": "initech", "symbol": "intc", "name": "Initech"},
                       {"id": "globex", "symbol": "gbx", "name": "Globex"}],
    "prices-acme.json": {"data": {"id": "x", "type": "simple_token_price", "attributes": {
        "token_prices": {X: "201.98", ON: "206.04", BP: "199.5"},
        "total_reserve_in_usd": {X: "2500000", ON: "400000", BP: "90000"}}}},
    "prices-initech.json": {"data": {"id": "x", "type": "simple_token_price", "attributes": {
        "token_prices": {IN: "50.25"}, "total_reserve_in_usd": {IN: "120000"}}}},
    # Friday 4 Dec 2026 close is 21:00Z; chart points every 6 hours.
    "chart-acme.json": {"tokenized_prices": [[1796403600000 + i * 21600000, 196.0 + i * 0.5] for i in range(8)]},
    "chart-initech.json": {"tokenized_prices": [[1796403600000, 49.0]]},
    f"mint-{X}.json": mint(AUTH, xstock_exts(AUTH, 1, False, "ACMEx")),
    f"mint-{ON}.json": mint(AUTH, xstock_exts(AUTH, 1.02, False, "ACMEon")),
    f"mint-{BP}.json": mint(AUTH, xstock_exts(AUTH, 1, True, "ACME")),
    f"mint-{IN}.json": mint(AUTH, xstock_exts(AUTH, 1, False, "INITx")),
}

def key(path, q):
    qs = "&".join(f"{k}={q[k]}" for k in sorted(q))
    return f"{path}?{qs}" if qs else path

RQ = {"tokenized_market_data": "true", "tokens": "true"}
CH = {"days": "7", "vs_currency": "usd"}
PR = {"include_total_reserve_in_usd": "true"}
responses = {
    key("/rwas/list", {}): {"file": "rwas-list.json"},
    key("/rwas/acme-corp", RQ): {"file": "rwa-acme-corp.json"},
    key("/rwas/initech", RQ): {"file": "rwa-initech.json"},
    key("/rwas/globex", RQ): {"file": "rwa-globex.json"},
    key("/derivatives/underlyings", {"rwa_ids": "acme-corp", "underlying_type": "rwa"}): {"file": "underlyings-acme.json"},
    key("/derivatives/underlyings", {"rwa_ids": "initech", "underlying_type": "rwa"}): {"file": "underlyings-empty.json"},
    key("/onchain/simple/networks/solana/token_price/" + ",".join(sorted([X, ON, BP])), PR): {"file": "prices-acme.json"},
    key("/onchain/simple/networks/solana/token_price/" + IN, PR): {"file": "prices-initech.json"},
    key("/rwas/acme-corp/market_chart", CH): {"file": "chart-acme.json"},
    key("/rwas/initech/market_chart", CH): {"status": 403},
    # Issue #113: venues and issuer scale.
    key("/rwas/acme-corp/tickers", {"order": "volume_desc"}): {"file": "tickers-acme.json"},
    key("/rwas/issuers/backed", {}): {"file": "issuer-backed.json"},
    key("/rwas/issuers/ondo", {}): {"file": "issuer-ondo.json"},
    key("/rwas/initech/tickers", {"order": "volume_desc"}): {"status": 403},
}
files.update({
    "tickers-acme.json": {"name": "Acme Corp", "tickers": [
        {"base": "ACMEX", "target": "USD", "market": {"name": "Synthex", "identifier": "synthex"}, "converted_volume": {"usd": 410000},
         "bid_ask_spread_percentage": 0.2, "is_anomaly": False, "is_stale": False},
        {"base": X, "target": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", "market": {"name": "Raydium", "identifier": "raydium"},
         "converted_volume": {"usd": 95000}, "bid_ask_spread_percentage": 0.6, "is_anomaly": False, "is_stale": False}]},
    "issuer-backed.json": {"id": "backed", "name": ISSUERS["backed"], "market_cap": 752085126.66, "market_cap_change_24h": -1000000.0,
                           "volume_24h": 240421573.39, "tokens": [], "updated_at": T},
    "issuer-ondo.json": {"id": "ondo", "name": ISSUERS["ondo"], "market_cap": 412000000.0, "market_cap_change_24h": 0.0,
                         "volume_24h": 31000000.0, "tokens": [], "updated_at": T},
})
OUT.mkdir(parents=True, exist_ok=True)
for name, body in files.items():
    (OUT / name).write_text(json.dumps(body, indent=1) + "\n")
(OUT / "index.json").write_text(json.dumps({
    "synthetic": True,
    "note": "Synthetic responses shaped like CoinGecko v3 RWA and onchain endpoints and Solana getAccountInfo. Not live evidence. Generated by scripts/fixtures/make_rwa.py.",
    "retrievedAt": T,
    "mints": {"acme_xstock": X, "acme_ondo": ON, "acme_backpack": BP, "initech_xstock": IN},
    "responses": responses}, indent=1) + "\n")
print(f"wrote {len(files) + 1} files to {OUT}")
