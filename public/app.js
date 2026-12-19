// The page only talks to its own server: /api/alibi and /api/leakcheck.
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const today = new Date().toISOString().slice(0, 10);
const yesterday = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
const nice = (d) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const size = (b) => (b >= 1000 ? (b / 1000).toFixed(1) + " KB" : b + " bytes");

const HEADS = {
  rock: `<path d="M18 46 26 20 48 8 72 14 84 38 76 66 50 78 26 70Z" fill="#8f7a99"/><circle cx="66" cy="28" r="6" fill="#75607f"/><circle cx="32" cy="58" r="5" fill="#75607f"/><circle cx="42" cy="42" r="5" fill="#12232b"/><circle cx="62" cy="42" r="5" fill="#12232b"/><path d="M44 58h16" stroke="#12232b" stroke-width="4"/>`,
  sun: `<g stroke="#c98a06" stroke-width="6" stroke-linecap="round"><path d="M48 2v8M14 14l7 7M82 14l-7 7M4 44h9M83 44h9M14 74l7-6M82 74l-7-6"/></g><circle cx="48" cy="44" r="29" fill="#f2b01e"/><path d="M30 38h16v7a8 8 0 0 1-16 0zM50 38h16v7a8 8 0 0 1-16 0z" fill="#12232b"/><path d="M40 60q8 5 16 0" stroke="#12232b" stroke-width="4" fill="none"/>`,
  git: `<rect x="14" y="10" width="68" height="66" rx="6" fill="#2d9582"/><path d="M14 32h68M14 54h68" stroke="#1d7565" stroke-width="4"/><circle cx="36" cy="43" r="5" fill="#12232b"/><circle cx="60" cy="43" r="5" fill="#12232b"/><circle cx="72" cy="21" r="4" fill="#f2b01e"/><path d="M38 66q10-6 20 0" stroke="#12232b" stroke-width="4" fill="none"/>`,
};

function figure(kind, label, data, guilty) {
  const s = el("div", `s ${kind}${guilty ? " is-culprit" : ""}`);
  s.innerHTML = `<svg viewBox="0 0 96 84" aria-hidden="true">${HEADS[kind]}</svg>`;
  const coat = el("div", "coat");
  coat.style.height = "48px";
  // 300px of wall is 0 to 100, and the top of the head marks the score.
  requestAnimationFrame(() => (coat.style.height = Math.max(48, (data?.score ?? 0) * 3 - 72) + "px"));
  s.append(coat, el("div", "board", data ? `${label}: ${data.score}` : `${label}: ?`));
  return s;
}

function statement(title, lines) {
  const d = el("div");
  d.append(el("h3", "", title));
  lines.forEach(([t, dim]) => d.append(el("p", dim ? "dim" : "", t)));
  return d;
}

function render(r) {
  $("headline").textContent = r.verdict.headline;
  $("line").textContent = r.verdict.line;
  document.querySelector(".verdict").classList.toggle("guilty", !!r.verdict.culprit);
  const wall = $("wall");
  wall.replaceChildren();
  for (let t = 0; t <= 100; t += 20) { const k = el("span", "tick", t); k.style.bottom = t * 3 + "px"; if (t) wall.append(k); }
  const { asteroid: a, sun: s, github: g } = r, c = r.verdict.culprit;
  wall.append(figure("rock", "Asteroid", a, c === "asteroid"), figure("sun", "Sun", s, c === "sun"), figure("git", "GitHub", g?.covered || g?.score ? g : null, c === "github"));
  document.querySelector(".files")?.remove();
  const files = el("div", "files");
  const none = [["No statement. This source did not answer, so try again in a minute.", 1]];
  files.append(
    statement(a ? a.name : "Asteroid", a ? [[`Passed at ${a.lunar.toLocaleString()} times the distance to the Moon (${a.km.toLocaleString()} km).`], [`About ${a.metres.toLocaleString()} m across. Closest of ${a.count} that day.`, 1]] : none),
    statement("The sun", s ? [[`Highest Kp reading: ${s.max} out of 9, at ${s.hour} UTC.`], [s.max >= 5 ? "Kp 5 and above is a geomagnetic storm." : "Below 5, so no geomagnetic storm.", 1]] : none),
    statement("GitHub", !g ? none : g.incidents.length ? g.incidents.slice(0, 3).map((i) => [`${i.name} (${i.impact}, ${i.minutes} min)`]) : g.covered ? [["No incident on its status page that day."]] : [["No statement. This date is older than the latest 50 incidents GitHub lists.", 1]]),
  );
  wall.after(files);
}

let last = null;
function inspect() {
  if (!last) return;
  const { url, text, ms, body } = last, out = new Blob([text]).size;
  const calls = body.calls || [], into = calls.reduce((n, c) => n + c.bytes, 0);
  $("flow").textContent = calls.length
    ? `Your browser asked ${url}. The server called ${calls.length} APIs, received ${size(into)} and passed on ${size(out)} (${((out / into) * 100).toFixed(1)}%).`
    : `Your browser asked ${url}. The server refused before calling any API.`;
  const box = $("pipes"), max = Math.max(out, ...calls.map((c) => c.bytes), 1);
  box.replaceChildren();
  const pipe = (name, note, bytes, cls) => { const p = el("div", "pipe"); p.append(el("b", "", name)); const b = el("div", "bar " + cls); b.style.width = (bytes / max) * 100 + "%"; p.append(b, el("small", "", note)); box.append(p); };
  calls.forEach((c) => pipe(`${c.api} → server`, `${c.host}, ${c.status || "no answer"}, ${size(c.bytes)}, ${c.ms} ms. ${c.keyed ? "Sent with a key that stays on the server." : "No key needed."}`, c.bytes, ""));
  pipe("Server → your browser", `${size(out)}, ${ms} ms. No key.`, out, "out");
  $("reply").textContent = JSON.stringify(body, null, 2);
}

let turn = 0;
async function ask(date) {
  const me = ++turn;
  $("result").setAttribute("aria-busy", "true");
  $("headline").textContent = `Questioning the suspects about ${nice(date)}…`;
  $("line").textContent = "";
  document.querySelector(".verdict").classList.remove("guilty");
  const url = `/api/alibi?date=${encodeURIComponent(date)}`, t0 = performance.now();
  try {
    const r = await fetch(url), text = await r.text();
    if (me !== turn) return;
    const body = JSON.parse(text);
    last = { url, text, ms: Math.round(performance.now() - t0), body };
    inspect();
    if (!r.ok) throw new Error(body.error);
    render(body);
    history.replaceState(null, "", "#" + date);
  } catch (e) {
    if (me !== turn) return;
    $("headline").textContent = "The interview was cut short.";
    $("line").textContent = last?.body?.error || "We could not reach the server. Check your connection and try again.";
  }
  $("result").setAttribute("aria-busy", "false");
}

$("form").addEventListener("submit", (e) => { e.preventDefault(); ask($("date").value); });
document.querySelectorAll("[data-d]").forEach((b) => b.addEventListener("click", () => { const d = b.dataset.d === "yesterday" ? yesterday : b.dataset.d; $("date").value = d; ask(d); }));
const toggle = (on) => { $("inspector").hidden = !on; $("open").setAttribute("aria-expanded", on); (on ? $("close") : $("open")).focus(); };
$("open").onclick = () => toggle(true);
$("close").onclick = () => toggle(false);
addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("inspector").hidden) toggle(false); });

$("check").onclick = async () => {
  const ul = $("checks");
  ul.replaceChildren(el("li", "sum", "Searching the page's files and replies…"));
  try {
    const { checks } = await (await fetch("/api/leakcheck")).json();
    const bad = checks.filter((c) => c.result === "found").length, skipped = checks.filter((c) => c.result === "not checked").length;
    ul.replaceChildren(el("li", "sum", bad ? `Key found in ${bad} places.` : skipped ? `No key found, but ${skipped} could not be checked.` : `No key found in ${checks.length} places.`));
    checks.forEach((c) => { const li = el("li", "", c.what); li.append(el("span", c.result === "found" ? "found" : c.result === "clean" ? "clean" : "", c.result)); ul.append(li); });
  } catch { ul.replaceChildren(el("li", "sum", "The check did not finish. Try again in a minute.")); }
};

$("date").max = today;
const start = /^#\d{4}-\d{2}-\d{2}$/.test(location.hash) ? location.hash.slice(1) : yesterday;
$("date").value = start;
ask(start);
