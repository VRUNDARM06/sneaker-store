// Indian PIN code lookup helpers.
//
// Pure functions plus a small lookup service (caching, retries, timeouts and
// protection against duplicate requests). It is used by the API route
// (app/api/pincode/[pin]/route.ts) and by the checkout page.

export type PincodeOffice = {
  /** Post office / locality name, with suffixes like "S.O" removed */
  name: string;
  /** The name exactly as India Post returns it */
  rawName: string;
  branchType: string;
  deliveryStatus: string;
  /** District, with a trailing "(MH)" style code removed */
  district: string;
  state: string;
};

export type PincodeLookup = {
  pincode: string;
  state: string;
  district: string;
  offices: PincodeOffice[];
  /** Index of the post office to select by default */
  defaultOffice: number;
};

export type LookupResult =
  | { kind: "ok"; data: PincodeLookup }
  | { kind: "invalid" }
  | { kind: "not_found" }
  | { kind: "unavailable"; reason: string; retryAfterMs?: number };

/**
 * What the "City" field is filled with:
 *  - "office":   the post office / locality (410206 -> Panvel, 410210 -> Kharghar)
 *  - "district": the district (410206 -> Raigarh)
 * Change this one value to switch the behaviour everywhere.
 */
export const CITY_SOURCE: "office" | "district" = "office";

const API_BASE_URL = "https://api.postalpincode.in/pincode";

/** Indian PIN codes have 6 digits and never start with 0 */
export function isValidPincodeFormat(pin: string): boolean {
  return /^[1-9][0-9]{5}$/.test(pin);
}

/** "Panvel S.O" -> "Panvel", "Tamdi B.O" -> "Tamdi". "Delhi G.P.O." is kept. */
export function cleanOfficeName(name: string): string {
  return name
    .replace(/\s+/g, " ")
    .replace(/\s+(?:S\.?O\.?|B\.?O\.?|H\.?O\.?)$/i, "")
    .trim();
}

/** "Raigarh(MH)" -> "Raigarh" */
export function cleanDistrict(district: string): string {
  return district
    .replace(/\s*\([^)]*\)\s*$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function cityFor(
  office: PincodeOffice,
  source: "office" | "district" = CITY_SOURCE,
): string {
  return source === "district"
    ? office.district || office.name
    : office.name || office.district;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function mostCommon(values: string[]): string {
  const counts = new Map<string, number>();
  for (const value of values) {
    if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  let best = "";
  let bestCount = 0;
  for (const [value, count] of counts) {
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }
  return best;
}

/** Prefer offices that deliver, and head / sub offices over branch offices */
function officeScore(office: PincodeOffice): number {
  let score = 0;
  if (/^delivery$/i.test(office.deliveryStatus)) score += 4;
  if (/head/i.test(office.branchType)) score += 3;
  else if (/sub/i.test(office.branchType)) score += 2;
  else if (/branch/i.test(office.branchType)) score += 1;
  return score;
}

export function pickDefaultOffice(offices: PincodeOffice[]): number {
  let bestIndex = 0;
  let bestScore = -1;
  offices.forEach((office, index) => {
    const score = officeScore(office);
    if (score > bestScore) {
      bestScore = score;
      bestIndex = index;
    }
  });
  return bestIndex;
}

/** Turns the raw India Post response into a LookupResult (never throws) */
export function normalizeResponse(raw: unknown, pincode: string): LookupResult {
  const first: unknown = Array.isArray(raw) ? raw[0] : null;
  if (!first || typeof first !== "object") {
    return {
      kind: "unavailable",
      reason: "Unexpected response from the service.",
    };
  }

  const body = first as Record<string, unknown>;
  const status = text(body.Status);
  const message = text(body.Message);
  const list = Array.isArray(body.PostOffice) ? body.PostOffice : [];

  if (status === "Success" && list.length > 0) {
    const offices: PincodeOffice[] = [];

    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      const record = item as Record<string, unknown>;
      const rawName = text(record.Name);
      const state = text(record.State);
      if (!rawName || !state) continue;

      offices.push({
        name: cleanOfficeName(rawName),
        rawName,
        branchType: text(record.BranchType),
        deliveryStatus: text(record.DeliveryStatus),
        district: cleanDistrict(text(record.District)),
        state,
      });
    }

    if (offices.length === 0) {
      return {
        kind: "unavailable",
        reason: "The service returned no usable post offices.",
      };
    }

    return {
      kind: "ok",
      data: {
        pincode,
        state: mostCommon(offices.map((o) => o.state)),
        district: mostCommon(offices.map((o) => o.district)),
        offices,
        defaultOffice: pickDefaultOffice(offices),
      },
    };
  }

  if (status === "Error" || status === "404") {
    if (
      list.length === 0 &&
      (!message || /no records|not found|invalid/i.test(message))
    ) {
      return { kind: "not_found" };
    }
  }

  return {
    kind: "unavailable",
    reason: message || "Unexpected response from the service.",
  };
}

export type LookupOptions = {
  fetchFn?: typeof fetch;
  baseUrl?: string;
  /** How long to wait for one answer from the service */
  timeoutMs?: number;
  /** Extra tries after the first one */
  retries?: number;
  /** Wait before the first retry. It doubles each time, plus a little randomness */
  retryDelayMs?: number;
  /** The longest single wait between tries */
  maxRetryDelayMs?: number;
  /** Stop retrying once this much time has passed since the first try */
  deadlineMs?: number;
  /** After this many failed lookups in a row, stop calling the service for a while */
  failureThreshold?: number;
  /** How long to stop calling the service */
  cooldownMs?: number;
  cacheTtlMs?: number;
  notFoundTtlMs?: number;
  maxCacheEntries?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
};

/**
 * Creates a lookup function with:
 *  - a timeout on every request
 *  - retries with exponential backoff (300 ms, 600 ms, ...) and a little
 *    randomness, for network errors, 429 and 5xx answers, within an overall deadline
 *  - a circuit breaker: after several failed lookups in a row the service is
 *    left alone for a while, so a broken service is not hit again and again.
 *    After the pause, one trial request decides whether to carry on.
 *  - an in-memory cache (found and not-found results, never failures)
 *  - duplicate protection: concurrent lookups of one PIN share one request
 */
export function createPincodeLookup(options: LookupOptions = {}) {
  const baseUrl = options.baseUrl ?? API_BASE_URL;
  const timeoutMs = options.timeoutMs ?? 4000;
  const retries = options.retries ?? 2;
  const retryDelayMs = options.retryDelayMs ?? 300;
  const maxRetryDelayMs = options.maxRetryDelayMs ?? 2000;
  const deadlineMs = options.deadlineMs ?? 8000;
  const failureThreshold = options.failureThreshold ?? 3;
  const cooldownMs = options.cooldownMs ?? 30_000;
  const cacheTtlMs = options.cacheTtlMs ?? 24 * 60 * 60 * 1000;
  const notFoundTtlMs = options.notFoundTtlMs ?? 60 * 60 * 1000;
  const maxCacheEntries = options.maxCacheEntries ?? 500;
  const now = options.now ?? (() => Date.now());
  const sleep =
    options.sleep ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const random = options.random ?? Math.random;
  const doFetch: typeof fetch =
    options.fetchFn ?? ((input, init) => fetch(input, init));

  const cache = new Map<string, { expires: number; result: LookupResult }>();
  const inFlight = new Map<string, Promise<LookupResult>>();

  // Circuit breaker state
  let failuresInARow = 0;
  let openUntil = 0; // 0 = closed. Otherwise: no calls before this time
  let trialRunning = false; // true while the single trial request runs

  async function request(pin: string): Promise<LookupResult> {
    const startedAt = now();
    let reason = "The PIN code service did not respond.";

    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const res = await doFetch(`${baseUrl}/${pin}`, {
          signal: AbortSignal.timeout(timeoutMs),
          headers: { Accept: "application/json" },
          cache: "no-store",
        });

        if (res.status === 429 || res.status >= 500) {
          reason = `The service answered with status ${res.status}.`;
        } else if (!res.ok) {
          return {
            kind: "unavailable",
            reason: `The service answered with status ${res.status}.`,
          };
        } else {
          return normalizeResponse(await res.json(), pin);
        }
      } catch (error) {
        reason = error instanceof Error ? error.message : "Network error.";
      }

      if (attempt >= retries) break;

      // Exponential backoff: 300, 600, 1200 ... (never more than the cap) plus up to 50% randomness
      const delay =
        Math.min(maxRetryDelayMs, retryDelayMs * 2 ** attempt) +
        random() * retryDelayMs * 0.5;
      if (now() - startedAt + delay >= deadlineMs) break;
      await sleep(delay);
    }

    return { kind: "unavailable", reason };
  }

  /** Records how a real call to the service went */
  function recordOutcome(result: LookupResult, wasTrial: boolean) {
    if (wasTrial) trialRunning = false;

    if (result.kind === "unavailable") {
      failuresInARow += 1;
      if (wasTrial || failuresInARow >= failureThreshold) {
        openUntil = now() + cooldownMs;
      }
    } else {
      failuresInARow = 0;
      openUntil = 0;
    }
  }

  return async function lookup(pin: string): Promise<LookupResult> {
    if (!isValidPincodeFormat(pin)) return { kind: "invalid" };

    // Answers we already know are always served, even while the circuit is open
    const hit = cache.get(pin);
    if (hit && hit.expires > now()) return hit.result;

    const running = inFlight.get(pin);
    if (running) return running;

    // Circuit breaker
    let isTrial = false;
    const t = now();
    if (openUntil > t) {
      return {
        kind: "unavailable",
        reason:
          "The PIN code service is paused after repeated failures. Try again shortly.",
        retryAfterMs: openUntil - t,
      };
    }
    if (openUntil !== 0) {
      // The pause is over: let exactly one request through to find out if the service is back
      if (trialRunning) {
        return {
          kind: "unavailable",
          reason: "The PIN code service is being checked. Try again shortly.",
          retryAfterMs: 1000,
        };
      }
      trialRunning = true;
      isTrial = true;
    }

    const promise = request(pin)
      .then((result) => {
        recordOutcome(result, isTrial);

        if (result.kind === "ok" || result.kind === "not_found") {
          cache.set(pin, {
            expires:
              now() + (result.kind === "ok" ? cacheTtlMs : notFoundTtlMs),
            result,
          });
          while (cache.size > maxCacheEntries) {
            const oldest = cache.keys().next().value;
            if (oldest === undefined) break;
            cache.delete(oldest);
          }
        }
        return result;
      })
      .finally(() => {
        inFlight.delete(pin);
      });

    inFlight.set(pin, promise);
    return promise;
  };
}
