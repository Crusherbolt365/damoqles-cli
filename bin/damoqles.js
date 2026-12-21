#!/usr/bin/env node
// damoqles — free GEX levels and COT positioning from the terminal.
// Get a free API key at https://www.damoqles.live/api (15-day keys, 100 requests/day).
import { spawn } from "node:child_process";
import { ApiClientError, apiGet, GET_KEY_URL, resolveConfig, writeRc } from "../lib/client.js";
import { formatCot, formatCotList, formatGex, formatGexList, formatMarkets, formatTickers } from "../lib/format.js";

const VERSION = "1.1.0";

const HELP = `damoqles ${VERSION} — free GEX & COT data CLI

Usage:
  damoqles gex <ticker> [--strikes] [--expiration YYYY-MM-DD] [--json]
  damoqles gex --all [--json]   All 512 tickers (paginated, 52 quota units)
  damoqles cot <market> [--json]
  damoqles cot --all [--json]
  damoqles tickers
  damoqles markets
  damoqles key              Show how to get a free API key (opens the API page)
  damoqles key set <key>    Save your API key to ~/.damoqlesrc
  damoqles --help | --version

Examples:
  damoqles gex SPY
  damoqles gex NVDA --strikes
  damoqles cot gold
  damoqles cot sp500 --json

API keys are free (100 requests/day, expire after 15 days): ${GET_KEY_URL}
You can also set DAMOQLES_API_KEY in your environment.
Educational only — not financial advice.`;

function openUrl(url) {
  try {
    const cmd = process.platform === "darwin" ? "open" : process.platform === "win32" ? "cmd" : "xdg-open";
    const args = process.platform === "win32" ? ["/c", "start", "", url] : [url];
    spawn(cmd, args, { detached: true, stdio: "ignore" }).unref();
  } catch {
    // Opening a browser is best-effort; the URL is printed either way.
  }
}

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--json") flags.json = true;
    else if (arg === "--strikes") flags.strikes = true;
    else if (arg === "--all") flags.all = true;
    else if (arg === "--no-open") flags.noOpen = true;
    else if (arg === "--expiration") flags.expiration = argv[++i] || "";
    else if (arg.startsWith("--expiration=")) flags.expiration = arg.slice("--expiration=".length);
    else if (arg === "--help" || arg === "-h") flags.help = true;
    else if (arg === "--version" || arg === "-v") flags.version = true;
    else positional.push(arg);
  }
  return { positional, flags };
}

function print(data, formatted, asJson) {
  console.log(asJson ? JSON.stringify(data, null, 2) : formatted);
}

async function main() {
  const { positional, flags } = parseArgs(process.argv.slice(2));
  const [command, arg1, arg2] = positional;

  if (flags.version) {
    console.log(VERSION);
    return;
  }
  if (!command || flags.help || command === "help") {
    console.log(HELP);
    return;
  }

  if (command === "key") {
    if (arg1 === "set") {
      const key = (arg2 || "").trim();
      if (!key) {
        console.error("Usage: damoqles key set <your-api-key>");
        process.exitCode = 1;
        return;
      }
      writeRc({ apiKey: key });
      console.log("API key saved to ~/.damoqlesrc. Try: damoqles gex SPY");
      return;
    }
    console.log(`Get a free Damoqles API key (100 requests/day, expires after 15 days):\n  ${GET_KEY_URL}\n\nThen save it with:\n  damoqles key set <your-api-key>\n\nOr set the DAMOQLES_API_KEY environment variable.`);
    if (!flags.noOpen) openUrl(GET_KEY_URL);
    return;
  }

  const config = resolveConfig();

  switch (command) {
    case "gex": {
      if (flags.all) {
        if (flags.expiration) {
          console.error("--expiration applies to a single ticker, not --all (list serves near-expiry live levels).");
          process.exitCode = 1;
          return;
        }
        // Full 512 universe via pagination (100/page, 1 quota unit/10).
        const all = [];
        let offset = 0;
        let total = null;
        let asOf = null;
        for (;;) {
          const { data } = await apiGet(`/v1/gex?limit=100&offset=${offset}`, config);
          all.push(...(data.data || []));
          total = data.total ?? total;
          asOf = data.asOf ?? asOf;
          if (data.nextOffset === null || data.nextOffset === undefined) break;
          offset = data.nextOffset;
        }
        const payload = { data: all, count: all.length, total, asOf };
        print(payload, formatGexList(payload), flags.json);
        return;
      }
      const ticker = (arg1 || "").trim();
      if (!ticker) {
        console.error("Usage: damoqles gex <ticker> [--strikes] [--expiration YYYY-MM-DD]\nTry: damoqles tickers");
        process.exitCode = 1;
        return;
      }
      const params = new URLSearchParams();
      if (flags.strikes) params.set("strikes", "1");
      if (flags.expiration) params.set("expiration", flags.expiration);
      const qs = params.toString() ? `?${params}` : "";
      const { data } = await apiGet(`/v1/gex/${encodeURIComponent(ticker.toUpperCase())}${qs}`, config);
      print(data, formatGex(data), flags.json);
      return;
    }
    case "cot": {
      if (flags.all) {
        const { data } = await apiGet("/v1/cot", config);
        print(data, formatCotList(data), flags.json);
        return;
      }
      const market = (arg1 || "").trim();
      if (!market) {
        console.error("Usage: damoqles cot <market>\nTry: damoqles markets");
        process.exitCode = 1;
        return;
      }
      const { data } = await apiGet(`/v1/cot/${encodeURIComponent(market.toLowerCase())}`, config);
      print(data, formatCot(data), flags.json);
      return;
    }
    case "tickers": {
      const { data } = await apiGet("/v1/tickers", config);
      print(data, formatTickers(data), flags.json);
      return;
    }
    case "markets": {
      const { data } = await apiGet("/v1/markets", config);
      print(data, formatMarkets(data), flags.json);
      return;
    }
    default:
      console.error(`Unknown command: ${command}\n\n${HELP}`);
      process.exitCode = 1;
  }
}

main().catch((err) => {
  if (err instanceof ApiClientError) {
    console.error(`Error: ${err.message}`);
    process.exitCode = err.code === "missing_api_key" ? 3 : 2;
  } else {
    console.error(`Error: ${err?.message || err}`);
    process.exitCode = 2;
  }
});
