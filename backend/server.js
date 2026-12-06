/**
 * server.js — TicketGuard booking API
 *
 * GET  /event  → 200 { name, remaining }
 * POST /book   → 200 { status, remaining, reasons }
 *                 or 429 { status: "cooldown", remaining, reasons }
 *                 or 200 { status: "sold_out", remaining, reasons }
 *
 * See README.md for the full API contract.
 */

const express = require("express");
const { concert, reserveTicket, getRemaining } = require("./store");
const { assess, recordBooking } = require("./detection");

const app = express();
app.use(express.json());

// ── GET /event ────────────────────────────────────────────────────────────────
app.get("/event", (_req, res) => {
  res.json({ name: concert.name, remaining: getRemaining() });
});

// ── POST /book ────────────────────────────────────────────────────────────────
/**
 * Request body
 * {
 *   userId: string | null   // authenticated user ID; send null for anonymous
 * }
 */
app.post("/book", (req, res) => {
  const userId = req.body?.userId ?? null;
  const ip =
    req.headers["x-forwarded-for"]?.split(",")[0].trim() ||
    req.socket.remoteAddress ||
    "unknown";

  // 1. Run detection before touching stock
  const { decision, reasons } = assess(ip, userId);

  if (decision === "cooldown") {
    return res.status(429).json({
      status: "cooldown",
      remaining: getRemaining(),
      reasons,
    });
  }

  // 2. Try to reserve a ticket
  const reserved = reserveTicket();

  if (!reserved) {
    return res.status(200).json({
      status: "sold_out",
      remaining: 0,
      reasons: ["No tickets remaining."],
    });
  }

  // 3. Record the booking to start the user cooldown
  recordBooking(userId);

  return res.status(200).json({
    status: "booked",
    remaining: getRemaining(),
    reasons: [],
  });
});

// ── Start ─────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3001;

/* Only listen when this file is run directly, not when required by tests. */
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`TicketGuard backend running on http://localhost:${PORT}`);
    console.log(`  GET  http://localhost:${PORT}/event`);
    console.log(`  POST http://localhost:${PORT}/book`);
  });
}

module.exports = app; // exported for supertest
