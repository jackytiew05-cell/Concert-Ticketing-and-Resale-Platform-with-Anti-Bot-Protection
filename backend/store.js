/**
 * store.js — in-memory state for the seeded concert and ticket stock.
 *
 * A single source of truth so both the route handlers and tests share
 * the same object without file I/O.  Call reset() between tests.
 */

const concert = {
  name: "Signal in the Noise Live",
  totalTickets: 5,
};

let remaining = concert.totalTickets;

/** Attempt to reserve one ticket.  Returns true on success, false if sold out. */
function reserveTicket() {
  if (remaining <= 0) return false;
  remaining -= 1;
  return true;
}

/** Current available count. */
function getRemaining() {
  return remaining;
}

/** Reset to full stock — used by tests. */
function reset() {
  remaining = concert.totalTickets;
}

module.exports = { concert, reserveTicket, getRemaining, reset };
