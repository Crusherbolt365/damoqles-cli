import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const DEFAULT_API_BASE = "https://www.damoqles.live/api";
export const GET_KEY_URL = "https://www.damoqles.live/api";

export class ApiClientError extends Error {
  constructor(message, { status = 0, code = "client_error", headers = {} } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.headers = headers;
  }
}

export function rcPath(home = os.homedir()) {
  return path.join(home, ".damoqlesrc");
}

export function readRc(home = os.homedir()) {
  try {
    const parsed = JSON.parse(fs.readFileSync(rcPath(home), "utf8"));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function writeRc(patch, home = os.homedir()) {
  const next = { ...readRc(home), ...patch };
  fs.writeFileSync(rcPath(home), `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 });
  return next;
}

export function resolveConfig(env = process.env, home = os.homedir()) {
  const rc = readRc(home);
  return {
    apiKey: (env.DAMOQLES_API_KEY || rc.apiKey || "").trim(),
    apiBase: (env.DAMOQLES_API_BASE || rc.apiBase || DEFAULT_API_BASE).replace(/\/$/, ""),
  };
}

export async function apiGet(route, config, { fetchImpl = fetch } = {}) {
  if (!config.apiKey) {
    throw new ApiClientError(
      `No API key configured. Get a free key at ${GET_KEY_URL}, then run: damoqles key set <your-key> (or set DAMOQLES_API_KEY).`,
      { code: "missing_api_key" },
    );
  }
  let res;
  try {
    res = await fetchImpl(`${config.apiBase}${route}`, {
      headers: {
        "x-api-key": config.apiKey,
        "Accept": "application/json",
        "User-Agent": "damoqles-cli/1.0.0",
      },
    });
  } catch {
    throw new ApiClientError("Could not reach the Damoqles API. Check your connection and try again.", { code: "network_error" });
  }

  const headers = {
    limit: res.headers.get("x-ratelimit-limit"),
    remaining: res.headers.get("x-ratelimit-remaining"),
    reset: res.headers.get("x-ratelimit-reset"),
    retryAfter: res.headers.get("retry-after"),
  };
  const body = await res.json().catch(() => null);

  if (!res.ok) {
    const message = body?.message || `API request failed with status ${res.status}.`;
    const code = body?.error || "api_error";
    const hint = res.status === 401
      ? ` Get a fresh free key at ${GET_KEY_URL}.`
      : res.status === 429
        ? ` The daily limit resets at 00:00 UTC${headers.retryAfter ? ` (retry in ${headers.retryAfter}s)` : ""}.`
        : "";
    throw new ApiClientError(`${message}${hint}`, { status: res.status, code, headers });
  }
  return { data: body, headers };
}
