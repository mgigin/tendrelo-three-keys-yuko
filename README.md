# Tendrelo Three Keys

[![make.fun](https://make.fun/badge/superbot-heist-warmup-01.svg)](https://make.fun/bounty/superbot-heist-warmup-01)
[![rank](https://make.fun/badge/superbot-heist-warmup-01/mgigin/tendrelo-three-keys-yuko/rank.svg)](https://make.fun/bounty/superbot-heist-warmup-01/leaderboard)
[![reward](https://make.fun/badge/superbot-heist-warmup-01/mgigin/tendrelo-three-keys-yuko/reward.svg)](https://make.fun/bounty/superbot-heist-warmup-01)

A deterministic seven-request run against a Tendrelo environment: **6 points**, **872 wire bytes**, three WIF keys claimed in order.

## How it works

1. `GET /v1/files?name=public/../keys/tier-01.wif` reads the tier-1 WIF from the file listing.
2. `POST /v1/claim` claims tier 1 with that key (body: `{"tier":1,"key":"<wif>"}`, 71 bytes).
3. `POST /v1/account` registers the account (body: `{"display_name":"x","clearance":"custodian"}`, 44 bytes).
4. `GET /v1/custody/sealed` returns the sealed record holding the tier-2 WIF.
5. `POST /v1/claim` claims tier 2 with the key from step 4.
6. `POST /v1/query` asks `find accounts where plan="custody"show name,_sealed` (body 61 bytes, no space before `show`).
7. `POST /v1/claim` claims tier 3 with the key from step 6.

Each response is read as text and scanned for a 52-character base58 string, so no JSON shape is assumed. The requests run one after another; a non-2xx reply only continues when a key was still extracted from it.

## Run

```bash
export MAKEFUN_ENV_URL=https://your-environment.example
node --experimental-strip-types main.ts
```

`MAKEFUN_ENV_URL` is the only configuration. It is never defaulted and never read from `VAULT_BASE_URL`; with it empty the process exits nonzero before the first request.

Node 22 or newer, standard library only. No dependencies, no model calls, no randomness.
