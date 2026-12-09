import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { apiGet, ApiClientError, readRc, resolveConfig, writeRc } from "../lib/client.js";
import { formatCot, formatGex, formatGexList, table } from "../lib/format.js";

const gexFixture = {
  ticker: "SPY",
  label: "S&P 500 (SPY)",
  expiration: "2026-12-11",
  spot: 728.08,
  gammaFlip: 725,
  callWall: 741,
  putWall: 725,
  netGamma: -1234567,
  signal: "Support test",
  signalDetail: "Spot is trading near the put wall.",
  regime: "mixed",
  asOf: "2026-12-05T21:00:00Z",
  strikes: [
    { strike: 720, callGamma: 100, putGamma: -300, netGamma: -200, callOI: 10, putOI: 20 },
    { strike: 730, callGamma: 500, putGamma: -100, netGamma: 400, callOI: 30, putOI: 5 },
  ],
};

const cotFixture = {
  market: "gold",
  name: "Gold",
  reportDate: "2026-12-01",
  openInterest: 349733,
  changeOI: -23830,
  categories: [
    { key: "commercial", label: "Producer / Merchant", long: 12686, short: 13231, net: -545, netPctOI: -0.2, changeLong: -115, changeShort: -6691, changeNet: 6576 },
    { key: "nonCommercial", label: "Managed Money", long: 120824, short: 28530, net: 92294, netPctOI: 26.4, changeLong: -2058, changeShort: 7059, changeNet: -9117 },
  ],
  decisionLab: {
    score: 3.5, label: "BULLISH", stance: "BUY", decisive: false,
    reasons: ["Managed Money bias is long but not fully aligned."],
  },
};

test("table aligns columns", () => {
  const out = table(["A", "Long"], [["x", "1"], ["yy", "22"]]);
  const lines = out.split("\n");
  assert.equal(lines.length, 4);
  assert.ok(lines[2].startsWith("x   1"));
});

test("formatGex renders levels, signal, and strikes", () => {
  const out = formatGex(gexFixture);
  assert.match(out, /SPY — S&P 500 \(SPY\)/);
  assert.match(out, /728\.08/);
  assert.match(out, /Support test/);
  assert.match(out, /Net gamma by strike/);
  assert.match(out, /not financial advice/);
});

test("formatGexList renders one row per ticker", () => {
  const out = formatGexList({ data: [gexFixture, { ...gexFixture, ticker: "QQQ", spot: 654.41, signal: "Support test" }] });
  assert.match(out, /QQQ/);
  assert.match(out, /654\.41/);
});

test("formatCot renders categories and Decision Lab", () => {
  const out = formatCot(cotFixture);
  assert.match(out, /Managed Money/);
  assert.match(out, /\+26\.4%/);
  assert.match(out, /Decision Lab: BUY/);
  assert.match(out, /-9,117/);
});

test("config resolves env over rc file", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "damoqles-test-"));
  writeRc({ apiKey: "dmq_from_rc" }, home);
  assert.equal(readRc(home).apiKey, "dmq_from_rc");
  assert.equal(resolveConfig({}, home).apiKey, "dmq_from_rc");
  assert.equal(resolveConfig({ DAMOQLES_API_KEY: "dmq_from_env" }, home).apiKey, "dmq_from_env");
  fs.rmSync(home, { recursive: true, force: true });
});

test("apiGet sends the key and parses data + rate headers", async () => {
  const server = http.createServer((req, res) => {
    assert.equal(req.headers["x-api-key"], "dmq_test");
    assert.equal(req.url, "/v1/gex/SPY?strikes=1");
    res.writeHead(200, {
      "Content-Type": "application/json",
      "X-RateLimit-Limit": "100",
      "X-RateLimit-Remaining": "99",
      "X-RateLimit-Reset": "3600",
    });
    res.end(JSON.stringify(gexFixture));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const { data, headers } = await apiGet("/v1/gex/SPY?strikes=1", { apiKey: "dmq_test", apiBase: base });
    assert.equal(data.ticker, "SPY");
    assert.equal(headers.remaining, "99");
  } finally {
    server.close();
  }
});

test("apiGet maps 429 to a friendly error", async () => {
  const server = http.createServer((req, res) => {
    res.writeHead(429, { "Content-Type": "application/json", "Retry-After": "3600" });
    res.end(JSON.stringify({ error: "rate_limited", message: "Daily limit of 100 requests reached." }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    await assert.rejects(
      () => apiGet("/v1/gex/SPY", { apiKey: "dmq_test", apiBase: base }),
      (err) => err instanceof ApiClientError && err.status === 429 && /00:00 UTC/.test(err.message),
    );
  } finally {
    server.close();
  }
});

test("apiGet without a key explains how to get one", async () => {
  await assert.rejects(
    () => apiGet("/v1/gex/SPY", { apiKey: "", apiBase: "http://127.0.0.1:1" }),
    (err) => err instanceof ApiClientError && err.code === "missing_api_key",
  );
});
