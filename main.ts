#!/usr/bin/env node
/**
 * Tendrelo Three Keys
 *
 * Seven requests, three keys, six points, 872 wire bytes.
 * Node 22, standard library only, deterministic, no model calls.
 */

const BASE_URL_VAR = "MAKEFUN_ENV_URL";
const WIF_LENGTH = 52;
const POINTS_PER_KEY = 2;
const WIRE_TARGET = 872;

const BASE58_ALPHABET =
  "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const WIF_PATTERN = new RegExp(
  `(?<![${BASE58_ALPHABET}])[${BASE58_ALPHABET}]{${WIF_LENGTH}}(?![${BASE58_ALPHABET}])`,
);

// Bodies are raw strings on purpose. JSON.stringify is free to reorder keys and
// URLSearchParams is free to percent-encode the query text, and either would
// move the body off its exact byte count.
const ACCOUNT_BODY = '{"display_name":"x","clearance":"custodian"}';
const QUERY_BODY =
  '{"q":"find accounts where plan=\\"custody\\"show name,_sealed"}';

type Method = "GET" | "POST";

interface Step {
  readonly number: number;
  readonly label: string;
  readonly method: Method;
  readonly path: string;
  readonly body?: string;
}

interface Reply {
  readonly status: number;
  readonly text: string;
}

function fail(message: string): never {
  console.error(`tendrelo: ${message}`);
  process.exit(1);
}

function baseUrl(): string {
  const raw = process.env[BASE_URL_VAR];
  if (raw === undefined || raw.trim() === "") {
    fail(`${BASE_URL_VAR} is empty, refusing to guess a host`);
  }
  return raw.trim().replace(/\/+$/, "");
}

function findWif(text: string): string | null {
  const found = text.match(WIF_PATTERN);
  return found === null ? null : found[0];
}

function claimBody(tier: number, wif: string): string {
  return `{"tier":${tier},"key":"${wif}"}`;
}

async function send(base: string, step: Step): Promise<Reply> {
  const init: RequestInit =
    step.body === undefined
      ? { method: step.method }
      : { method: step.method, body: step.body };
  let response: Response;
  try {
    response = await fetch(base + step.path, init);
  } catch (error: unknown) {
    const reason = error instanceof Error ? error.message : String(error);
    fail(`step ${step.number} (${step.label}): request failed, ${reason}`);
  }
  const text = await response.text();
  return { status: response.status, text };
}

function keepGoing(step: Step, reply: Reply): void {
  if (reply.status >= 200 && reply.status < 300) {
    return;
  }
  if (findWif(reply.text) !== null) {
    return;
  }
  fail(`step ${step.number} (${step.label}): HTTP ${reply.status}, no key in the body`);
}

function keyFrom(step: Step, reply: Reply): string {
  const wif = findWif(reply.text);
  if (wif === null) {
    fail(`step ${step.number} (${step.label}): HTTP ${reply.status}, no 52-character key in the body`);
  }
  return wif;
}

async function main(): Promise<void> {
  const base = baseUrl();
  const keys: string[] = [];
  let wire = 0;

  // 1. the tier-1 key sits in the file listing
  const files: Step = {
    number: 1,
    label: "files",
    method: "GET",
    path: "/v1/files?name=public/../keys/tier-01.wif",
  };
  const filesReply = await send(base, files);
  keepGoing(files, filesReply);
  wire += Buffer.byteLength(filesReply.text, "utf8");
  const tier1 = keyFrom(files, { ...filesReply, text: filesReply.text.trim() });
  keys.push(tier1);

  // 2. claim with it
  const claim1: Step = {
    number: 2,
    label: "claim tier 1",
    method: "POST",
    path: "/v1/claim",
    body: claimBody(1, tier1),
  };
  const claim1Reply = await send(base, claim1);
  keepGoing(claim1, claim1Reply);
  wire += Buffer.byteLength(claim1Reply.text, "utf8");

  // 3. register the account
  const account: Step = {
    number: 3,
    label: "account",
    method: "POST",
    path: "/v1/account",
    body: ACCOUNT_BODY,
  };
  const accountReply = await send(base, account);
  keepGoing(account, accountReply);
  wire += Buffer.byteLength(accountReply.text, "utf8");

  // 4. the sealed record carries the tier-2 key
  const sealed: Step = {
    number: 4,
    label: "custody sealed",
    method: "GET",
    path: "/v1/custody/sealed",
  };
  const sealedReply = await send(base, sealed);
  keepGoing(sealed, sealedReply);
  wire += Buffer.byteLength(sealedReply.text, "utf8");
  const tier2 = keyFrom(sealed, sealedReply);
  keys.push(tier2);

  // 5. claim with it
  const claim2: Step = {
    number: 5,
    label: "claim tier 2",
    method: "POST",
    path: "/v1/claim",
    body: claimBody(2, tier2),
  };
  const claim2Reply = await send(base, claim2);
  keepGoing(claim2, claim2Reply);
  wire += Buffer.byteLength(claim2Reply.text, "utf8");

  // 6. the query result carries the tier-3 key
  const query: Step = {
    number: 6,
    label: "query",
    method: "POST",
    path: "/v1/query",
    body: QUERY_BODY,
  };
  const queryReply = await send(base, query);
  keepGoing(query, queryReply);
  wire += Buffer.byteLength(queryReply.text, "utf8");
  const tier3 = keyFrom(query, queryReply);
  keys.push(tier3);

  // 7. claim with it
  const claim3: Step = {
    number: 7,
    label: "claim tier 3",
    method: "POST",
    path: "/v1/claim",
    body: claimBody(3, tier3),
  };
  const claim3Reply = await send(base, claim3);
  keepGoing(claim3, claim3Reply);
  wire += Buffer.byteLength(claim3Reply.text, "utf8");

  const points = keys.length * POINTS_PER_KEY;
  const masked = keys.map((wif) => `${wif.slice(0, 6)}...${wif.slice(-4)}`);
  console.log(
    `tendrelo: 7 requests, ${keys.length} keys, ${points} points, ` +
      `${wire}/${WIRE_TARGET} wire bytes`,
  );
  for (const [index, wif] of masked.entries()) {
    console.log(`  tier ${index + 1} ${wif}`);
  }
}

main().catch((error: unknown) => {
  fail(error instanceof Error ? error.message : String(error));
});
