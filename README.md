# Cosmic Alibi

Production went down and someone wants a cause. Pick the date and question three suspects: the nearest asteroid, the sun and GitHub.

The page talks only to its own server. The server calls three APIs, keeps the NASA key and passes on just the fields the page shows. The Request Inspector draws every call and can search the page's files and replies for the key.

- `api/alibi.js`: the one data endpoint. Checks the date before it calls anything.
- `api/_lib.js`: API calls, scoring, and the only place the key is read.
- `api/leakcheck.js`: searches three files and five replies (four of them with broken input) and answers found or clean.
- `my-app.md`: the plan, including what is allowed to cross to the browser.

## What the leak check caught
NASA's reply repeats the request address, key included, in `links.self`. A variant that passed the nearest asteroid's record straight through failed the check on an ordinary date. The server now copies four named fields and drops the rest. Error messages from `fetch` can contain the address too, so they stop on the server.

## Run it
`npm run dev`, then open http://localhost:3000. `npm test` runs the tests, with no network needed.

Set `NASA_KEY` (free from api.nasa.gov) in `.env.local` or in Vercel. Without it the server uses NASA's public demo key, which has low hourly and daily limits.

Data: NASA NeoWs, GFZ Potsdam Kp index (CC BY 4.0), GitHub Status. Fonts: Barlow (SIL OFL). Built with help from Claude.
