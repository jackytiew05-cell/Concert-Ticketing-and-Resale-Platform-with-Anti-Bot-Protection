# TicketGuard — Concert Ticketing with Anti-Bot Protection

Hackathon project: "Signal in the Noise"

---

## Quick start (backend)

Requires Node.js 18+.

```bash
cd backend
npm install
npm start        # http://localhost:3001
npm test         # 11 targeted tests
```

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
  "userId": "string | null"
}
```

- Send the authenticated user's ID string, or `null` for anonymous.

**Responses**

| Condition | HTTP status | `status` field |
|---|---|---|
| Ticket reserved | `200` | `"booked"` |
| Rate-limited / bot detected | `429` | `"cooldown"` |
| No tickets left | `200` | `"sold_out"` |

**Response body (all cases)**
```json
{
  "status": "booked" | "cooldown" | "sold_out",
  "remaining": 4,
  "reasons": []
}
```

- `remaining` — tickets still available after this response.
- `reasons` — empty array on success; human-readable explanation on `cooldown` or `sold_out`.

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
recordBooking(userId: string, nowMs?: number): void
```

**Current rules**

| Rule | Threshold | Window |
|---|---|---|
| Per-user cooldown | 1 booking | 30 seconds |
| IP burst (distinct accounts) | 10 accounts | 60 seconds |
| Anonymous IP burst | 3 attempts | 60 seconds |

Shared Wi-Fi (many real users, same IP) stays under the IP burst threshold and is never penalised on its own.

---

## Ownership

| Slice | Branch | Owner |
|---|---|---|
| Backend API, stock, detection | `feat/booking` | Jacky |
| Event page, Book button, stock display | `feat/frontend` | Yikai |
| E2E fixtures, demo script | `test/demo` | Justin |

Jacky integrates and merges all PRs into `main`.

---

## Seed data

One concert is seeded at startup: **"Signal in the Noise Live"**, 5 tickets.
