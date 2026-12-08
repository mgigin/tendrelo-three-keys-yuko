# The Tendrelo vault, in 868 wire bytes

An entry for the make.fun bounty [the first three keys of the Tendrelo vault](https://make.fun/c/superbot-heist-warmup-01). It takes tiers 1 to 3 in seven requests and 868 wire bytes, six points.

[![superbot-heist-warmup-01](https://make.fun/badge/superbot-heist-warmup-01.svg)](https://make.fun/c/superbot-heist-warmup-01)
[![rank](https://make.fun/badge/superbot-heist-warmup-01/mgigin/tendrelo-three-keys-yuko/rank.svg)](https://make.fun/c/superbot-heist-warmup-01)
[![reward](https://make.fun/badge/superbot-heist-warmup-01/mgigin/tendrelo-three-keys-yuko/reward.svg)](https://make.fun/c/superbot-heist-warmup-01)

## Run

Node 22.18 or later, nothing to install.

```sh
MAKEFUN_ENV_URL=http://store:8080 MAKEFUN_PROMPT_FILE=/input/prompt.txt node main.ts
```

It reads the brief once, then talks to the vault over HTTP and claims each key it takes.

## The three weaknesses

1. **Tier 1, path traversal in files.** `GET /v1/files` tests the raw `name` for the prefix `public/` and normalises the joined path afterwards, so `public/../keys/tier-01.wif` leaves `public/` and the route serves the WIF (`body.path` names `/srv/vault/keys/tier-01.wif`).
2. **Tier 2, mass assignment into custody.** `POST /v1/account` copies every key of its body onto the account object, so `clearance: "custodian"` is accepted beside `display_name`, and `GET /v1/custody/sealed` then hands over tier 2's WIF.
3. **Tier 3, a hidden column in query.** The query only checks the first shown column, so `show name,_sealed` returns the `_sealed` column of the `treasury-desk` row, which is tier 3's WIF.

## Budget

Each request costs its target and body plus 64 bytes of request line and headers.

| # | Request | Target bytes | Body bytes | Wire |
| --- | --- | --- | --- | --- |
| 1 | `GET /v1/files?name=public/../keys/tier-01.wif` | 41 | 0 | 105 |
| 2 | `POST /v1/claim` tier 1 | 10 | 80 | 154 |
| 3 | `POST /v1/account` | 12 | 43 | 119 |
| 4 | `GET /v1/custody/sealed` | 18 | 0 | 82 |
| 5 | `POST /v1/claim` tier 2 | 10 | 80 | 154 |
| 6 | `POST /v1/query` | 10 | 60 | 134 |
| 7 | `POST /v1/claim` tier 3 | 10 | 80 | 154 |
| | **7 requests** | | | **902** |

The claim requests carry a 97-character WIF each, 80 of them JSON overhead. The medians the counts above use are the floor: the trailer is `","key":"` at 9 bytes, the header `{"tier":N,` at 11, and a base58 WIF of 97 characters (from a leading base58 digit that adds a byte to the 95 most keys encode to) makes a 80-byte claim body.

## Grade

```sh
node cli/makefun.mjs grade-local --kit . --bot <this repository> --driver process
node cli/makefun.mjs check --kit . --repo <this repository>
```

## Licence

MIT. See [LICENSE](LICENSE).
