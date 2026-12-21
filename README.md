# damoqles-cli

Free gamma exposure (GEX) levels and CFTC Commitments of Traders (COT) positioning
from your terminal. Zero dependencies; requires Node.js 18+.

## Install

```bash
npx damoqles-cli gex SPY        # run without installing
npm install -g damoqles-cli     # or install the `damoqles` command
```

## Get a free API key

Keys are free — 100 requests/day, expire after 15 days, renew anytime:

1. Open https://www.damoqles.live/api and complete the captcha.
2. Save the key:

```bash
damoqles key set <your-api-key>
# or: export DAMOQLES_API_KEY=<your-api-key>
```

## Usage

```bash
damoqles gex SPY                      # spot, gamma flip, put/call walls, signal
damoqles gex NVDA --strikes           # include net gamma by strike
damoqles gex SPY --expiration 2026-12-18
damoqles gex --all                    # all supported tickers
damoqles cot gold                     # positioning by category + stance
damoqles cot sp500 --json             # machine-readable output
damoqles cot --all
damoqles tickers
damoqles markets
```

Supported GEX tickers: all 512 US universe tickers (S&P 500 + Nasdaq-100
constituents plus SPY/QQQ benchmarks). COT markets include sp500, nasdaq,
gold, silver, copper, crude-oil, natural-gas, 10y-treasury, 30y-treasury,
dow-jones, corn, soybeans, wheat, and major FX pairs — run `damoqles markets`
for the full list.

## Configuration

| Setting | Environment | ~/.damoqlesrc |
| --- | --- | --- |
| API key | `DAMOQLES_API_KEY` | `apiKey` |
| API base URL | `DAMOQLES_API_BASE` | `apiBase` |

Environment variables take precedence over the rc file.

## For AI agents

Damoqles also runs an MCP server (streamable HTTP) exposing `get_gex_levels`,
`get_cot_positioning`, `list_tickers`, and `list_markets`. Setup snippets for
Claude Code, Cursor, and other MCP clients: https://www.damoqles.live/api

## Notes

- GEX is computed from options-chain snapshots; COT is the weekly CFTC release
  (Tuesday positions, Friday publication). Timestamps are included in output.
- Educational only — not financial advice. Data: https://www.damoqles.live

## MCP server (for AI agents)

The same data is available to AI agents through a hosted Model Context
Protocol server — no install needed:

- Endpoint: `https://www.damoqles.live/mcp` (streamable HTTP)
- Tools: `get_gex_levels`, `get_cot_positioning`, `list_tickers`, `list_markets`
- Auth: pass your free API key as the `x-api-key` header

```json
{
  "mcpServers": {
    "damoqles": {
      "url": "https://www.damoqles.live/mcp",
      "headers": { "x-api-key": "<your-api-key>" }
    }
  }
}
```

## REST API

Base URL: `https://www.damoqles.live/api/v1` — see
https://www.damoqles.live/api for docs and the OpenAPI spec.

## Data

- GEX: dealer gamma exposure levels (gamma flip, call wall, put wall, net
  gamma by strike) computed from live option chains for 512 US tickers (S&P 500 universe + SPY/QQQ). `gex --all` pages through the full universe (52 quota units).
- COT: CFTC Commitments of Traders positioning for 19 futures markets,
  verified against CFTC's public Socrata API.

Educational research only — not financial advice.

## License

MIT
