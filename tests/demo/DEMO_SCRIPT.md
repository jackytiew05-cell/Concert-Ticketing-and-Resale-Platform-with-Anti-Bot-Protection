# TicketGuard: judge demo script (about 4 minutes)

Scorecard mapping: Working prototype 30, Security relevance 25, Creativity 20, Pitch and demo 25.
Run from `main` after Jacky merges. Before each take, reset stock (`POST /reset`).

## 0:00 The problem (30 sec) [Security relevance]
"When limited concert tickets go on sale, bots fire requests faster than any human and lock up stock
before real fans get a chance. That's denial of inventory, one of OWASP's automated threats.
TicketGuard slows suspicious booking behaviour down **before stock changes**, without punishing
innocent users."

## 0:30 Case 1, normal fan (30 sec) [Working prototype]
Click Book once. Point at: stock 5 -> 4, status "booked". "This is the happy path."

## 1:00 Case 2, shared Wi-Fi (45 sec) [Creativity]
Book as three different users from the same IP, at a normal pace. All succeed.
"Shared IPs like campus Wi-Fi or a mall network are common. IP alone never triggers a cooldown, so we
avoid the false positives that block real fans."

## 1:45 Case 3, suspicious repeats (60 sec) [Core demo moment]
Trigger the rapid-repeat attempts (use the script's case 3 or mash the button).
Show the alert panel: **cooldown + reason**. Then show the stock counter did not move on the cooldown.
"The detection decision runs first, so a flagged attempt never reserves a ticket. Aanandha's rules look at
repeated attempts and unusually fast repeats, and the admin can read the reason."

## 2:45 Case 4, sold out (30 sec)
Buy the remaining tickets, then try one more. Status "sold_out", stock stays at exactly 0, never negative.

## 3:15 What we tested and where it breaks (45 sec) [Pitch score]
Show `tests/demo/RESULTS.md` (expected vs actual, 4 cases).
Be upfront about limits:
- Rule-based thresholds only. A bot that paces itself like a human, or rotates accounts and IPs, can evade it.
- Detection history is in-memory/demo-scale, with no real payments, login or live traffic.
- Tested with 4 synthetic scenarios, not real-world sale traffic.
- Cooldowns are temporary, so a false positive slows a user down rather than banning them.
"We reduce the risk. We don't claim to eliminate bots."

## Likely judge questions
- **Why not just rate-limit by IP?** It would block shared Wi-Fi users, so we combine behaviour signals.
- **How do you stop overselling?** Stock is decremented safely in the backend and the tests assert it never goes below 0.
- **What would you do next?** Per-account velocity scoring, CAPTCHA step-up, admin review queue, resale ownership checks.

## Pre-demo checklist
- [ ] Run `node tests/demo/synthetic.mjs`; all 4 PASS on `main`
- [ ] Frontend is pointed at the real backend, not the mock
- [ ] Stock reset to 5 before the take
- [ ] Alert panel shows the cooldown reason text
- [ ] Everyone knows who speaks for which case
