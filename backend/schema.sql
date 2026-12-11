-- PostgreSQL production blueprint. Not connected to the browser demo.
-- Apply only through reviewed migrations to a new development database first.
CREATE TABLE users (
 id uuid PRIMARY KEY, auth_subject text UNIQUE NOT NULL, email text NOT NULL,
 role text NOT NULL CHECK(role IN ('BUYER','SELLER','SUPPORT','ADMIN')) DEFAULT 'BUYER',
 country char(2), locale text NOT NULL DEFAULT 'en', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sellers (
 user_id uuid PRIMARY KEY REFERENCES users(id), provider_account_id text UNIQUE,
 identity_status text NOT NULL DEFAULT 'PENDING', ticket_review_status text NOT NULL DEFAULT 'PENDING',
 payouts_enabled boolean NOT NULL DEFAULT false, suspended boolean NOT NULL DEFAULT false
);
CREATE TABLE markets (
 id text PRIMARY KEY, enabled boolean NOT NULL DEFAULT false,
 buyer_countries text[] NOT NULL, seller_countries text[] NOT NULL, venue_countries text[] NOT NULL,
 currencies text[] NOT NULL, legal_approved boolean NOT NULL DEFAULT false,
 provider_approved boolean NOT NULL DEFAULT false, tax_configured boolean NOT NULL DEFAULT false,
 refund_policy_approved boolean NOT NULL DEFAULT false
);
CREATE TABLE fee_policies (
 id uuid PRIMARY KEY, market_id text NOT NULL REFERENCES markets(id), currency char(3) NOT NULL,
 seller_basis_points integer NOT NULL DEFAULT 1300 CHECK(seller_basis_points BETWEEN 0 AND 10000),
 minimum_minor bigint NOT NULL CHECK(minimum_minor>=0), effective_at timestamptz NOT NULL,
 approved boolean NOT NULL DEFAULT false, UNIQUE(market_id,currency,effective_at)
);
CREATE TABLE events (
 id uuid PRIMARY KEY, title text NOT NULL, sport text NOT NULL, venue text NOT NULL,
 city text NOT NULL, country char(2) NOT NULL, timezone text NOT NULL,
 starts_at timestamptz NOT NULL, status text NOT NULL DEFAULT 'SCHEDULED', source_reference text
);
CREATE TABLE listings (
 id uuid PRIMARY KEY, seller_id uuid NOT NULL REFERENCES sellers(user_id), event_id uuid NOT NULL REFERENCES events(id),
 section text NOT NULL, row_label text NOT NULL, quantity integer NOT NULL CHECK(quantity>0),
 admission_type text NOT NULL DEFAULT 'RESERVED' CHECK(admission_type IN ('RESERVED','GENERAL_ADMISSION')),
 seat_numbers text[] NOT NULL DEFAULT '{}', seats_together boolean,
 restriction_type text, restriction_notes text, seller_photo_key text,
 currency char(3) NOT NULL, price_minor bigint NOT NULL CHECK(price_minor>0),
 method text NOT NULL CHECK(method IN ('BUY_NOW','AUCTION','BEST_OFFER')),
 status text NOT NULL CHECK(status IN ('DRAFT','REVIEW','ACTIVE','RESERVED','SOLD','WITHDRAWN','EXPIRED')) DEFAULT 'DRAFT',
 ownership_fingerprint text, transfer_verified boolean NOT NULL DEFAULT false,
 delivery_cutoff timestamptz NOT NULL, version integer NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX unique_active_ticket_group ON listings(seller_id,event_id,ownership_fingerprint)
 WHERE status IN ('REVIEW','ACTIVE','RESERVED') AND ownership_fingerprint IS NOT NULL;
CREATE TABLE auctions (
 listing_id uuid PRIMARY KEY REFERENCES listings(id), current_minor bigint NOT NULL CHECK(current_minor>=0),
 reserve_minor bigint CHECK(reserve_minor>=0), increment_minor bigint NOT NULL CHECK(increment_minor>0),
 ends_at timestamptz NOT NULL, high_bidder_id uuid REFERENCES users(id),
 status text NOT NULL CHECK(status IN ('OPEN','PAYMENT_PENDING','UNSOLD','CANCELED')) DEFAULT 'OPEN', version integer NOT NULL DEFAULT 0
);
CREATE TABLE bids (
 id uuid PRIMARY KEY, listing_id uuid NOT NULL REFERENCES auctions(listing_id), bidder_id uuid NOT NULL REFERENCES users(id),
 amount_minor bigint NOT NULL CHECK(amount_minor>0), request_key text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(bidder_id,request_key)
);
CREATE INDEX bids_listing_time ON bids(listing_id,created_at,id);
CREATE TABLE offers (
 id uuid PRIMARY KEY, listing_id uuid NOT NULL REFERENCES listings(id), buyer_id uuid NOT NULL REFERENCES users(id),
 amount_minor bigint NOT NULL CHECK(amount_minor>0), counter_minor bigint CHECK(counter_minor>0),
 currency char(3) NOT NULL, status text NOT NULL CHECK(status IN ('PENDING','COUNTERED','ACCEPTED','DECLINED','WITHDRAWN','EXPIRED','CLOSED')),
 expires_at timestamptz NOT NULL, version integer NOT NULL DEFAULT 0
);
CREATE TABLE orders (
 id uuid PRIMARY KEY, listing_id uuid NOT NULL REFERENCES listings(id), buyer_id uuid NOT NULL REFERENCES users(id),
 currency char(3) NOT NULL, ticket_minor bigint NOT NULL CHECK(ticket_minor>0),
 tax_minor bigint NOT NULL DEFAULT 0 CHECK(tax_minor>=0), buyer_fee_minor bigint NOT NULL DEFAULT 0 CHECK(buyer_fee_minor=0),
 seller_fee_minor bigint NOT NULL CHECK(seller_fee_minor>=0 AND seller_fee_minor<=ticket_minor),
 fee_policy_id uuid NOT NULL REFERENCES fee_policies(id), status text NOT NULL,
 reservation_expires_at timestamptz, release_after timestamptz, version integer NOT NULL DEFAULT 0,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX one_live_order_per_listing ON orders(listing_id)
 WHERE status NOT IN ('PAYMENT_FAILED','CANCELED');
CREATE TABLE payment_events (
 provider text NOT NULL, event_id text NOT NULL, order_id uuid REFERENCES orders(id),
 received_at timestamptz NOT NULL DEFAULT now(), processed_at timestamptz, payload_hash text NOT NULL,
 PRIMARY KEY(provider,event_id)
);
CREATE TABLE payments (
 id uuid PRIMARY KEY, order_id uuid NOT NULL REFERENCES orders(id), provider_id text UNIQUE NOT NULL,
 amount_minor bigint NOT NULL CHECK(amount_minor>0), currency char(3) NOT NULL, status text NOT NULL
);
CREATE TABLE deliveries (
 order_id uuid PRIMARY KEY REFERENCES orders(id), status text NOT NULL DEFAULT 'REQUIRED',
 deadline timestamptz NOT NULL, initiated_at timestamptz, received_at timestamptz, evidence_key text
);
CREATE TABLE disputes (
 id uuid PRIMARY KEY, order_id uuid NOT NULL REFERENCES orders(id), reason text NOT NULL,
 status text NOT NULL DEFAULT 'OPEN', assigned_to uuid REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX one_open_dispute_per_order ON disputes(order_id) WHERE status='OPEN';
CREATE TABLE refunds (
 id uuid PRIMARY KEY, order_id uuid NOT NULL REFERENCES orders(id), provider_id text UNIQUE,
 amount_minor bigint NOT NULL CHECK(amount_minor>0), currency char(3) NOT NULL, status text NOT NULL, idempotency_key text UNIQUE NOT NULL
);
CREATE TABLE payouts (
 id uuid PRIMARY KEY, order_id uuid UNIQUE NOT NULL REFERENCES orders(id), provider_id text UNIQUE,
 amount_minor bigint NOT NULL CHECK(amount_minor>=0), currency char(3) NOT NULL, status text NOT NULL, idempotency_key text UNIQUE NOT NULL
);
CREATE TABLE wanted_requests (
 id uuid PRIMARY KEY, buyer_id uuid NOT NULL REFERENCES users(id), event_id uuid NOT NULL REFERENCES events(id),
 quantity integer NOT NULL CHECK(quantity>0), max_total_minor bigint NOT NULL CHECK(max_total_minor>0),
 currency char(3) NOT NULL, seating text NOT NULL, expires_at timestamptz NOT NULL, status text NOT NULL DEFAULT 'OPEN'
);
CREATE TABLE alerts (
 id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id), event_id uuid NOT NULL REFERENCES events(id),
 currency char(3) NOT NULL, max_total_minor bigint CHECK(max_total_minor>0), enabled boolean NOT NULL DEFAULT true
);
CREATE TABLE outbox (
 id uuid PRIMARY KEY, topic text NOT NULL, aggregate_id uuid NOT NULL, payload jsonb NOT NULL,
 deduplication_key text UNIQUE NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), delivered_at timestamptz, attempts integer NOT NULL DEFAULT 0
);
CREATE TABLE audit_events (
 id uuid PRIMARY KEY, actor_id uuid REFERENCES users(id), action text NOT NULL,
 aggregate_id uuid, before_state jsonb, after_state jsonb, created_at timestamptz NOT NULL DEFAULT now()
);
-- Reserve prices, ownership evidence, provider identifiers, and personal data
-- must never be returned by public listing endpoints. DB roles and API checks
-- are required; this schema alone is not an authorization system.
