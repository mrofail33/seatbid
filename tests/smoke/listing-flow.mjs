// End-to-end smoke test for the listing flow against a running SeatBid worker.
//
//   BASE_URL=http://127.0.0.1:8787 ADMIN_ID=smoke-admin node tests/smoke/listing-flow.mjs
//
// The hosting platform puts the signed-in user's ID in the
// `oai-authenticated-user-id` header. Locally there is no platform in front of
// the worker, so this script sets that header itself to act as a seller and as
// the administrator named in the worker's ADMIN_USER_IDS. Run it only against a
// local database: it creates records.
import assert from 'node:assert/strict';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:8787';
const ADMIN = process.env.ADMIN_ID ?? 'smoke-admin';
const SELLER = `smoke-seller-${Date.now()}`;
const WRANGLER_RESTART = /Your worker restarted mid-request/;
let retries = 0;

async function call(method, path, { user, body, origin = new URL(BASE).origin } = {}) {
  const headers = {};
  if (method !== 'GET') headers.Origin = origin;
  if (user) {
    headers['oai-authenticated-user-id'] = user;
    headers['oai-authenticated-user-email'] = `${user}@example.test`;
  }
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res;
  let text;
  for (let attempt = 1; ; attempt++) {
    res = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    text = await res.text();
    // `wrangler dev` sometimes answers a POST with this 503 when the worker
    // replied before reading the request body (any early 401/403). The worker
    // never saw the request. Retry only that exact dev-server message; any
    // other 503 is a real failure.
    if (!(res.status === 503 && WRANGLER_RESTART.test(text)) || attempt === 3) break;
    retries++;
  }
  let json;
  try { json = JSON.parse(text); } catch { json = undefined; }
  return { status: res.status, json, text };
}

const steps = [];
async function step(name, fn) {
  await fn();
  steps.push(name);
  console.log(`ok - ${name}`);
}

const listing = {
  eventTitle: 'Smoke Test FC vs Fixture United',
  venue: 'Example Stadium', city: 'London', country: 'GB', currency: 'GBP',
  startsAt: new Date(Date.now() + 30 * 86400000).toISOString(), timeZone: 'Europe/London',
  sport: 'Sports', section: '101', row: '5', seatNumbers: '12,13', quantity: 2, together: true,
  admission: 'Reserved seats', price: '120', method: 'Buy Now',
  restrictionType: 'No restrictions declared', restrictions: '', acknowledge: true,
};
let listingId;
let version;

await step('home and marketplace pages load', async () => {
  for (const path of ['/home/', '/marketplace/']) {
    const res = await call('GET', path);
    assert.equal(res.status, 200, path);
    assert.match(res.text, /SeatBid/i, path);
  }
});

await step('status reports checkout and bidding closed', async () => {
  const res = await call('GET', '/api/seatbid/status');
  assert.equal(res.status, 200);
  assert.equal(res.json.checkoutEnabled, false);
  assert.equal(res.json.biddingEnabled, false);
});

await step('signed-out writes are refused', async () => {
  const res = await call('POST', '/api/seatbid/listing', { body: listing });
  assert.equal(res.status, 401);
});

await step('cross-origin writes are refused', async () => {
  const res = await call('POST', '/api/seatbid/listing', { user: SELLER, body: listing, origin: 'https://attacker.example' });
  assert.equal(res.status, 403);
  assert.equal(res.json.code, 'ORIGIN_REJECTED');
});

await step('a listing needs a seller application first', async () => {
  const res = await call('POST', '/api/seatbid/listing', { user: SELLER, body: listing });
  assert.equal(res.status, 409);
  assert.equal(res.json.code, 'APPLICATION_REQUIRED');
});

await step('seller applies and submits a listing for review', async () => {
  const app = await call('POST', '/api/seatbid/application', {
    user: SELLER,
    body: { name: 'Smoke Seller', country: 'GB', experience: 'Fan', inventory: 'Two league tickets per month', acknowledge: true },
  });
  assert.ok(app.status < 300, `application: ${app.status} ${app.text}`);
  const res = await call('POST', '/api/seatbid/listing', { user: SELLER, body: listing });
  assert.equal(res.status, 201, res.text);
  listingId = res.json.id;
  assert.ok(listingId);
});

await step('listing under review is not public', async () => {
  const res = await call('GET', '/api/seatbid/listings');
  assert.ok(!res.json.listings.some((l) => l.id === listingId));
});

await step('a non-admin cannot approve', async () => {
  const res = await call('POST', '/api/seatbid/admin/listing', {
    user: SELLER, body: { id: listingId, status: 'APPROVED', note: 'self approval', version: 0 },
  });
  assert.equal(res.status, 403);
});

await step('admin sees the listing in the review queue', async () => {
  const res = await call('GET', '/api/seatbid/admin', { user: ADMIN });
  assert.equal(res.status, 200, res.text);
  const found = res.json.listings.find((l) => l.id === listingId);
  assert.ok(found, 'listing missing from the admin queue');
  assert.equal(found.status, 'REVIEW');
  version = found.version;
});

await step('a review with a stale version is rejected', async () => {
  const res = await call('POST', '/api/seatbid/admin/listing', {
    user: ADMIN, body: { id: listingId, status: 'APPROVED', note: 'stale review', version: version + 1 },
  });
  assert.equal(res.status, 409);
});

await step('admin approves; listing is public without seller identity', async () => {
  const res = await call('POST', '/api/seatbid/admin/listing', {
    user: ADMIN, body: { id: listingId, status: 'APPROVED', note: 'smoke approval', version },
  });
  assert.equal(res.status, 200, res.text);
  const pub = await call('GET', '/api/seatbid/listings');
  const row = pub.json.listings.find((l) => l.id === listingId);
  assert.ok(row, 'approved listing not public');
  assert.equal(row.userId, undefined);
  assert.equal(row.reviewNote, undefined);
});

await step('seller withdraws; listing leaves the catalog', async () => {
  const res = await call('POST', '/api/seatbid/listing/withdraw', { user: SELLER, body: { id: listingId } });
  assert.ok(res.status < 300, res.text);
  const pub = await call('GET', '/api/seatbid/listings');
  assert.ok(!pub.json.listings.some((l) => l.id === listingId));
});

console.log(`\n${steps.length} smoke steps passed against ${BASE} (${retries} dev-server retries)`);
