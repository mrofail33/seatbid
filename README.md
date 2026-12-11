# SeatBid

[Visit SeatBid](https://getseatbid.com/home/)

SeatBid is an early-access ticket marketplace for concerts, sports and other live events. Fans browse approved listings and join the launch waitlist. Sellers apply, submit event and seat details, and track their listings. Purchases, binding bids and payouts are planned features.

## How a listing goes live

The API validates each submission and queues it for review. An administrator can approve or reject it. A version check prevents a stale review from overwriting a newer decision. Only approved listings appear in the public catalog, and sellers can withdraw their listings.

## Explore the code

| Path | What it contains |
| --- | --- |
| public/home and public/marketplace | Landing page, catalog and seller interface |
| app/api/seatbid | Next.js handlers for listings, applications, reviews and the waitlist |
| lib/launch-rules.mjs | Validation and publication rules |
| db and drizzle | Drizzle ORM schema and Cloudflare D1 migrations |
| worker | Cloudflare Worker entry point and activity tracking |
| tests | Automated tests for marketplace rules and ticket details |

## Local development

Use Node.js 22.13 or later and the pnpm version specified in package.json. Run pnpm install followed by pnpm dev and open http://localhost:5173/home/. The portable development server uses mock authentication. Database-backed workflows require a local D1 database initialized with the numbered SQL migrations in drizzle. Hosted account sign-in requires the Sites authentication integration.

Run the test suite with node --test tests/*.test.mjs.
