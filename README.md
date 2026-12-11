# SeatBid

[![CI](https://github.com/mrofail33/seatbid/actions/workflows/ci.yml/badge.svg)](https://github.com/mrofail33/seatbid/actions/workflows/ci.yml)

[getseatbid.com](https://getseatbid.com/home/)

## What it is

SeatBid is a ticket resale marketplace for concerts, sports, theatre and other live events. It is in **pre-launch**: people can browse it and apply to sell, but nobody can buy anything yet.

**Live today:**

- Fans browse approved listings and join the launch waitlist.
- Sellers apply, then submit listings with exact seats, adjacency and any viewing restrictions.
- An administrator approves or rejects each listing. A version check stops a stale review from overwriting a newer change.
- Only approved listings are public, and the public copy never includes the seller's identity or the review note.
- Sellers can withdraw a listing.
- Signed-in members can send support messages.

**Built and tested, but not switched on.** The rules for the money side live in [`backend/domain.mjs`](backend/domain.mjs) as plain functions with unit tests:

- the 13% seller fee in integer minor units;
- bids, with a two-minute extension for late bids that can't run past the ticket-delivery cutoff;
- reserve prices and offer acceptance;
- an order state machine that can't skip payment or delivery;
- payout release, which waits for confirmed delivery and no open dispute.

Nothing calls these rules from the API yet, and no payment provider is connected. The `/api/seatbid/status` endpoint reports `checkoutEnabled: false` and `biddingEnabled: false`.

**Stack.** TypeScript, Next.js 16 (built with vinext and Vite), Cloudflare Workers, D1 (SQLite) through Drizzle ORM, and Tailwind with shadcn/ui.

## Screenshot

![SeatBid home page](docs/screenshots/home.png)

![SeatBid marketplace](docs/screenshots/marketplace.png)

Both were taken from a local build. Screens behind sign-in are still to capture: [list](docs/screenshots/README.md).

## Run it

You need Node.js 22.13+ and pnpm 11 (`npm install -g pnpm@11.25.0`).

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Open http://localhost:5173/home/. The dev server uses mock sign-in. Features that use the database need a local D1 database with the migrations in `drizzle/` applied. `scripts/smoke-local.sh` shows the exact commands for that.

The hosting platform handles sign-in. It passes the signed-in user to the API in `oai-authenticated-user-*` request headers. Administrators are the user IDs listed in the `ADMIN_USER_IDS` variable.

## Test it

```bash
pnpm test         # 21 unit tests: marketplace rules, listing validation, ticket details
pnpm test:smoke   # builds, starts the worker on a throwaway local D1, runs the listing flow
```

The smoke test ([`tests/smoke/listing-flow.mjs`](tests/smoke/listing-flow.mjs)) drives the real API through 12 steps:

1. The pages load.
2. Checkout and bidding report closed.
3. Signed-out writes and cross-origin writes are refused.
4. A listing is refused without a seller application.
5. The seller applies and submits a listing.
6. The listing stays private while under review.
7. A non-admin can't approve it.
8. A stale review is rejected.
9. The admin approves it.
10. It appears publicly without seller details.
11. The seller withdraws it.
12. It leaves the catalog.

CI runs the unit tests, the build and the smoke test on every push.

In the smoke test, `wrangler dev` sometimes answers with a 503 ("Your worker restarted mid-request") when the API refuses a request before reading its body. Its local proxy is still sending the body when the worker has already replied. The smoke client retries that exact message only, up to twice, and prints how many retries it needed. Any other 503 fails the test.

## Limitations

- **No payments or bidding.** There is no checkout, bidding, offer, payout or refund flow, and no Stripe integration. The rules in `backend/domain.mjs` are tested but not connected to the API or the database.
- **Verification is manual.** Seller identity and ticket ownership aren't verified. Approval is a content review only.
- **Sign-in depends on the host.** The API trusts the `oai-authenticated-user-id` header, which is only safe if the hosting platform sets it and strips any copy a client sends. The repo can't test that.
- **Email isn't connected.** Notifications are queued in a `notification_outbox` table but never sent.
- **Lint fails.** `pnpm lint` reports two `no-explicit-any` errors in `app/api/seatbid/[...path]/route.ts`, so lint isn't part of CI yet.
- **No browser tests.** Nothing tests the UI in a browser. The smoke test drives the API and checks only that the pages load.

## Next

The auction rules, the anti-sniping decision and its tradeoffs are written up in [`docs/prd-auction-rules.md`](docs/prd-auction-rules.md).

- Fix the two lint errors and add `pnpm lint` to CI.
- Connect `placeBid` and `closeAuction` to D1, with a row lock or version check on the auction and an idempotency key per bid.
- Connect a payment provider in test mode. Then extend the smoke test through a test-mode purchase and the order state machine.
- Add browser tests for the listing form and the admin review queue.

## Provenance

The site was generated and then developed with an AI site builder. The builder's hosting and preview tooling is still in the repo:

- `scripts/`, apart from `smoke-local.sh`;
- `.openai/hosting.json`;
- `lib/connector-*`.

`components/ui/` and `vendor/` are vendored shadcn/ui code under their own MIT licenses. `scripts/vite/sites-vite-plugin.ts` is under the license next to it.

## License

[MIT](LICENSE), for the SeatBid code. The vendored files keep their own licenses, as listed above.
