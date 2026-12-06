# TicketGuard — Concert Ticketing with Anti-Bot Protection

Hackathon project: "Signal in the Noise"

---

## Quick start (backend)

Requires Node.js 18+.

```bash
cd backend
npm install
npm start        # http://localhost:3001
npm test         # Run separately or after stopping npm start
```

The server reads `PORT` if you need a different port. Stock and detection state
live in one server process. Restart it to reset the demo to five tickets.

Check availability and try a booking:

```bash
curl -s http://127.0.0.1:3001/event
curl -s http://127.0.0.1:3001/book -H 'Content-Type: application/json' -d '{"userId":"fan-1"}'
```

Repeating the booking immediately returns a cooldown with the same remaining
stock.

---

## API Contract

### `GET /event`

Returns the seeded concert and current stock.

**Response `200`**
```json
{
  "name": "Signal in the Noise Live",
  "remaining": 5
}
```

---

### `POST /book`

Attempts to reserve one ticket for a user.

**Request body**
```json
{
  "userId": "fan-1"
}
```

- Send a non-empty demo user ID string. Use a different ID for each fan in the shared Wi-Fi demo.
- Omit `userId` or send `null` for an anonymous request. The demo does not authenticate IDs.

**Responses**

| Condition | HTTP status | `status` field |
|---|---|---|
| Ticket reserved | `200` | `"booked"` |
| Rate-limited / bot detected | `429` | `"cooldown"` |
| No tickets left | `200` | `"sold_out"` |

**Fields in each booking outcome**

- `status` — one of `booked`, `cooldown`, or `sold_out`.
- `remaining` — tickets still available after this response.
- `reasons` — empty array on success; human-readable explanation on `cooldown` or `sold_out`.

Invalid JSON or an invalid `userId` returns `400`. A body with an unsupported
media type returns `415`. An invalid detector result returns `503`. These
responses leave stock unchanged.

**Example — successful booking**
```json
{ "status": "booked", "remaining": 4, "reasons": [] }
```

**Example — cooldown**
```json
{
  "status": "cooldown",
  "remaining": 4,
  "reasons": ["User alice is in cooldown. Try again in 28s."]
}
```

**Example — sold out**
```json
{ "status": "sold_out", "remaining": 0, "reasons": ["No tickets remaining."] }
```

---

## Connect the frontend

Once the frontend is in the checkout, serve it from the repo root with
`python3 -m http.server 4173 --bind 127.0.0.1 --directory frontend`.
The backend allows browser requests from `http://127.0.0.1:4173` and
`http://localhost:4173`.

For live mode, set `mode` to `"live"` and `apiBase` to
`"http://127.0.0.1:3001"` in `frontend/config.mjs`. Set
`getBookPayload` to return a stable demo ID, for example
`() => ({ userId: "fan-1" })`. The frontend's default `{}` payload
uses the detector's anonymous rules.

---

## Detection function signature

For Aanandha to integrate additional signals:

```js
// detection.js
assess(ip: string, userId: string | null, nowMs?: number)
  → { decision: "allow" | "cooldown", reasons: string[] }
```

- Called **before** any stock change. Stock is never touched when `decision` is `"cooldown"`.
- `nowMs` is injectable for testing (defaults to `Date.now()`).
- After a successful reservation, call `recordBooking(userId)` to start the per-user cooldown.

```js
recordBooking(userId: string | null, nowMs?: number): void
```

**Current rules**

| Rule | Threshold | Window |
|---|---|---|
| Per-user cooldown | 1 booking | 30 seconds |
| IP burst (distinct accounts) | 10 accounts | 60 seconds |
| Anonymous IP burst | 3 attempts | 60 seconds |

The shared Wi-Fi demo uses distinct user IDs below the IP burst threshold.
The current detector can still cool down a shared IP if it reaches the IP burst
threshold, including after three anonymous attempts in a minute.

---

## Bot attack demo

Start the backend with the live monitor (`set TG_MONITOR=1&& npm start` in Command Prompt, or `$env:TG_MONITOR=1; npm start` in PowerShell), open http://127.0.0.1:4174, then run `node detection/bot-sim.js` from the repo root in a second terminal. Real fans on the same Wi-Fi are let through; script bots are blocked with reasons. This needs `backend/server.js` to load `../detection/assess` in place of `./detection`. See `detection/README.md`.

---

## Ownership

| Slice | Branch | Owner |
|---|---|---|
| Backend API, stock | `feat/booking` | Jacky |
| Bot detection, bot simulator, live monitor | `feat/detection` | Aanandha |
| Event page, Book button, stock display | `feat/frontend` | Yikai |
| E2E fixtures, demo script | `test/demo` | Justin |

Jacky integrates and merges all PRs into `main`.

---

## Seed data

One concert is seeded at startup: **"Signal in the Noise Live"**, 5 tickets.
