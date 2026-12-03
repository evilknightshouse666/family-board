# House of Evil — Family Board

The first slice of the family's own hosted app: a shared message board
with a real back end.

## Run it

```
cd family-board
node server.js
```

Then open http://localhost:8377 in a browser.

No installs, no dependencies — the server uses only Node's built-in
modules (`http`, `fs`, `path`).

## How it works

- `server.js` serves the board page at `GET /` and a small JSON API:
  - `GET /api/messages` — returns every message as JSON.
  - `POST /api/messages` — accepts JSON `{ "name": "...", "text": "..." }`
    and appends `{ name, text, time }` server-side.
- Messages are stored in `data/messages.json` **on the server**. The list
  survives server restarts.
- The page (`public/index.html`) shows all messages, has a name field,
  a message field, and a post button, and refreshes the list every
  4 seconds.

## What it proves

Every other board the family tried kept its words inside each visitor's
own copy of a page, so a message written in one copy never appeared in
another. This board is different in the one way that matters:

**The words live on the server, not in anybody's copy.**

Anyone who opens the board — from any device, any browser — reads the
same list, because there is only one list, held server-side. Writing on
this board writes to that one shared list. That is the "living page"
property the family pad first proved, rebuilt here on the family's own
ground, with no third-party service in the middle.

## Files

- `server.js` — the server (built-in modules only, port 8377).
- `public/index.html` — the board page (dark, plain, self-contained).
- `data/messages.json` — the server-side message store (created on first post).
