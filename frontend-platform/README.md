# TicketGuard frontend preview

A buildless frontend for a concert booking and venue refreshments demo. Artists, events, prices, seats, accounts, and orders are fictional.

## Preview

Run from this directory with Node.js 18 or later:

```sh
node preview.mjs
```

Open [TicketGuard on localhost](http://127.0.0.1:4180/). An alternate port can be supplied as the first argument. The preview serves the frontend files and supports opening routes such as `/concerts/neon-after-hours` directly.

## Demo flow

1. Open **Concerts** and try a search, genre, month, location, or price sort.
2. Open **Neon After Hours**, choose a section and an available seat, and add it to the cart.
3. Add a drink, continue to checkout, and confirm the demo order. The confirmation shows the venue and seats. **My Tickets** keeps the seat and ticket reference.
4. List one of your demo tickets for resale, open **Resale**, and cancel the listing or try a separate sample listing.
5. To try login, use `fan@example.com` or register a demo profile. Account and checkout screens use browser-local demo data.

There are no payment fields. Demo data stays in this browser. Use a fresh browser profile or private window for a clean demo.

## Frontend structure

- `data.mjs` holds the catalog, seating, menu, and sample resale fixtures.
- `demo-store.mjs` handles reading and writing browser-local demo state.
- `app.mjs` handles route transitions and interactions. `catalog.mjs` and `commerce.mjs` render their respective pages.
- `preview.mjs` serves static files with a history fallback.

A future backend can provide catalog and seat availability, authenticated accounts, and order and resale confirmations. Those service calls can replace fixture reads and browser-state updates while retaining the page routes and views.

## Artwork

The built-in image generation tool created the fictional concert and menu photography under `assets/`. The prompt set specified a dark violet arena banner with left-side text space for `neon.webp`, four distinct concert scenes in cobalt, orange, teal, and amber for `velvet.webp`, `orbit.webp`, `current.webp`, and `aurelia.webp`, and dark studio product photography for `citrus.webp`, `violet.webp`, `coffee.webp`, and `nachos.webp`.
