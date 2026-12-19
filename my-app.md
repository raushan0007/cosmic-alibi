# Plan: Cosmic Alibi

## What it does
For anyone on call who has been asked "so what caused it?". Pick the UTC date of an outage and the app
checks three suspects: the closest asteroid, the sun, and GitHub. It shows how suspicious each one is and gives a verdict.

## The APIs it uses
- NASA NeoWs (key needed): asteroids passing Earth on that date
- GFZ Potsdam Kp index (no key): how disturbed Earth's magnetic field was, every 3 hours
- GitHub Status (no key): the latest 50 incidents

## What crosses to the browser
`GET /api/alibi?date=YYYY-MM-DD` sends back only:
- date, verdict (culprit, headline, line)
- asteroid: name, lunar distances, km, approximate size, count, score
- sun: highest Kp, hour, readings, score
- github: whether the date is covered, incidents (name, impact, start, minutes that day), score
- calls: for each API its name, host, status, time taken and bytes received. Never an address with a query.

If one API fails, that suspect says "no statement" and the other two still work.
A bad or future date gets a plain sentence saying which dates work, before any API is called.

`GET /api/leakcheck` sends back only: what was searched, and found / clean for each.
