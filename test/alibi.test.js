import test from "node:test"; import assert from "node:assert/strict";
import { checkDate, readAsteroid, readSun, readGithub, judge, investigate } from "../api/_lib.js";
import alibi from "../api/alibi.js"; import leak from "../api/leakcheck.js";
process.env.NASA_KEY = "test-secret-123";
const run = (h, query = {}) => new Promise((d) => h({ query }, { h: {}, setHeader(k, v) { this.h[k] = v; }, status(c) { this.c = c; return this; }, json(b) { d({ code: this.c, body: b, headers: this.h }); } }));
// Shaped like the real replies. NASA's links.self repeats the key that was sent.
const neo = (date, key, lunar = "165.68") => ({ links: { self: `http://api.nasa.gov/neo?api_key=${key}` }, near_earth_objects: { [date]: [{ name: "(2011 BX)", links: { self: `http://api.nasa.gov/neo/1?api_key=${key}` }, estimated_diameter: { meters: { estimated_diameter_min: 119, estimated_diameter_max: 267 } }, close_approach_data: [{ miss_distance: { lunar, kilometers: "63716997.3" } }] }] } });
const kp = (v) => ({ Kp: [1.333, v, 2], datetime: ["2026-12-16T00:00:00Z", "2026-12-16T03:00:00Z", "2026-12-16T06:00:00Z"] });
const gh = { incidents: [{ name: "Docker", impact: "minor", started_at: "2026-12-16T21:05:00Z", resolved_at: "2026-12-16T21:48:00Z" }, { name: "Late", impact: "major", started_at: "2026-12-14T23:00:00Z", resolved_at: "2026-12-15T01:00:00Z" }, { name: "Note", impact: "none", started_at: "2026-12-01T00:00:00Z", resolved_at: "2026-12-01T00:00:00Z" }] };
const mock = (over = {}) => { globalThis.fetch = async (u) => { u = String(u); const x = new URL(u); const k = Object.keys(over).find((h) => x.host.includes(h)); if (k) return over[k](u); const b = x.host.includes("nasa") ? neo(x.searchParams.get("start_date"), x.searchParams.get("api_key")) : x.host.includes("gfz") ? kp(2) : x.host.includes("github") ? gh : "page"; return new Response(typeof b === "string" ? b : JSON.stringify(b)); }; };
test("dates", () => { const now = Date.parse("2026-12-19T15:00Z"); assert.ok(checkDate("2026-12-19", now).date); for (const d of [undefined, "", "x", "2026-02-31", "2014-12-31", "2026-12-20", ["2026-12-01"], "<script>"]) assert.ok(checkDate(d, now).error); });
test("scores and verdicts", () => {
  const g = readGithub(gh, "2026-12-16"); assert.deepEqual([g.covered, g.score, g.incidents[0].minutes], [true, 60, 43]);
  assert.equal(readGithub(gh, "2026-12-15").incidents[0].minutes, 60); // only the part on that day
  assert.equal(readGithub(gh, "2026-11-01").covered, false);
  assert.equal(readGithub(gh, "2026-12-13").score, 0);
  const a = readAsteroid(neo("2026-12-16", "k"), "2026-12-16"); assert.equal(a.score, 0); assert.equal(a.name, "2011 BX");
  assert.equal(readAsteroid(neo("d", "k", "0.03"), "d").score, 50);
  const s = readSun(kp(5)); assert.equal(s.score, 56); assert.equal(s.hour, "03:00");
  assert.equal(judge({ asteroid: a, sun: s, github: g }).culprit, "github"); assert.equal(judge({ asteroid: a, sun: s, github: null }).culprit, "sun");
  assert.equal(judge({ asteroid: a, sun: readSun(kp(1)), github: readGithub(gh, "2026-12-13") }).headline, "No alibi.");
  assert.equal(judge({}).headline, "Nobody is talking.");
});
test("no key in a good reply", async () => { mock(); const r = await run(alibi, { date: "2026-12-16" }); assert.equal(r.code, 200); assert.ok(!JSON.stringify(r).includes("test-secret")); assert.ok(!JSON.stringify(r).includes("api_key")); });
test("no key when NASA fails or fetch throws its address", async () => {
  mock({ nasa: (u) => { throw new Error("failed " + u); } }); let r = await run(alibi, { date: "2026-12-10" }); assert.equal(r.body.asteroid, null); assert.ok(r.body.sun); assert.ok(!JSON.stringify(r).includes("test-secret")); assert.equal(r.headers["Cache-Control"], "no-store");
  mock({ nasa: () => new Response("rate limited", { status: 429 }) }); r = await run(alibi, { date: "2026-12-11" }); assert.equal(r.body.calls[0].status, 429);
});
test("bad dates never reach an API", async () => { globalThis.fetch = () => assert.fail("called"); assert.equal((await run(alibi, { date: "2999-01-01" })).code, 400); });
test("same date is asked once", async () => { let n = 0; mock({ nasa: (u) => { n++; return new Response(JSON.stringify(neo("2026-12-09", "k"))); } }); await investigate("2026-12-09", "2026-12-19"); await investigate("2026-12-09", "2026-12-19"); assert.equal(n, 1); });
test("leak check sees a planted key and passes a clean app", async () => { mock(); let r = await run(leak); assert.ok(r.body.checks.every((c) => c.result === "clean"), JSON.stringify(r.body)); mock({ localhost: () => new Response("const k='test-secret-123'") }); r = await run(leak); assert.equal(r.body.checks.filter((c) => c.result === "found").length, 3); assert.ok(!JSON.stringify(r).includes("test-secret")); });
