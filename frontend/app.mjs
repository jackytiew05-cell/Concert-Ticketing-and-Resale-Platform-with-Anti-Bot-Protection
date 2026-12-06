import { bookingConfig } from "./config.mjs";
import { createLiveBookingApi, createMockBookingApi } from "./booking-api.mjs";

const mockMode = bookingConfig.mode === "mock";
const api = mockMode ? createMockBookingApi() : createLiveBookingApi(bookingConfig);

const eventName = document.querySelector("#event-name");
const stockCount = document.querySelector("#stock-count");
const stockLabel = document.querySelector("#stock-label");
const bookButton = document.querySelector("#book-button");
const bookLabel = document.querySelector("#book-label");
const refreshButton = document.querySelector("#refresh-button");
const scenario = document.querySelector("#mock-scenario");
const alert = document.querySelector("#alert");
const alertIcon = document.querySelector("#alert-icon");
const alertTitle = document.querySelector("#alert-title");
const alertDetail = document.querySelector("#alert-detail");
const alertReasons = document.querySelector("#alert-reasons");
const apiMode = document.querySelector("#api-mode");

const bookingAlerts = {
  booked: { icon: "✓", title: "Ticket booked" },
  cooldown: { icon: "!", title: "Booking on cooldown", detail: "Wait before trying again." },
  sold_out: { icon: "–", title: "Sold out", detail: "All tickets for this event have been booked." },
};

let remaining = null;
let pending = null;
let needsRefresh = false;

function showAlert(state, { title, icon = "•", detail = "" }, reasons = []) {
  alert.dataset.state = state;
  alertIcon.textContent = icon;
  alertTitle.textContent = title;
  alertDetail.textContent = detail;
  alertDetail.hidden = !detail;
  alertReasons.replaceChildren();
  for (const reason of reasons) {
    const item = document.createElement("li");
    item.textContent = reason;
    alertReasons.append(item);
  }
  alertReasons.hidden = reasons.length === 0;
}

function renderControls() {
  stockCount.textContent = remaining ?? "–";
  stockLabel.textContent = remaining === 1 ? "Ticket remaining" : "Tickets remaining";
  bookButton.disabled = pending !== null || !(remaining > 0) || needsRefresh;
  if (pending === "booking") {
    bookLabel.textContent = "Booking…";
  } else {
    bookLabel.textContent = remaining === 0 ? "Sold out" : "Book ticket";
  }
  refreshButton.disabled = pending !== null;
  refreshButton.textContent = pending === "loading" ? "Refreshing…" : "Refresh stock";
  scenario.disabled = pending !== null;
}

async function loadEvent() {
  if (pending) return;
  pending = "loading";
  renderControls();
  try {
    const event = await api.getEvent();
    eventName.textContent = event.name;
    remaining = event.remaining;
    needsRefresh = false;
    if (remaining === 0) {
      showAlert("sold_out", bookingAlerts.sold_out);
    } else {
      showAlert("idle", { title: "Ready to book" });
    }
  } catch {
    if (remaining === null) eventName.textContent = "Event unavailable";
    needsRefresh = true;
    showAlert("error", {
      icon: "!",
      title: "Could not load ticket availability",
      detail: "Select Refresh stock to try again.",
    });
  } finally {
    pending = null;
    renderControls();
  }
}

async function bookTicket() {
  if (bookButton.disabled) return;
  pending = "booking";
  renderControls();
  try {
    const result = await api.book(scenario.value);
    remaining = result.remaining;
    showAlert(result.status, bookingAlerts[result.status], result.reasons);
  } catch {
    needsRefresh = true;
    showAlert("error", {
      icon: "!",
      title: "Could not confirm booking",
      detail: "Refresh stock before attempting another booking.",
    });
  } finally {
    pending = null;
    renderControls();
  }
}

document.querySelector("#demo-controls").hidden = !mockMode;
apiMode.textContent = mockMode ? "Mock API" : "Live API";
apiMode.dataset.mode = mockMode ? "mock" : "live";
apiMode.hidden = false;
bookButton.addEventListener("click", bookTicket);
refreshButton.addEventListener("click", loadEvent);
void loadEvent();
