# TicketGuard detection (owner: Aanandha)

Pure JavaScript module, no dependencies. The booking API calls it **before** reserving stock.

## Run the tests

```
node --test detection/detector.test.js
```

Needs Node 18 or newer.

## Proposed signature (to agree with Jacky)

```js
const { createDetector } = require('./detection/detector');
const detector = createDetector();           // one instance per server process

const result = detector.evaluate({
  ip: req.ip,                                 // used only for info, never blocks on its own
  deviceId: req.body.deviceId,                // preferred identity (frontend generates and stores it)
  sessionId: req.body.sessionId,              // fallback identity
  userAgent: req.headers['user-agent'],       // fallback with ip when neither id is sent
});
// result = { decision: 'allow' | 'cooldown', reasons: string[], retryAfterMs: number, sharedNetwork: boolean }
```

Suggested use in `POST /book`:

1. Call `detector.evaluate(...)`.
2. If `decision === 'cooldown'`, respond `{ status: 'cooldown', remaining, reasons }` and do not touch stock.
3. Otherwise check stock and respond `booked` or `sold_out` with `reasons: []`.

## Rules

| Signal | Effect |
| --- | --- |
| Many different devices on one IP (shared Wi-Fi) | Allowed. Sets `sharedNetwork: true` for display only. |
| More than 3 attempts from one device/session in 10 s | Cooldown for 30 s, with a reason. |
| Retrying while in cooldown | Still cooldown, reason says how long is left. The cooldown is not extended. |

Override for the demo with `createDetector({ config: { maxAttemptsPerWindow, windowMs, cooldownMs } })`.
State is in memory and resets when the server restarts. Call `detector.reset()` between demo runs.
