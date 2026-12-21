export function fmtNum(value, decimals = 2) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "n/a";
  if (Math.abs(n) >= 1e9) return `${(n / 1e9).toFixed(decimals)}B`;
  if (Math.abs(n) >= 1e6) return `${(n / 1e6).toFixed(decimals)}M`;
  if (Math.abs(n) >= 1e3) return `${(n / 1e3).toFixed(decimals)}K`;
  return n.toFixed(decimals);
}

export function fmtSigned(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "n/a";
  const abs = Math.abs(n).toLocaleString("en-US");
  return n > 0 ? `+${abs}` : n < 0 ? `-${abs}` : "0";
}

export function table(headers, rows) {
  const widths = headers.map((h, i) => Math.max(String(h).length, ...rows.map((r) => String(r[i] ?? "").length)));
  const line = (cells) => cells.map((c, i) => String(c ?? "").padEnd(widths[i])).join("  ").trimEnd();
  const sep = widths.map((w) => "-".repeat(w)).join("  ");
  return [line(headers), sep, ...rows.map(line)].join("\n");
}

export function formatGex(d) {
  const lines = [
    `${d.ticker} — ${d.label}`,
    `Expiration: ${d.expiration}   As of: ${d.asOf}`,
    "",
    table(
      ["Spot", "Gamma Flip", "Put Wall (Buy)", "Call Wall (Sell)", "Net Gamma"],
      [[fmtNum(d.spot), fmtNum(d.gammaFlip), fmtNum(d.putWall), fmtNum(d.callWall), fmtNum(d.netGamma, 0)]],
    ),
    "",
    `Signal: ${d.signal} (${d.regime} gamma) — ${d.signalDetail}`,
  ];
  if (d.stance) {
    // SELL = confirmed wall-rejection short only (from 22 Dec 2026).
    lines.push(`Stance: ${d.stance}${d.lean && d.stance === "HOLD" && d.lean !== "NEUTRAL" ? ` (${d.lean}-lean${d.certainty === "low" ? ", low certainty" : ""})` : ""}`);
    if (d.confirmedSell) {
      const c = d.confirmedSell;
      lines.push(`Confirmed wall-rejection sell: entry ${fmtNum(c.entry)}  stop ${fmtNum(c.stop)}  target ${c.target === null ? "session close" : fmtNum(c.target)}  status ${c.status}`);
    }
  }
  if (d.note) lines.push(`Note: ${d.note}`);
  if (Array.isArray(d.strikes) && d.strikes.length) {
    lines.push("", "Net gamma by strike:");
    lines.push(table(
      ["Strike", "Call Gamma", "Put Gamma", "Net Gamma", "Call OI", "Put OI"],
      d.strikes.map((s) => [s.strike, fmtNum(s.callGamma, 0), fmtNum(s.putGamma, 0), fmtNum(s.netGamma, 0), fmtSigned(s.callOI).replace("+", ""), fmtSigned(s.putOI).replace("+", "")]),
    ));
  }
  lines.push("", "Educational only — not financial advice. Data: damoqles.live");
  return lines.join("\n");
}

export function formatGexList(payload) {
  const rows = (payload.data || []).map((d) => [
    d.ticker,
    fmtNum(d.spot),
    fmtNum(d.gammaFlip),
    fmtNum(d.putWall),
    fmtNum(d.callWall),
    d.signal,
  ]);
  const lines = [
    "Gamma exposure levels",
    "",
    table(["Ticker", "Spot", "Flip", "Put Wall", "Call Wall", "Signal"], rows),
  ];
  if (payload.warnings?.length) lines.push("", `Warnings: ${payload.warnings.join("; ")}`);
  lines.push("", "Educational only — not financial advice. Data: damoqles.live");
  return lines.join("\n");
}

export function formatCot(d) {
  const dl = d.decisionLab || {};
  const lines = [
    `${d.name} — COT positioning`,
    `Report date: ${d.reportDate}   Open interest: ${fmtSigned(d.openInterest).replace("+", "")} (${fmtSigned(d.changeOI)} WoW)`,
    "",
    table(
      ["Category", "Long", "Short", "Net", "Net %OI", "Δ Net"],
      (d.categories || []).map((c) => [
        c.label,
        fmtSigned(c.long).replace("+", ""),
        fmtSigned(c.short).replace("+", ""),
        fmtSigned(c.net),
        `${c.netPctOI > 0 ? "+" : ""}${c.netPctOI}%`,
        fmtSigned(c.changeNet),
      ]),
    ),
    "",
    `Decision Lab: ${dl.stance} (${typeof dl.score === "number" ? `score ${dl.score > 0 ? "+" : ""}${dl.score}, ` : ""}${dl.label}${dl.decisive ? ", decisive" : ""})`,
  ];
  for (const reason of dl.reasons || []) lines.push(`  - ${reason}`);
  lines.push("", "Educational only — not financial advice. Source: CFTC via damoqles.live");
  return lines.join("\n");
}

export function formatCotList(payload) {
  const rows = (payload.data || []).map((m) => [
    m.market,
    m.name,
    m.headlineCategory,
    fmtSigned(m.headlineNet),
    `${m.headlineNetPctOI > 0 ? "+" : ""}${m.headlineNetPctOI}%`,
    typeof m.decisionLab?.score === "number" ? `${m.decisionLab.stance} (${m.decisionLab.score > 0 ? "+" : ""}${m.decisionLab.score})` : `${m.decisionLab?.stance ?? "HOLD"}${m.decisionLab?.label ? ` (${m.decisionLab.label})` : ""}`,
  ]);
  return [
    `COT positioning summary — report date ${payload.reportDate}`,
    "",
    table(["Market", "Name", "Headline Category", "Net", "Net %OI", "Decision Lab"], rows),
    "",
    "Educational only — not financial advice. Source: CFTC via damoqles.live",
  ].join("\n");
}

export function formatTickers(payload) {
  return [
    "Supported GEX tickers:",
    ...payload.tickers.map((t) => `  ${t.ticker.padEnd(6)} ${t.label}`),
    "  SPX    alias for SPY (SPY levels, no conversion)",
  ].join("\n");
}

export function formatMarkets(payload) {
  return [
    `Supported COT markets (report date ${payload.reportDate}):`,
    ...payload.markets.map((m) => `  ${m.market.padEnd(16)} ${m.name} (${m.category})`),
  ].join("\n");
}
