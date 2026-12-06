import { defaultListings } from "./data.mjs";

const key = "ticketguard-platform-demo-v1";

function initialState() {
  return {
    cart: [], tickets: [], listings: structuredClone(defaultListings),
    profile: null, profiles: [{ name: "Jamie Tan", email: "fan@example.com" }], order: null,
  };
}

export function loadDemo() {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved && ["cart", "tickets", "listings", "profiles"].every((field) => Array.isArray(saved[field]))) {
      return saved;
    }
  } catch {
    // Start with the fixtures when browser storage is unavailable.
  }
  return initialState();
}

export function saveDemo(state) {
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // The current page can still use the demo state in memory.
  }
}

export function isDemoStorageEvent(event) {
  return event.key === key;
}

export function takenSeats(state, concertId) {
  return new Set([...state.cart, ...state.tickets]
    .filter((entry) => entry.concertId === concertId && entry.seatKey)
    .map((entry) => entry.seatKey));
}
