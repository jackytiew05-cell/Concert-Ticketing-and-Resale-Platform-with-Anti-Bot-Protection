export function esc(value = "") {
  const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(value ?? "").replace(/[&<>"']/g, (character) => entities[character]);
}

const currency = new Intl.NumberFormat("en-MY", { maximumFractionDigits: 2 });
const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});

export function money(amount) {
  return "RM " + currency.format(amount);
}

export function formatDate(date) {
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime()) ? "" : dateFormat.format(parsed);
}

const icons = {
  search: ["i-search", ""], cart: ["i-cart", ""], menu: ["i-menu", ""], pin: ["i-pin", ""],
  calendar: ["i-calendar", ""], close: ["", "×"], ticket: ["", "▰"], check: ["", "✓"],
  drink: ["", "◈"], plus: ["", "+"], minus: ["", "−"], user: ["", "◉"],
};

export function icon(name) {
  const [className, symbol] = icons[name] ?? ["", ""];
  return `<span aria-hidden="true" class="icon ${className}">${symbol}</span>`;
}

export function concertCard(concert) {
  const status = concert.available === 0 ? "Sold out" : concert.available <= 12 ? "Limited seats" : "On sale";
  return `<article class="concert-card">
    <a class="card-media" href="/concerts/${esc(concert.id)}" aria-label="View ${esc(concert.name)}">
      <img src="${esc(concert.image)}" alt="" width="768" height="512" loading="lazy">
      <span class="card-genre">${esc(concert.genre)}</span>
    </a>
    <div class="card-content">
      <p class="card-date">${esc(formatDate(concert.date))} · ${esc(concert.location)}</p>
      <h3><a href="/concerts/${esc(concert.id)}">${esc(concert.name)}</a></h3>
      <p class="card-artist">${esc(concert.artist)} · ${esc(concert.venue)}</p>
      <div class="card-foot">
        <span class="card-price">From <strong>${money(concert.price)}</strong></span>
        <span class="card-status${concert.available === 0 ? " is-sold" : ""}">${status}</span>
      </div>
    </div>
  </article>`;
}
