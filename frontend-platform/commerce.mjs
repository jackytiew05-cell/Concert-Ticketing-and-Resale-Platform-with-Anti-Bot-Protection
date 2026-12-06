import { concerts, drinks } from "./data.mjs";
import { esc, formatDate, money } from "./ui.mjs";

function image(src, className = "") {
  return src ? `<img class="${className}" src="${esc(src)}" alt="" loading="lazy">` : "";
}

function pageHeader(title, detail) {
  return `
    <header class="commerce-page-head">
      <h1>${title}</h1>
      <p>${detail}</p>
    </header>`;
}

function emptyState(title, text, href, label) {
  return `
    <section class="commerce-empty">
      <h2>${title}</h2>
      <p>${text}</p>
      <a class="button button-primary" href="${href}">${label}</a>
    </section>`;
}

function cartTotal(cart) {
  return cart.reduce((total, item) => total + item.price * item.quantity, 0);
}

function cartCounts(cart) {
  return cart.reduce((counts, item) => {
    if (item.kind === "drink") counts.drinks += item.quantity;
    else counts.tickets += item.quantity;
    return counts;
  }, { tickets: 0, drinks: 0 });
}

function countLabel(tickets, drinksCount) {
  return [
    tickets ? `${tickets} ${tickets === 1 ? "ticket" : "tickets"}` : "",
    drinksCount ? `${drinksCount} ${drinksCount === 1 ? "refreshment" : "refreshments"}` : "",
  ].filter(Boolean).join(" · ");
}

function drinksPage(search) {
  const categories = [...new Set(drinks.map((drink) => drink.category))];
  const category = search.get("category");
  const activeCategory = categories.includes(category) ? category : null;
  const items = activeCategory ? drinks.filter((drink) => drink.category === activeCategory) : drinks;

  return `
    <div class="commerce-page">
      ${pageHeader("Drinks & food", "Pre-order refreshments and pick them up at the venue.")}
      <nav class="commerce-filters" aria-label="Drink categories">
        <a href="/drinks"${activeCategory === null ? ' aria-current="page"' : ""}>All items</a>
        ${categories.map((item) => `<a href="/drinks?category=${encodeURIComponent(item)}"${item === activeCategory ? ' aria-current="page"' : ""}>${esc(item)}</a>`).join("")}
      </nav>
      <div class="commerce-product-grid">
        ${items.map((drink) => `
          <article class="commerce-product">
            <div class="commerce-product-art">${image(drink.image)}</div>
            <div class="commerce-product-info">
              <p class="commerce-meta">${esc(drink.category)}</p>
              <h2>${esc(drink.name)}</h2>
              <p class="commerce-product-desc">${esc(drink.description)}</p>
              <div class="commerce-product-action">
                <span class="commerce-price">${money(drink.price)}</span>
                <button type="button" class="button button-secondary" data-action="add-drink" data-id="${esc(drink.id)}" aria-label="Add ${esc(drink.name)} to cart">Add to cart</button>
              </div>
            </div>
          </article>`).join("")}
      </div>
    </div>`;
}

function cartPage(cart) {
  const counts = cartCounts(cart);
  return `
    <div class="commerce-page">
      ${pageHeader("Your cart", cart.length ? countLabel(counts.tickets, counts.drinks) : "Tickets and drinks you add will appear here.")}
      ${cart.length ? `
        <div class="commerce-two-col">
          <section class="commerce-panel commerce-basket" aria-label="Cart items">
            <ul class="commerce-item-list">
              ${cart.map(cartRow).join("")}
            </ul>
            <div class="commerce-more">
              <a href="/concerts">Browse concerts</a>
              <a href="/drinks">Browse drinks</a>
            </div>
          </section>
          ${orderSummary(cart, '<a class="button button-primary commerce-full" href="/checkout">Continue to checkout</a>')}
        </div>` : emptyState("Your cart is empty", "Find a show and pick your spot to get started.", "/concerts", "Explore concerts")}
    </div>`;
}

function cartRow(item) {
  const increment = `data-id="${esc(item.id)}"`;
  return `
    <li class="commerce-cart-row">
      <div class="commerce-line-art">${image(item.image)}</div>
      <div class="commerce-item-info">
        <h2>${esc(item.label)}</h2>
        ${item.detail ? `<p>${esc(item.detail)}</p>` : ""}
        <button type="button" class="commerce-text-button" data-action="remove-item" ${increment} aria-label="Remove ${esc(item.label)}">Remove</button>
      </div>
      <div class="commerce-line-cost">
        <strong>${money(item.price * item.quantity)}</strong>
        ${item.kind === "drink" ? `
          <div class="commerce-stepper" role="group" aria-label="Quantity of ${esc(item.label)}">
            <button type="button" data-action="cart-minus" ${increment} aria-label="Decrease quantity">−</button>
            <output aria-label="Quantity">${item.quantity}</output>
            <button type="button" data-action="cart-plus" ${increment} aria-label="Increase quantity">+</button>
          </div>` : `<span class="commerce-meta">${item.quantity} ${item.quantity === 1 ? "ticket" : "tickets"}</span>`}
      </div>
    </li>`;
}

function orderSummary(cart, action = "") {
  const counts = cartCounts(cart);
  return `
    <aside class="commerce-panel commerce-summary" aria-label="Order summary">
      <h2>Order summary</h2>
      <p>${countLabel(counts.tickets, counts.drinks)}</p>
      <dl>
        ${cart.map((item) => `
          <div>
            <dt>${esc(item.label)}${item.quantity > 1 ? ` × ${item.quantity}` : ""}</dt>
            <dd>${money(item.price * item.quantity)}</dd>
          </div>`).join("")}
        <div class="commerce-total"><dt>Total</dt><dd>${money(cartTotal(cart))}</dd></div>
      </dl>
      ${action}
    </aside>`;
}

function confirmation(order) {
  const { id, tickets, drinks: drinksCount, total, pickup, seats = [] } = order;
  return `
    <section class="commerce-empty commerce-confirmation">
      <span class="commerce-confirmation-mark" aria-hidden="true">✓</span>
      <h1>Booking confirmed</h1>
      <p>Order ${esc(id)} · ${countLabel(tickets, drinksCount)} · ${money(total)}</p>
      ${seats.length ? `
        <section class="commerce-confirmation-seats" aria-labelledby="confirmed-seats-title">
          <h2 id="confirmed-seats-title">Your seats</h2>
          <ul>
            ${seats.map(({ event, venue, seat }) => `
              <li>
                <div><strong>${esc(event)}</strong><span>${esc(venue)}</span></div>
                <span class="commerce-seat-label">${esc(seat)}</span>
              </li>`).join("")}
          </ul>
        </section>` : ""}
      ${drinksCount && pickup ? `<p>Pickup at ${esc(pickup)} before the show.</p>` : ""}
      <div class="commerce-actions">
        ${tickets ? '<a class="button button-primary" href="/my-tickets">View my tickets</a>' : ""}
        <a class="button ${tickets ? "button-secondary" : "button-primary"}" href="/concerts">Browse concerts</a>
      </div>
    </section>`;
}

function checkoutPage({ cart, profile, order }) {
  if (!cart.length && order) return `<div class="commerce-page">${confirmation(order)}</div>`;
  const counts = cartCounts(cart);
  const cartEvents = concerts.filter((concert) => cart.some((item) => item.concertId === concert.id));
  const pickupEvents = cartEvents.length ? cartEvents : concerts;
  return `
    <div class="commerce-page">
      ${pageHeader("Checkout", "Review your order and confirm your demo booking.")}
      ${cart.length ? `
        <div class="commerce-two-col">
          <form class="commerce-panel commerce-form" data-form="checkout">
            <h2>Contact details</h2>
            <div class="commerce-field">
              <label for="checkout-name">Full name</label>
              <input id="checkout-name" name="name" type="text" autocomplete="name" maxlength="80" value="${esc(profile?.name ?? "")}" placeholder="Jamie Tan" required>
            </div>
            <div class="commerce-field">
              <label for="checkout-email">Email address</label>
              <input id="checkout-email" name="email" type="email" maxlength="254" autocomplete="email" value="${esc(profile?.email ?? "")}" placeholder="jamie@example.com" required>
            </div>
            ${counts.drinks ? `
              <div class="commerce-field">
                <label for="checkout-pickup">Venue pickup</label>
                <select id="checkout-pickup" name="pickup" required>
                  ${pickupEvents.map((concert) => `<option value="${esc(concert.venue)}">${esc(concert.name)} · ${esc(concert.venue)}</option>`).join("")}
                </select>
              </div>` : ""}
            <p class="commerce-form-note">This is a simulated order. No payment is collected.</p>
            <div class="commerce-actions">
              <button type="submit" class="button button-primary">Confirm booking</button>
              <a href="/cart" class="button button-secondary">Back to cart</a>
            </div>
          </form>
          ${orderSummary(cart)}
        </div>` : emptyState("Your cart is empty", "Add tickets or drinks to checkout.", "/concerts", "Explore concerts")}
    </div>`;
}

function ticketCard(ticket, listings) {
  const concert = concerts.find((item) => item.id === ticket.concertId);
  const listing = listings.find((item) => item.ticketId === ticket.id);
  const isListed = ticket.status === "listed";
  return `
    <article class="commerce-ticket">
      <div class="commerce-ticket-art">${image(concert?.image)}</div>
      <div class="commerce-ticket-body">
        <div class="commerce-ticket-heading">
          <h2>${concert ? `<a href="/concerts/${encodeURIComponent(concert.id)}">${esc(ticket.event)}</a>` : esc(ticket.event)}</h2>
          <span class="commerce-ticket-status${isListed ? " commerce-ticket-listed" : ""}">${isListed ? "Listed for resale" : "Confirmed"}</span>
        </div>
        <p class="commerce-meta">${esc(ticket.venue)}${ticket.date ? ` · ${esc(formatDate(ticket.date))}` : ""}</p>
        <dl class="commerce-ticket-details">
          ${ticket.seat ? `<div><dt>Seat</dt><dd>${esc(ticket.seat)}</dd></div>` : ""}
          <div><dt>Ticket reference</dt><dd>${esc(ticket.id)}</dd></div>
        </dl>
        ${isListed ? (listing ? `<button type="button" class="button button-secondary" data-action="cancel-listing" data-id="${esc(listing.id)}">Cancel listing</button>` : '<a href="/resale" class="button button-secondary">View resale</a>') : `
          <details class="commerce-list-ticket">
            <summary>List for resale</summary>
            <form class="commerce-resale-form" data-form="resale-price">
              <input type="hidden" name="ticketId" value="${esc(ticket.id)}">
              <div class="commerce-field">
                <label for="resale-${esc(ticket.id)}">Listing price (MYR)</label>
                <input id="resale-${esc(ticket.id)}" name="price" type="number" min="1" step="0.01" value="${esc(ticket.price)}" inputmode="decimal" required>
              </div>
              <button type="submit" class="button button-primary">Publish listing</button>
            </form>
          </details>`}
      </div>
    </article>`;
}

function ticketsPage({ tickets, listings, order }) {
  return `
    <div class="commerce-page">
      ${pageHeader("My tickets", tickets.length ? "Find your booking details and seat assignments here." : "Your confirmed concert bookings appear here.")}
      ${order ? `<p class="commerce-order-banner">Last order ${esc(order.id)} · ${countLabel(order.tickets, order.drinks)}</p>` : ""}
      ${tickets.length ? `<div class="commerce-ticket-grid">${tickets.map((ticket) => ticketCard(ticket, listings)).join("")}</div>` : emptyState("No tickets yet", "Book a concert to see your seat details here.", "/concerts", "Explore concerts")}
    </div>`;
}

function listingCard(listing, cart) {
  const concert = concerts.find((item) => item.id === listing.concertId);
  const inCart = cart.some((item) => item.kind === "resale" && [item.productId, item.listingId, item.id].includes(listing.id));
  return `
    <article class="commerce-product commerce-listing">
      <div class="commerce-product-art">${image(listing.image ?? concert?.image)}</div>
      <div class="commerce-product-info">
        <h2>${concert ? `<a href="/concerts/${encodeURIComponent(concert.id)}">${esc(listing.event)}</a>` : esc(listing.event)}</h2>
        <p class="commerce-meta">${esc(listing.venue)}${listing.date ? ` · ${esc(formatDate(listing.date))}` : ""}</p>
        ${listing.seat ? `<p class="commerce-listing-seat">Seat ${esc(listing.seat)}</p>` : ""}
        <div class="commerce-product-action">
          <span class="commerce-price">${money(listing.price)}</span>
          ${listing.owner === "self" ? `<button type="button" class="button button-secondary" data-action="cancel-listing" data-id="${esc(listing.id)}">Cancel listing</button>` : inCart ? '<a class="button button-secondary" href="/cart">View cart</a>' : `<button type="button" class="button button-primary" data-action="buy-listing" data-id="${esc(listing.id)}">Add to cart</button>`}
        </div>
      </div>
    </article>`;
}

function resalePage({ listings, cart }) {
  return `
    <div class="commerce-page">
      ${pageHeader("Ticket resale", "Find a ticket listed by another fan.")}
      <a href="/my-tickets" class="button button-secondary commerce-sell-link">Sell a ticket</a>
      ${listings.length ? `<div class="commerce-product-grid">${listings.map((listing) => listingCard(listing, cart)).join("")}</div>` : emptyState("No tickets listed", "Browse concerts for available seats.", "/concerts", "Explore concerts")}
    </div>`;
}

function profilePage(profile, isRegister) {
  const title = isRegister ? "Create your account" : "Log in";
  return `
    <div class="commerce-page commerce-profile-page">
      ${profile ? `
        <section class="commerce-panel commerce-profile-panel">
          <h1>Your profile</h1>
          <p>Signed in as <strong>${esc(profile.name || profile.email)}</strong>.</p>
          <div class="commerce-actions">
            <a class="button button-primary" href="/my-tickets">My tickets</a>
            <button type="button" class="button button-secondary" data-action="sign-out">Sign out</button>
          </div>
        </section>` : `
        <form class="commerce-panel commerce-form commerce-profile-panel" data-form="${isRegister ? "register" : "login"}">
          <h1>${title}</h1>
          <p>Use a demo email address to continue.</p>
          ${isRegister ? `
            <div class="commerce-field">
              <label for="profile-name">Full name</label>
              <input id="profile-name" name="name" type="text" maxlength="80" autocomplete="name" required>
            </div>` : ""}
          <div class="commerce-field">
            <label for="profile-email">Email address</label>
            <input id="profile-email" name="email" type="email" maxlength="254" autocomplete="email" placeholder="fan@example.com" required>
          </div>
          <button type="submit" class="button button-primary commerce-full">${isRegister ? "Create account" : "Log in"}</button>
          <p class="commerce-profile-alt">${isRegister ? 'Already have a demo profile? <a href="/login">Log in</a>' : 'New to TicketGuard? <a href="/register">Create an account</a>'}</p>
        </form>`}
    </div>`;
}

export function renderCommerce(path, state) {
  const url = new URL(path, "https://ticketguard.test");
  const search = url.search ? url.searchParams : new URLSearchParams(globalThis.location?.search ?? "");
  switch (url.pathname) {
    case "/drinks": return drinksPage(search);
    case "/cart": return cartPage(state.cart);
    case "/checkout": return checkoutPage(state);
    case "/my-tickets": return ticketsPage(state);
    case "/resale": return resalePage(state);
    case "/login": return profilePage(state.profile, false);
    case "/register": return profilePage(state.profile, true);
    default: return null;
  }
}
