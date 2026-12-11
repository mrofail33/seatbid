# PRD: Seatbid auction rules

**Status:** Draft. The rules below exist as tested functions in `backend/domain.mjs` (tests in `tests/domain.test.mjs`). They are not wired to any route: the live status endpoint reports `biddingEnabled: false` and `checkoutEnabled: false`, and no payment provider is connected. **Owner:** Michael Rofail. **Last updated:** 2026-12-11.

## Problem

Fans reselling tickets either set a fixed price and guess what the market will pay, or post a timed auction. Auctions with a hard end time reward sniping: a bidder waits until the last seconds so nobody has time to respond. The seller gets less than other bidders would have paid, and those bidders leave feeling cheated. Tickets add a constraint most auction sites don't have. The event has a fixed start time, so the seller must have time to transfer the tickets after the auction closes.

## Users

- **Sellers** of event tickets. They want the highest fair price and a sale that closes in time to deliver.
- **Buyers** bidding on those tickets. They want a real chance to respond to a competing bid, and certainty that a winning bid means tickets they can receive before the event.
- **Admin** reviewing listings before they go public (already built: the listing review queue).

## Requirements

| # | Requirement | Where it lives |
| --- | --- | --- |
| R1 | A bid must beat the current price by at least the auction's increment. | `placeBid`, `BID_TOO_LOW` |
| R2 | Sellers cannot bid on their own auctions; bidders must be payment-eligible. | `SELF_BID`, `PAYMENT_REQUIRED` |
| R3 | No bids on an auction that is not open or has passed its end time. | `AUCTION_CLOSED` |
| R4 | A bid placed within the last 2 minutes moves the end time 2 minutes later. | `placeBid` (`endsAt + 120000`) |
| R5 | No bid may push the end time past the ticket-delivery cutoff. | `DELIVERY_WINDOW_CLOSED` |
| R6 | At close, the auction sells only if there is a high bidder at or above the reserve; otherwise it is unsold. | `closeAuction` |
| R7 | Every accepted bid increments a version number, so concurrent writers can detect a stale read. | `version + 1` |
| R8 | Money is integer cents; the seller fee is 13% with a minimum, and tax is excluded from commission. | `sellerFee`, `quote` |

## Decision: soft close with a 2-minute extension

**Chosen:** any bid that arrives with 2 minutes or less left adds 2 minutes to the end time. This repeats as long as late bids keep arriving, up to the delivery cutoff.

**Alternatives considered:**

- **Hard close.** Simple and predictable, but it is what makes sniping work.
- **Reset to "2 minutes from the bid".** Gives every responder the same window. It was not chosen because adding to the existing end time is one expression with no clock-skew edge cases. As written, the time left after a late bid falls between 2 and 4 minutes, depending on when in the window the bid lands.
- **Proxy (maximum) bidding.** Removes most of the incentive to snipe, but it needs stored maximum bids and an auto-bid engine. That is out of scope until payments exist.

**Tradeoffs, stated plainly:**

1. **The end time is not fixed.** A contested auction can run well past its listed end, so neither side can count on a known close time.
2. **The cap reopens a small sniping window.** Near the delivery cutoff, a late bid that would need an extension is *rejected*, not accepted without one. So in the last stretch before the cutoff, a bid placed just before the end can no longer be answered. This is deliberate: a sale the seller cannot deliver is worse than a lost bid. It is still a real gap, and the UI must explain why the bid was refused.
3. **The extension length is a guess.** Two minutes has not been tested with users, and it may be too short on a slow mobile connection.

## Success metric

**Auction completion rate:** the share of closed auctions that end in `PAYMENT_PENDING` (sold at or above reserve) rather than `UNSOLD`. Measure it per event category once bidding is enabled. No baseline exists yet, because no auction has run.

## Guardrail

**The late-bid extension is capped by the delivery cutoff (R5).** No chain of extensions can produce a sale the seller cannot deliver. A test covers it: `late bid cannot extend beyond delivery feasibility`. Watch alongside it: the share of bids rejected with `DELIVERY_WINDOW_CLOSED`. If that share rises, cutoffs are set too tight or auctions are scheduled too close to events.

## Open questions

- Should the extension reset to a fixed window (tradeoff 1 and the alternative above) once real bidding data exists?
- Should auctions require a minimum gap between the listed end and the delivery cutoff, so the reopened sniping window (tradeoff 2) rarely matters?
