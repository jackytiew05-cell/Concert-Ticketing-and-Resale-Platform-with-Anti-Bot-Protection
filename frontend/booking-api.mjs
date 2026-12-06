const bookingStatuses = new Set(["booked", "cooldown", "sold_out"]);

function isStock(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

export function createLiveBookingApi({ apiBase, getBookPayload }) {
  const base = apiBase.replace(/\/+$/, "");

  return {
    async getEvent() {
      const response = await fetch(`${base}/event`, {
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
      if (!response.ok) {
        throw new Error(`Event request failed (HTTP ${response.status})`);
      }

      const data = await response.json();
      if (!data || typeof data.name !== "string" || !data.name.trim() || !isStock(data.remaining)) {
        throw new Error("Invalid event response");
      }
      return data;
    },

    async book() {
      const body = JSON.stringify(getBookPayload());
      const headers = { Accept: "application/json" };
      if (body !== undefined) {
        headers["Content-Type"] = "application/json";
      }

      const response = await fetch(`${base}/book`, { method: "POST", headers, body });
      const data = await response.json();
      if (
        !data ||
        !bookingStatuses.has(data.status) ||
        !isStock(data.remaining) ||
        !Array.isArray(data.reasons) ||
        !data.reasons.every((reason) => typeof reason === "string") ||
        (!response.ok && data.status === "booked")
      ) {
        throw new Error(`Invalid booking response (HTTP ${response.status})`);
      }
      return data;
    },
  };
}

export function createMockBookingApi() {
  const name = "Afterglow Live";
  let remaining = 5;

  return {
    async getEvent() {
      return { name, remaining };
    },

    async book(scenario) {
      if (remaining === 0) {
        return { status: "sold_out", remaining, reasons: [] };
      }
      if (scenario === "repeated") {
        return {
          status: "cooldown",
          remaining,
          reasons: ["Several booking attempts arrived in a short time."],
        };
      }
      // Normal and shared Wi-Fi scenarios both use a successful booking fixture.
      remaining -= 1;
      return { status: "booked", remaining, reasons: [] };
    },
  };
}
