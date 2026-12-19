// Searches everything a visitor can receive for the key this server holds.
// It answers found / clean only, so the check itself cannot leak the key.
import alibi from "./alibi.js";
import { nasaKey } from "./_lib.js";

const FILES = ["/", "/app.js", "/style.css"];
const yesterday = () => new Date(Date.now() - 86400000).toISOString().slice(0, 10);

function ask(date) {
  return new Promise((done) => {
    const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(s) { this.code = s; return this; },
      json(b) { done(JSON.stringify(b) + JSON.stringify(this.headers)); } };
    alibi({ query: { date } }, res);
  });
}

export default async function handler(req, res) {
  const key = nasaKey();
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const base = host ? `https://${host}` : `http://localhost:${process.env.PORT || 3000}`;
  const has = (t) => t.includes(key) || t.includes(encodeURIComponent(key));
  const file = async (p) => {
    try { const r = await fetch(base + p, { signal: AbortSignal.timeout(6000) }); if (!r.ok) throw 0; return { what: `File ${p}`, result: has(await r.text()) ? "found" : "clean" }; }
    catch { return { what: `File ${p}`, result: "not checked" }; }
  };
  const reply = async (label, d) => ({ what: label, result: has(await ask(d)) ? "found" : "clean" });
  const checks = await Promise.all([
    ...FILES.map(file),
    reply("Reply for a normal date", yesterday()),
    reply("Reply with no date", undefined),
    reply("Reply for a date that isn't a date", "2026-02-31"),
    reply("Reply for a date in the future", "2999-01-01"),
    reply("Reply for a date with code in it", "<script>"),
  ]);
  res.setHeader("Cache-Control", "public, s-maxage=60");
  res.status(200).json({ checks });
}
