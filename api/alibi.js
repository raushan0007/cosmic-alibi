import { checkDate, investigate } from "./_lib.js";

export default async function handler(req, res) {
  const c = checkDate(req.query?.date);
  if (c.error) { res.setHeader("Cache-Control", "no-store"); return res.status(400).json({ error: c.error }); }
  try {
    const body = await investigate(c.date, c.today);
    const whole = body.asteroid && body.sun && body.github;
    // Cached at the edge, so a hundred visitors asking about one date cost one NASA call.
    res.setHeader("Cache-Control", !whole ? "no-store" : c.date === c.today ? "public, s-maxage=600" : "public, s-maxage=21600");
    return res.status(200).json(body);
  } catch {
    res.setHeader("Cache-Control", "no-store");
    return res.status(500).json({ error: "Something broke on our side. Try again in a minute." });
  }
}
