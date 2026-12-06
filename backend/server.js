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
const frontendOrigins = new Set(["http://127.0.0.1:4173", "http://localhost:4173"]);

app.use((req, res, next) => {
  const origin = req.get("Origin");
  res.vary("Origin");
  res.set("Cache-Control", "no-store");
  if (frontendOrigins.has(origin)) {
    res.set("Access-Control-Allow-Origin", origin);
  }
  next();
});

app.options(["/event", "/book"], (_req, res) => {
  res.set("Access-Control-Allow-Methods", "GET, POST");
  res.set("Access-Control-Allow-Headers", "Content-Type");
  res.status(204).end();
});

app.use(express.json());
app.use((error, _req, res, next) => {
  if (error.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Request body must be valid JSON." });
  }
  return next(error);
});

// ── GET /event ────────────────────────────────────────────────────────────────
app.get("/event", (_req, res) => {
  res.json({ name: concert.name, remaining: getRemaining() });
});

// ── POST /book ────────────────────────────────────────────────────────────────
/**
 * Request body
 * {
 *   userId?: string | null  // demo user ID; omit or send null for anonymous
 * }
 */
app.post("/book", (req, res) => {
  const hasBody = req.get("Transfer-Encoding") || Number(req.get("Content-Length")) > 0;
  if (hasBody && !req.is("application/json")) {
    return res.status(415).json({ error: "Send the booking body as application/json." });
  }

  const body = req.body ?? {};
  const userId = body.userId ?? null;
  if (
    typeof body !== "object" ||
    Array.isArray(body) ||
    (userId !== null && (typeof userId !== "string" || !userId.trim()))
  ) {
    return res.status(400).json({
      error: "Expected a JSON object with an optional non-empty userId or null.",
    });
  }

  // Express uses the socket address when proxy trust is disabled.
  const assessment = assess(req.ip || "unknown", userId);
  if (
    !assessment ||
    (assessment.decision !== "allow" && assessment.decision !== "cooldown") ||
    !Array.isArray(assessment.reasons) ||
    assessment.reasons.some((reason) => typeof reason !== "string")
  ) {
    return res.status(503).json({ error: "Booking decision unavailable." });
  }

  if (assessment.decision === "cooldown") {
    return res.status(429).json({
      status: "cooldown",
      remaining: getRemaining(),
      reasons: assessment.reasons,
    });
  }

  // The stock check and decrement are synchronous inside reserveTicket().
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
