import { concerts, drinks } from "./data.mjs";
import { renderConcert, renderConcerts } from "./catalog.mjs";
import { renderCommerce } from "./commerce.mjs";
import { isDemoStorageEvent, loadDemo, saveDemo, takenSeats } from "./demo-store.mjs";
import { concertCard, esc, formatDate, icon, money } from "./ui.mjs";

const navigation = [
  ["/", "Home"], ["/concerts", "Concerts"], ["/drinks", "Drinks"],
  ["/my-tickets", "My Tickets"], ["/resale", "Resale"],
];
const header = document.querySelector("#site-header");
const main = document.querySelector("#main-content");
const footer = document.querySelector("#site-footer");
const dialog = document.querySelector("#search-dialog");
const notice = document.querySelector("#notice");
const byId = new Map(concerts.map((concert) => [concert.id, concert]));
let state = loadDemo();
let menuOpen = false;
let noticeTimer;
let searchTimer;
const selections = new Map();

function brand() {
  return '<a class="brand" href="/" aria-label="TicketGuard home"><span class="brand-icon" aria-hidden="true"><i></i></span><span>Ticket<strong>Guard</strong></span></a>';
}

function currentPath() {
  return location.pathname.replace(/\/+$/, "") || "/";
}

function navLinks(path, links = navigation) {
  return links.map(([url, name]) => {
    const active = path === url || (url === "/concerts" && path.startsWith("/concerts/"));
    return `<a href="${url}"${active ? ' aria-current="page"' : ""}>${name}</a>`;
  }).join("");
}

function renderHeader(path) {
  const cartCount = state.cart.reduce((count, item) => count + item.quantity, 0);
  header.innerHTML = `<div class="container header-bar">
    ${brand()}
    <nav class="main-nav${menuOpen ? " is-open" : ""}" id="site-navigation" aria-label="Main navigation">
      ${navLinks(path)}
      <div class="mobile-auth">${state.profile ? '<a href="/login">My profile</a>' : '<a href="/login">Log in</a><a href="/register">Register</a>'}</div>
    </nav>
    <div class="header-actions">
      <button class="search-toggle" type="button" data-action="open-search" aria-label="Search concerts">${icon("search")}<span>Search</span></button>
      <a class="header-cart" href="/cart" aria-label="Shopping cart, ${cartCount} ${cartCount === 1 ? "item" : "items"}">${icon("cart")}<span>${cartCount}</span></a>
      <div class="desktop-auth">${state.profile ? '<a class="button button-secondary header-register" href="/login">My profile</a>' : '<a class="header-login" href="/login">Log in</a><a class="button button-secondary header-register" href="/register">Register</a>'}</div>
      <button class="menu-toggle" type="button" data-action="toggle-menu" aria-expanded="${menuOpen}" aria-controls="site-navigation" aria-label="${menuOpen ? "Close" : "Open"} menu">${icon(menuOpen ? "close" : "menu")}</button>
    </div>
  </div>`;
}

function availableCatalog() {
  return concerts.map((concert) => {
    const taken = takenSeats(state, concert.id);
    const available = concert.sections.reduce((count, section) => (
      count + section.rows.flat().filter((seat) => (
        !section.unavailable.includes(seat) && !taken.has(`${section.id}:${seat}`)
      )).length
    ), 0);
    return { ...concert, available };
  });
}

function sectionHeader(title, href, link) {
  return `<div class="section-heading"><h2 class="section-title">${title}</h2><a class="section-link" href="${href}">${link}</a></div>`;
}

function renderHome(events) {
  const hero = events[0];
  return `<div class="container home">
    <section class="home-hero" aria-labelledby="home-title">
      <img class="home-hero-image" src="${hero.image}" alt="" width="1536" height="1024" fetchpriority="high">
      <div class="home-hero-content">
        <p class="hero-kicker"><span aria-hidden="true"></span> ${hero.available ? "Tickets on sale" : "Sold out"}</p>
        <h1 id="home-title">Neon <span>After Hours</span></h1>
        <p class="hero-artist">${esc(hero.artist)}</p>
        <p class="hero-meta">${icon("calendar")}${formatDate(hero.date)}<span aria-hidden="true">·</span>${esc(hero.venue)}</p>
        <div class="hero-actions">
          <a class="button button-primary" href="/concerts/${hero.id}">${hero.available ? "Get tickets" : "Event details"}</a>
          <a class="button button-glass" href="/concerts">Browse concerts</a>
        </div>
      </div>
    </section>
    <section class="home-section">
      ${sectionHeader("Featured concerts", "/concerts", "View all concerts")}
      <div class="home-card-grid">${events.filter(({ featured }) => featured).map(concertCard).join("")}</div>
    </section>
    <section class="home-section">
      ${sectionHeader("Upcoming concerts", "/concerts?sort=date", "See calendar")}
      <div class="upcoming-list">
        ${events.slice(1).map((concert) => `<article class="upcoming-row">
          <img src="${concert.image}" alt="" width="96" height="64" loading="lazy">
          <div class="upcoming-name"><h3><a href="/concerts/${concert.id}">${esc(concert.name)}</a></h3><p>${esc(concert.artist)}</p></div>
          <p class="upcoming-date">${formatDate(concert.date)}</p>
          <p class="upcoming-venue">${esc(concert.venue)}<span>${esc(concert.location)}</span></p>
          <a class="button button-secondary" href="/concerts/${concert.id}">${concert.available ? money(concert.price) : "Sold out"}</a>
        </article>`).join("")}
      </div>
    </section>
    <section class="home-section">
      ${sectionHeader("Popular concerts", "/concerts?sort=popular", "Browse popular")}
      <div class="home-card-grid">${events.filter(({ popular }) => popular).map(concertCard).join("")}</div>
    </section>
    <section class="home-section">
      ${sectionHeader("Featured drinks", "/drinks", "View menu")}
      <div class="home-card-grid">
        ${drinks.filter(({ category }) => category !== "Food").map((drink) => `<article class="home-drink">
          <img src="${drink.image}" alt="" width="768" height="512" loading="lazy">
          <div class="home-drink-info"><h3>${esc(drink.name)}</h3><p>${esc(drink.description)}</p>
          <div><strong>${money(drink.price)}</strong><button class="button button-secondary" type="button" data-action="add-drink" data-id="${drink.id}" aria-label="Add ${esc(drink.name)} to cart">Add to cart</button></div></div>
        </article>`).join("")}
      </div>
    </section>
  </div>`;
}

function focusedControl() {
  const control = document.activeElement;
  if (control?.closest("[data-form='concert-filters']") && control.name) {
    const selection = control.type === "search" ? [control.selectionStart, control.selectionEnd] : null;
    return () => {
      const next = main.querySelector(`[data-form="concert-filters"] [name="${control.name}"]`);
      next?.focus({ preventScroll: true });
      if (selection) next?.setSelectionRange(...selection);
    };
  }
  if (control?.dataset.action) {
    const signature = JSON.stringify(control.dataset);
    return () => [...document.querySelectorAll("[data-action]")]
      .find((candidate) => JSON.stringify(candidate.dataset) === signature)?.focus({ preventScroll: true });
  }
  return () => {};
}

function render({ focusPage = false } = {}) {
  const restoreFocus = focusedControl();
  const path = currentPath();
  const events = availableCatalog();
  const event = events.find(({ id }) => path === `/concerts/${id}`);
  renderHeader(path);
  let page;
  if (path === "/") page = renderHome(events);
  else if (path === "/concerts") page = renderConcerts(new URLSearchParams(location.search), events);
  else if (event) page = renderConcert(event, selections.get(event.id), takenSeats(state, event.id));
  else page = renderCommerce(path + location.search, state);
  main.innerHTML = page ?? '<section class="container empty-state missing-page"><h1>Page not found</h1><a class="button button-primary" href="/concerts">Browse concerts</a></section>';
  document.title = path === "/" ? "TicketGuard | Concerts and tickets" : `${main.querySelector("h1")?.textContent ?? "Tickets"} | TicketGuard`;
  if (focusPage) main.focus({ preventScroll: true });
  else restoreFocus();
}

function navigate(destination, { replace = false, keepScroll = false } = {}) {
  const url = new URL(destination, location.href);
  const unchanged = url.href === location.href;
  if (!unchanged) history[replace ? "replaceState" : "pushState"](null, "", url);
  menuOpen = false;
  if (dialog.open) dialog.close();
  render({ focusPage: !keepScroll });
  if (!keepScroll) window.scrollTo(0, 0);
}

function showNotice(message) {
  clearTimeout(noticeTimer);
  notice.textContent = message;
  notice.hidden = false;
  noticeTimer = setTimeout(() => { notice.hidden = true; }, 3500);
}

function commitDemo(message, destination) {
  saveDemo(state);
  if (destination) navigate(destination);
  else render();
  showNotice(message);
}

function openSearch() {
  dialog.innerHTML = `<div class="dialog-content">
    <div class="dialog-heading"><h2 id="search-dialog-title">Search concerts</h2><button type="button" class="dialog-close" data-action="close-search" aria-label="Close search">${icon("close")}</button></div>
    <form data-form="global-search" action="/concerts" method="get" class="dialog-search">
      <label class="sr-only" for="global-query">Artist, event, or venue</label>
      <input id="global-query" name="q" type="search" placeholder="Artist, event, or venue" autofocus>
      <button class="button button-primary" type="submit">Search</button>
    </form>
  </div>`;
  if (!dialog.open) dialog.showModal();
  dialog.querySelector("input").focus();
}

function canSelect(concert, section, seat) {
  return section.rows.some((row) => row.includes(seat))
    && !section.unavailable.includes(seat)
    && !takenSeats(state, concert.id).has(`${section.id}:${seat}`);
}

function changeSeats({ action, section: sectionId, seat }) {
  const concert = byId.get(currentPath().slice("/concerts/".length));
  const section = concert?.sections.find(({ id }) => id === sectionId);
  if (!section) return;
  const previous = selections.get(concert.id);
  const chosen = previous?.section === sectionId ? previous.seats : [];
  if (action === "select-section") selections.set(concert.id, { section: sectionId, seats: chosen });
  else if (canSelect(concert, section, seat)) {
    const seats = chosen.includes(seat) ? chosen.filter((item) => item !== seat) : [...chosen, seat];
    selections.set(concert.id, { section: sectionId, seats });
  }
  render();
}

function addTickets(concertId) {
  const concert = byId.get(concertId);
  const chosen = selections.get(concertId);
  const section = concert?.sections.find(({ id }) => id === chosen?.section);
  if (!section || !chosen.seats.length) return;
  const seats = chosen.seats.filter((seat) => canSelect(concert, section, seat));
  if (seats.length !== chosen.seats.length) {
    selections.set(concertId, { section: section.id, seats });
    render();
    return showNotice("Some seats are unavailable. Review your selection.");
  }
  state.cart.push(...seats.map((seat) => {
    const match = /^([A-Z]+)(\d+)$/.exec(seat);
    const displaySeat = match ? `${section.label} · Row ${match[1]} · Seat ${match[2]}` : `${section.label} · Seat ${seat}`;
    return {
      id: `ticket:${concertId}:${section.id}:${seat}`, kind: "ticket", concertId,
      label: concert.name, detail: `${concert.venue} · ${displaySeat}`, seat: displaySeat,
      seatKey: `${section.id}:${seat}`, price: section.price, quantity: 1, image: concert.image,
    };
  }));
  selections.delete(concertId);
  commitDemo(`${seats.length} ${seats.length === 1 ? "ticket" : "tickets"} added to your cart.`, "/cart");
}

function addDrink(id) {
  const drink = drinks.find((item) => item.id === id);
  if (!drink) return;
  const entry = state.cart.find((item) => item.kind === "drink" && item.productId === id);
  if (entry) entry.quantity += 1;
  else state.cart.push({
    id: `drink:${id}`, kind: "drink", productId: id, label: drink.name,
    detail: drink.category, price: drink.price, quantity: 1, image: drink.image,
  });
  commitDemo(`${drink.name} added to your cart.`);
}

function updateCart(id, action) {
  const entry = state.cart.find((item) => item.id === id);
  if (!entry || (action !== "remove-item" && entry.kind !== "drink")) return;
  if (action === "remove-item" || (action === "cart-minus" && entry.quantity === 1)) {
    state.cart = state.cart.filter((item) => item.id !== id);
  } else entry.quantity += action === "cart-plus" ? 1 : -1;
  commitDemo("Cart updated.");
}

function addListing(id) {
  const listing = state.listings.find((item) => item.id === id);
  if (!listing || listing.owner === "self" || state.cart.some((item) => item.listingId === id)) return;
  state.cart.push({
    id: `resale:${id}`, kind: "resale", listingId: id, concertId: listing.concertId,
    label: listing.event, detail: `${listing.venue} · ${listing.seat}`,
    seat: listing.seat, seatKey: listing.seatKey, price: listing.price, quantity: 1, image: listing.image,
  });
  commitDemo("Resale ticket added to your cart.");
}

function cancelListing(id) {
  const listing = state.listings.find((item) => item.id === id && item.owner === "self");
  if (!listing) return;
  const ticket = state.tickets.find((item) => item.id === listing.ticketId);
  if (ticket) ticket.status = "confirmed";
  state.listings = state.listings.filter((item) => item.id !== id);
  commitDemo("Resale listing cancelled.");
}

function listTicket(form) {
  const ticket = state.tickets.find(({ id, status }) => id === form.get("ticketId") && status === "confirmed");
  const price = Number(form.get("price"));
  if (!ticket || !Number.isFinite(price) || price < 1) return showNotice("Enter a valid price for this ticket.");
  const concert = byId.get(ticket.concertId);
  ticket.status = "listed";
  state.listings.push({ ...ticket, id: `listing:${ticket.id}`, owner: "self", ticketId: ticket.id, price, image: concert.image });
  commitDemo("Your ticket is listed for resale.", "/resale");
}

function reference(prefix) {
  return `${prefix}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
}

function finishCheckout(form) {
  if (!state.cart.length || !String(form.get("name") ?? "").trim()) {
    return showNotice("Enter a name and check that your cart has items.");
  }
  const seats = state.cart.filter(({ kind }) => kind !== "drink");
  const products = state.cart.filter(({ kind }) => kind === "drink");
  if (seats.some(({ listingId }) => listingId && !state.listings.some(({ id }) => id === listingId))) {
    return showNotice("A resale ticket is no longer available. Please review your cart.");
  }
  const tickets = seats.map((item) => {
    const concert = byId.get(item.concertId);
    return {
      id: reference("TG"), concertId: item.concertId, event: concert.name, venue: concert.venue,
      date: concert.date, seat: item.seat, seatKey: item.seatKey, price: item.price, status: "confirmed",
    };
  });
  const acquiredListings = new Set(seats.map(({ listingId }) => listingId).filter(Boolean));
  state.tickets.push(...tickets);
  state.listings = state.listings.filter(({ id }) => !acquiredListings.has(id));
  state.order = {
    id: reference("ORDER"), tickets: tickets.length,
    drinks: products.reduce((sum, item) => sum + item.quantity, 0),
    total: state.cart.reduce((sum, item) => sum + item.price * item.quantity, 0),
    seats: tickets.map(({ event, venue, seat }) => ({ event, venue, seat })),
    pickup: products.length ? String(form.get("pickup") ?? "") : "",
  };
  state.cart = [];
  commitDemo("Demo booking confirmed.", "/checkout");
}

function login(form, register) {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  let profile = state.profiles.find((user) => user.email === email);
  if (register) {
    const name = String(form.get("name") ?? "").trim();
    if (!name) return showNotice("Enter your name to create a demo profile.");
    if (profile) return showNotice("A demo profile already uses that email. Log in to continue.");
    profile = { name, email };
    state.profiles.push(profile);
  }
  if (!profile) return showNotice("Use fan@example.com or register a demo profile first.");
  state.profile = profile;
  commitDemo(`Signed in as ${profile.name}.`, "/login");
}

function submitFilter(form, replace = false) {
  clearTimeout(searchTimer);
  const params = new URLSearchParams();
  for (const [key, value] of new FormData(form)) {
    const trimmed = String(value).trim();
    if (trimmed && !(key === "sort" && trimmed === "date")) params.set(key, trimmed);
  }
  const query = params.toString();
  navigate(`/concerts${query ? "?" + query : ""}`, { replace, keepScroll: currentPath() === "/concerts" && !dialog.open });
}

document.addEventListener("click", (event) => {
  const target = event.target.closest("a[href], button[data-action]");
  if (!target) return;
  if (target instanceof HTMLAnchorElement) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || target.target || target.download) return;
    const url = new URL(target.href);
    if (url.origin !== location.origin || (!target.getAttribute("href")?.startsWith("/"))) return;
    event.preventDefault();
    navigate(url);
    return;
  }
  const { action, id } = target.dataset;
  switch (action) {
    case "toggle-menu": menuOpen = !menuOpen; render(); break;
    case "open-search": openSearch(); break;
    case "close-search": dialog.close(); break;
    case "select-section":
    case "select-seat": changeSeats(target.dataset); break;
    case "add-tickets": addTickets(id); break;
    case "add-drink": addDrink(id); break;
    case "cart-minus":
    case "cart-plus":
    case "remove-item": updateCart(id, action); break;
    case "buy-listing": addListing(id); break;
    case "cancel-listing": cancelListing(id); break;
    case "sign-out": state.profile = null; commitDemo("Signed out of your demo profile."); break;
  }
});

document.addEventListener("submit", (event) => {
  const form = event.target;
  const kind = form.dataset.form;
  if (!kind) return;
  event.preventDefault();
  if (kind === "concert-filters" || kind === "global-search") return submitFilter(form);
  const values = new FormData(form);
  if (kind === "checkout") finishCheckout(values);
  else if (kind === "resale-price") listTicket(values);
  else if (kind === "register" || kind === "login") login(values, kind === "register");
});

main.addEventListener("change", (event) => {
  if (event.target.matches("[data-form='concert-filters'] select")) submitFilter(event.target.form);
});
main.addEventListener("input", (event) => {
  if (!event.target.matches("[data-form='concert-filters'] input[type='search']")) return;
  clearTimeout(searchTimer);
  const form = event.target.form;
  searchTimer = setTimeout(() => { if (form.isConnected) submitFilter(form, true); }, 250);
});

window.addEventListener("popstate", () => { menuOpen = false; render(); });
window.addEventListener("storage", (event) => {
  if (isDemoStorageEvent(event)) {
    state = loadDemo();
    render();
  }
});

footer.innerHTML = `<div class="container footer-inner">
  <div>${brand()}<p>Concert tickets and venue refreshments.</p></div>
  <nav aria-label="Footer navigation">${navLinks("", navigation.slice(1))}</nav>
  <p class="footer-demo">Demo catalogue · Prices in MYR</p>
</div>`;

render();
