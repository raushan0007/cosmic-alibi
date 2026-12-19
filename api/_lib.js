// Server only. The key is read here and never put into a reply.
export const nasaKey = () => process.env.NASA_KEY || "DEMO_KEY";

const DAY = 86400000;
const memo = new Map();

export function checkDate(raw, now = Date.now()) {
  const today = new Date(now).toISOString().slice(0, 10);
  const sentence = `Pick a date from 2015-01-01 to ${today} (UTC).`;
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return { error: sentence };
  const t = Date.parse(raw + "T00:00:00Z");
  if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== raw) return { error: sentence };
  if (raw < "2015-01-01" || raw > today) return { error: sentence };
  return { date: raw, today };
}

async function call(api, url, keyed) {
  const trace = { api, host: new URL(url).host, keyed, status: 0, ms: 0, bytes: 0 };
  const t0 = Date.now();
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
    const text = await r.text();
    trace.status = r.status;
    trace.bytes = Buffer.byteLength(text);
    trace.ms = Date.now() - t0;
    return { trace, data: r.ok ? JSON.parse(text) : null };
  } catch {
    // The thrown message can contain the full address, key included, so it stops here.
    trace.ms = Date.now() - t0;
    return { trace, data: null };
  }
}

export function readAsteroid(data, date) {
  const list = data?.near_earth_objects?.[date];
  if (!list?.length) return null;
  const rows = list.map((a) => {
    const c = a.close_approach_data[0];
    const m = a.estimated_diameter.meters;
    return {
      name: a.name.replace(/[()]/g, "").trim(),
      lunar: +(+c.miss_distance.lunar).toFixed(1),
      km: Math.round(+c.miss_distance.kilometers),
      metres: Math.round((m.estimated_diameter_min + m.estimated_diameter_max) / 2),
    };
  }).sort((a, b) => a.km - b.km);
  const near = rows[0];
  return { ...near, count: rows.length, score: Math.round(Math.min(50, 50 / Math.max(near.lunar, 1))) };
}

export function readSun(data) {
  if (!data?.Kp?.length) return null;
  const readings = data.Kp.map((k) => +k.toFixed(1));
  let i = 0;
  data.Kp.forEach((k, n) => { if (k > data.Kp[i]) i = n; });
  return { max: readings[i], hour: data.datetime[i].slice(11, 16), readings, score: Math.round((data.Kp[i] / 9) * 100) };
}

const IMPACT = { minor: 60, major: 85, critical: 100 };
export function readGithub(data, date, now = Date.now()) {
  const all = data?.incidents;
  if (!all?.length) return null;
  const start = Date.parse(date + "T00:00:00Z"), end = start + DAY;
  const begin = (i) => Date.parse(i.started_at || i.created_at);
  const oldest = Math.min(...all.map(begin));
  const incidents = all.filter((i) => IMPACT[i.impact]).map((i) => {
    const from = Math.max(begin(i), start);
    const to = Math.min(i.resolved_at ? Date.parse(i.resolved_at) : now, end);
    return { name: i.name, impact: i.impact, start: new Date(begin(i)).toISOString().slice(0, 16) + "Z", minutes: Math.round((to - from) / 60000) };
  }).filter((i) => i.minutes > 0).sort((a, b) => IMPACT[b.impact] - IMPACT[a.impact] || b.minutes - a.minutes);
  return { covered: start >= oldest, incidents, score: incidents.length ? IMPACT[incidents[0].impact] : 0 };
}

export function judge({ asteroid, sun, github }) {
  const ranked = [["github", github?.score ?? 0], ["sun", sun?.score ?? 0], ["asteroid", asteroid?.score ?? 0]].sort((a, b) => b[1] - a[1]);
  const [who, score] = ranked[0];
  if (score >= 50 && who === "github") {
    const i = github.incidents[0];
    return { culprit: who, headline: "It was GitHub.", line: `GitHub's own status page reports "${i.name}" (${i.impact}), open for ${i.minutes} minutes that day. If your pipeline failed then, you have an alibi.` };
  }
  if (score >= 50 && who === "sun") {
    return { culprit: who, headline: "Blame the sun.", line: `Kp reached ${sun.max} around ${sun.hour} UTC, which counts as a geomagnetic storm. Strong storms can disturb GPS and radio. Your DNS is still on you.` };
  }
  if (score >= 50) {
    return { culprit: who, headline: "The asteroid was close.", line: `${asteroid.name} passed at ${asteroid.lunar} lunar distances, nearer than the Moon. It touched nothing, but it was at the scene.` };
  }
  if (!asteroid && !sun && !github) return { culprit: null, headline: "Nobody is talking.", line: "None of the three data sources answered. Try again in a minute." };
  const missing = !asteroid || !sun || !github || !github.covered;
  return { culprit: null, headline: missing ? "No alibi found so far." : "No alibi.", line: missing ? "The suspects we could question are clear, but at least one has no statement for this date." : "Quiet sun, distant rocks, healthy GitHub. Check what you deployed that day." };
}

export async function investigate(date, today) {
  const hit = memo.get(date);
  if (hit && Date.now() - hit.at < (date === today ? 10 * 60000 : DAY / 4)) return hit.body;
  const q = new URLSearchParams({ start_date: date, end_date: date, api_key: nasaKey() });
  const [n, k, g] = await Promise.all([
    call("NASA asteroids", `https://api.nasa.gov/neo/rest/v1/feed?${q}`, true),
    call("GFZ Kp index", `https://kp.gfz.de/app/json/?start=${date}T00:00:00Z&end=${date}T23:59:59Z&index=Kp`, false),
    call("GitHub Status", "https://www.githubstatus.com/api/v2/incidents.json", false),
  ]);
  const safe = (f) => { try { return f(); } catch { return null; } };
  const s = { asteroid: safe(() => readAsteroid(n.data, date)), sun: safe(() => readSun(k.data)), github: safe(() => readGithub(g.data, date)) };
  const body = { date, verdict: judge(s), ...s, calls: [n.trace, k.trace, g.trace] };
  if (s.asteroid && s.sun && s.github) memo.set(date, { at: Date.now(), body });
  if (memo.size > 200) memo.delete(memo.keys().next().value);
  return body;
}
