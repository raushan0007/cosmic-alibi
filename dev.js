// Local server: static files from public/ and the two endpoints, like Vercel does.
import http from "node:http"; import fs from "node:fs/promises"; import path from "node:path";
import alibi from "./api/alibi.js"; import leak from "./api/leakcheck.js";
const type = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml" };
http.createServer(async (q, s) => {
  const u = new URL(q.url, "http://x");
  s.status = (c) => { s.statusCode = c; return s; };
  s.json = (b) => { s.setHeader("Content-Type", "application/json"); s.end(JSON.stringify(b)); };
  q.query = Object.fromEntries(u.searchParams);
  if (u.pathname === "/api/alibi") return alibi(q, s);
  if (u.pathname === "/api/leakcheck") return leak(q, s);
  const f = path.join("public", path.normalize(u.pathname === "/" ? "/index.html" : u.pathname));
  try { const b = await fs.readFile(f); s.setHeader("Content-Type", type[path.extname(f)] || "text/plain"); s.end(b); } catch { s.statusCode = 404; s.end("Not found"); }
}).listen(process.env.PORT || 3000);
