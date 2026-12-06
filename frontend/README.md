# TicketGuard frontend

Yikai’s event page shows the concert, ticket availability, booking button, and booking alerts. It starts in mock mode with five tickets.

## Run the mock

From this directory, run:

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Open [the local TicketGuard page](http://127.0.0.1:4173). Book once as a **Normal fan** and once with **Shared Wi-Fi**. Stock goes from 5 to 3. Select **Suspicious repeated attempts** and book again to see a cooldown reason while stock stays at 3. Switch back to **Normal fan** to book the remaining tickets. The button disables at zero. Reload the page to reset the mock.

## Connect Jacky’s backend

In `config.mjs`, set `mode` to `"live"`. Leave `apiBase` empty when the frontend and API share an origin. Set it to a path such as `"/api"`, or to the backend’s local URL if it runs on another origin. For a separate origin, the API must allow the frontend origin through CORS, including preflight if the booking body uses JSON.

Set `getBookPayload` to return the request object documented by Jacky. It currently returns a provisional empty JSON object. Return `undefined` if the route expects an empty request body. Check Jacky’s final HTTP status mapping during integration.

- `GET /event` reads `{ name, remaining }`.
- `POST /book` reads `{ status, remaining, reasons }`. `booked` accepts a successful HTTP status. `cooldown` and `sold_out` also display when the backend returns a valid contract body with a non-2xx status.
- The frontend displays the returned stock and reasons. A failed booking request leaves the displayed stock in place and asks the fan to refresh before another attempt.
