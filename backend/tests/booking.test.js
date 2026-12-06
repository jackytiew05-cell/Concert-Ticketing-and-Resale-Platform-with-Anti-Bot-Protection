/**
 * booking.test.js — targeted tests for Jacky's booking slice.
 *
 * Scenarios covered:
 *   1. Normal booking — succeeds, remaining decrements.
 *   2. Shared Wi-Fi — multiple distinct users on same IP are all allowed.
 *   3. Cooldown — same user books twice quickly; second attempt is slowed,
 *      stock does NOT change on the blocked attempt.
 *   4. Sold out — after 5 bookings, next attempt returns sold_out.
 *   5. IP burst guard — 10+ distinct fake accounts from one IP triggers cooldown.
 */

const request = require("supertest");
const app = require("../server");
const store = require("../store");
const { resetDetection, assess, recordBooking } = require("../detection");

beforeEach(() => {
  store.reset();
  resetDetection();
});

// ── helpers ───────────────────────────────────────────────────────────────────
function book(userId) {
  return request(app)
    .post("/book")
    .send({ userId });
}

// ─────────────────────────────────────────────────────────────────────────────
describe("GET /event", () => {
  test("returns concert name and full stock", async () => {
    const res = await request(app).get("/event");
    expect(res.status).toBe(200);
    expect(res.body.name).toBe("Signal in the Noise Live");
    expect(res.body.remaining).toBe(5);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("POST /book — normal booking", () => {
  test("books successfully and decrements remaining", async () => {
    const res = await book("user-1");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("booked");
    expect(res.body.remaining).toBe(4);
    expect(Array.isArray(res.body.reasons)).toBe(true);
  });

  test("GET /event reflects decremented stock after booking", async () => {
    await book("user-1");
    const res = await request(app).get("/event");
    expect(res.body.remaining).toBe(4);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("POST /book — shared Wi-Fi", () => {
  test("multiple distinct users on same IP are all allowed", async () => {
    // These requests share the same loopback address.
    const results = [];
    for (let i = 1; i <= 5; i++) {
      const res = await book(`wifi-user-${i}`);
      results.push(res.body.status);
    }
    // All 5 tickets booked; none should be cooldown
    expect(results.every((s) => s === "booked")).toBe(true);
  });

  test("distinct users under the IP burst limit are not cooled down", async () => {
    for (let i = 1; i <= 9; i++) {
      const res = await book(`fan-${i}`);
      // Each unique user should be allowed (stock permitting or sold_out, not cooldown)
      expect(res.body.status).not.toBe("cooldown");
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("POST /book — cooldown", () => {
  test("same user blocked on second immediate attempt", async () => {
    const first = await book("user-repeat");
    expect(first.body.status).toBe("booked");

    const second = await book("user-repeat");
    expect(second.status).toBe(429);
    expect(second.body.status).toBe("cooldown");
    expect(second.body.reasons.length).toBeGreaterThan(0);
  });

  test("stock does NOT change when cooldown is returned", async () => {
    await book("user-stock-check");
    const before = store.getRemaining();

    await book("user-stock-check"); // blocked
    const after = store.getRemaining();

    expect(after).toBe(before); // stock unchanged
  });

  test("cooldown response includes remaining count", async () => {
    await book("user-cd");
    const res = await book("user-cd");
    expect(typeof res.body.remaining).toBe("number");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("POST /book — sold out", () => {
  test("returns sold_out after all 5 tickets are taken", async () => {
    for (let i = 1; i <= 5; i++) {
      await book(`buyer-${i}`);
    }
    const res = await book("buyer-6");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("sold_out");
    expect(res.body.remaining).toBe(0);
  });

  test("sold_out does not change remaining below 0", async () => {
    for (let i = 1; i <= 5; i++) {
      await book(`b-${i}`);
    }
    await book("b-6");
    await book("b-7");
    expect(store.getRemaining()).toBe(0);
  });

  test("concurrent booking attempts reserve exactly five tickets", async () => {
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, index) => book(`concurrent-fan-${index}`)),
    );
    const booked = results.filter((res) => res.body.status === "booked");
    const soldOut = results.filter((res) => res.body.status === "sold_out");

    expect(booked.map((res) => res.body.remaining).sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4]);
    expect(soldOut.map((res) => res.body.remaining)).toEqual([0, 0, 0]);
    expect(store.getRemaining()).toBe(0);
  });
});

describe("Frontend booking requests", () => {
  test("allows the local frontend's JSON preflight and booking request", async () => {
    const origin = "http://127.0.0.1:4173";
    const preflight = await request(app)
      .options("/book")
      .set("Origin", origin)
      .set("Access-Control-Request-Method", "POST")
      .set("Access-Control-Request-Headers", "content-type");
    expect(preflight.status).toBe(204);
    expect(preflight.headers["access-control-allow-origin"]).toBe(origin);
    expect(preflight.headers["access-control-allow-methods"]).toMatch(/POST/);
    expect(preflight.headers["access-control-allow-headers"]).toMatch(/content-type/i);

    const response = await request(app).post("/book").set("Origin", origin).send({});
    expect(response.status).toBe(200);
    expect(response.headers["access-control-allow-origin"]).toBe(origin);
    expect(response.body).toEqual({ status: "booked", remaining: 4, reasons: [] });
  });

  test.each([[{ userId: 123 }], [{ userId: " " }], [[]]])(
    "rejects an invalid booking body %j without reserving stock",
    async (body) => {
      const response = await request(app).post("/book").send(body);
      expect(response.status).toBe(400);
      expect(store.getRemaining()).toBe(5);
    },
  );

  test("does not reserve stock for a non-JSON request body", async () => {
    const response = await request(app).post("/book").type("text").send("fan-1");
    expect(response.status).toBe(415);
    expect(store.getRemaining()).toBe(5);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe("detection — IP burst guard (unit)", () => {
  test("10 distinct accounts from same IP triggers cooldown on 11th", () => {
    const ip = "5.5.5.5";
    const now = Date.now();
    // simulate 10 allowed bookings recorded via assess + recordBooking
    for (let i = 0; i < 10; i++) {
      const result = assess(ip, `bot-user-${i}`, now + i);
      expect(result.decision).toBe("allow");
      recordBooking(`bot-user-${i}`, now + i);
    }
    // 11th distinct account from same IP — over limit
    const blocked = assess(ip, "bot-user-10", now + 10);
    expect(blocked.decision).toBe("cooldown");
    expect(blocked.reasons[0]).toMatch(/Too many booking attempts/);
  });
});
