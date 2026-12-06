import { concerts } from "./data.mjs";
import { concertCard, esc, formatDate, money } from "./ui.mjs";

const sorts = {
  date: "Date · earliest first",
  "price-asc": "Price · low to high",
  "price-desc": "Price · high to low",
  popular: "Most popular",
};

const months = new Intl.DateTimeFormat("en", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function options(values, selected, label = (value) => value) {
  return values.map((value) => (
    `<option value="${esc(value)}"${value === selected ? " selected" : ""}>${esc(label(value))}</option>`
  )).join("");
}

export function renderConcerts(params = new URLSearchParams(), availableConcerts = concerts) {
  const q = params.get("q")?.trim() ?? "";
  const genre = params.get("genre") ?? "";
  const date = params.get("date") ?? "";
  const location = params.get("location") ?? "";
  const requestedSort = params.get("sort") ?? "date";
  const sort = Object.hasOwn(sorts, requestedSort) ? requestedSort : "date";
  const genres = [...new Set(availableConcerts.map((concert) => concert.genre))].sort();
  const dates = [...new Set(availableConcerts.map((concert) => concert.date.slice(0, 7)))].sort();
  const locations = [...new Set(availableConcerts.map((concert) => concert.location))].sort();
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const matching = availableConcerts.filter((concert) => {
    const searchable = [concert.name, concert.artist, concert.genre, concert.venue, concert.location]
      .join(" ").toLowerCase();
    return words.every((word) => searchable.includes(word))
      && (!genre || concert.genre === genre)
      && (!date || concert.date.startsWith(date))
      && (!location || concert.location === location);
  });
  matching.sort((first, second) => {
    if (sort === "price-asc") return first.price - second.price;
    if (sort === "price-desc") return second.price - first.price;
    if (sort === "popular") return Number(Boolean(second.popular)) - Number(Boolean(first.popular)) || first.date.localeCompare(second.date);
    return first.date.localeCompare(second.date);
  });
  const activeFilters = q || genre || date || location || sort !== "date";

  return `<div class="container catalog-page">
    <header class="catalog-heading">
      <p class="eyebrow">Live music</p>
      <h1>Concerts</h1>
    </header>
    <form class="catalog-filters" data-form="concert-filters" action="/concerts" method="get" role="search" aria-label="Filter concerts">
      <label class="catalog-search-field">
        <span>Search concerts</span>
        <input type="search" name="q" value="${esc(q)}" placeholder="Artist, event, or venue">
      </label>
      <label>
        <span>Genre</span>
        <select name="genre">
          <option value="">All genres</option>
          ${options(genres, genre)}
        </select>
      </label>
      <label>
        <span>Date</span>
        <select name="date">
          <option value="">Any month</option>
          ${options(dates, date, (value) => months.format(new Date(`${value}-01T12:00:00Z`)))}
        </select>
      </label>
      <label>
        <span>Location</span>
        <select name="location">
          <option value="">All cities</option>
          ${options(locations, location)}
        </select>
      </label>
      <label>
        <span>Sort by</span>
        <select name="sort">${options(Object.keys(sorts), sort, (value) => sorts[value])}</select>
      </label>
      <button class="button button-primary" type="submit">Search</button>
    </form>
    <div class="catalog-results-bar">
      <p role="status">${matching.length} ${matching.length === 1 ? "concert" : "concerts"}${q ? ` for <strong>“${esc(q)}”</strong>` : ""}</p>
      ${activeFilters ? '<a class="catalog-reset" href="/concerts">Clear filters</a>' : ""}
    </div>
    ${matching.length
      ? `<section class="catalog-grid" aria-label="Concert results">${matching.map((concert) => concertCard(concert)).join("")}</section>`
      : `<div class="empty-state catalog-empty">
          <h2>No concerts found</h2>
          <p>Try another artist, date, or location.</p>
          <a href="/concerts" class="button button-secondary">View all concerts</a>
        </div>`}
  </div>`;
}

function renderSeats(section, chosen, unavailableSeats) {
  const unavailable = new Set(section.unavailable ?? []);
  return section.rows.map((row, index) => {
    const rowLabel = String(row[0] ?? "").match(/^[a-z]+/i)?.[0] ?? index + 1;
    return `<div class="seat-row" role="group" aria-label="Row ${esc(rowLabel)}">
      <span class="seat-row-label" aria-hidden="true">${esc(rowLabel)}</span>
      ${row.map((seat) => {
        const blocked = unavailable.has(seat) || unavailableSeats.has(`${section.id}:${seat}`);
        const active = !blocked && chosen.includes(seat);
        return `<button type="button" class="seat${active ? " is-selected" : ""}" data-action="select-seat"
          data-section="${esc(section.id)}" data-seat="${esc(seat)}"
          aria-label="${esc(`${section.label} seat ${seat}${blocked ? ", unavailable" : ""}`)}"
          aria-pressed="${active}"${blocked ? " disabled" : ""}>${esc(seat)}</button>`;
      }).join("")}
    </div>`;
  }).join("");
}

export function renderConcert(concert, selection = {}, unavailableSeats = new Set()) {
  const sections = concert.sections ?? [];
  const section = sections.find(({ id }) => id === selection?.section) ?? sections[0];
  const chosen = selection?.section === section?.id ? (selection?.seats ?? []) : [];
  const soldOut = concert.available === 0;
  const total = (section?.price ?? concert.price) * chosen.length;
  const image = concert.image.startsWith("/") || concert.image.includes("://") ? concert.image : `/${concert.image}`;
  const selectedSeats = chosen.map((seat) => `<span>${esc(seat)}</span>`).join("");

  return `<div class="container concert-page">
    <nav aria-label="Breadcrumb" class="concert-breadcrumb">
      <a href="/concerts">Concerts</a>
      <span aria-hidden="true">/</span>
      <span aria-current="page">${esc(concert.name)}</span>
    </nav>
    <section class="concert-hero" aria-labelledby="concert-title">
      <img src="${esc(image)}" alt="" fetchpriority="high">
      <div class="concert-hero-content">
        <p class="eyebrow">${esc(concert.genre)}</p>
        <h1 id="concert-title">${esc(concert.name)}</h1>
        <p class="concert-artist">${esc(concert.artist)}</p>
        <div class="concert-facts">
          <div><span>Date</span><strong>${esc(formatDate(concert.date))}${concert.time ? ` · ${esc(concert.time)}` : ""}</strong></div>
          <div><span>Venue</span><strong>${esc(concert.venue)}, ${esc(concert.location)}</strong></div>
          <div><span>Tickets</span><strong>${soldOut ? "Sold out" : `From ${esc(money(concert.price))}`}</strong></div>
        </div>
      </div>
    </section>
    ${soldOut || !section ? `<section class="concert-unavailable empty-state">
      <h2>${soldOut ? "This concert is sold out" : "Seat selection is unavailable"}</h2>
      <a href="/concerts" class="button button-secondary">Browse other concerts</a>
    </section>` : `
    <section class="seat-booking" aria-labelledby="seat-booking-title">
      <div class="seat-picker">
        <h2 id="seat-booking-title" class="section-title">Choose your seats</h2>
        <div class="seat-sections" role="group" aria-label="Seating section">
          ${sections.map((item) => `<button class="seat-section" type="button" data-action="select-section"
            data-section="${esc(item.id)}" aria-pressed="${item.id === section.id}">
              <strong>${esc(item.label)}</strong><span>${esc(money(item.price))}</span>
            </button>`).join("")}
        </div>
        <div class="seat-diagram">
          <div class="seat-stage">Stage</div>
          <div class="seat-grid" aria-label="${esc(section.label)} seating map">
            ${renderSeats(section, chosen, unavailableSeats)}
          </div>
        </div>
        <div class="seat-legend" aria-label="Seat map legend">
          <span><i></i>Available</span>
          <span><i class="legend-selected"></i>Selected</span>
          <span><i class="legend-unavailable"></i>Unavailable</span>
        </div>
      </div>
      <aside class="seat-summary" aria-labelledby="seat-summary-title">
        <div class="seat-summary-top">
          <h2 id="seat-summary-title">Your tickets</h2>
          <p>${esc(concert.name)}</p>
        </div>
        <dl>
          <div><dt>Venue</dt><dd>${esc(concert.venue)}</dd></div>
          <div><dt>Section</dt><dd>${esc(section.label)}</dd></div>
          <div><dt>Selected seats</dt><dd class="seat-summary-seats">${selectedSeats || "Choose on the map"}</dd></div>
          <div><dt>Price per seat</dt><dd>${esc(money(section.price))}</dd></div>
        </dl>
        <div class="seat-summary-total">
          <span>Total · ${chosen.length} ${chosen.length === 1 ? "ticket" : "tickets"}</span>
          <strong>${esc(money(total))}</strong>
        </div>
        <button class="button button-primary" type="button" data-action="add-tickets" data-id="${esc(concert.id)}"${chosen.length ? "" : " disabled"}>Add to cart</button>
      </aside>
    </section>`}
    <section class="concert-about">
      <h2 class="section-title">About the concert</h2>
      <p>${esc(concert.description)}</p>
    </section>
  </div>`;
}
