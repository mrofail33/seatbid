const base = '/api/seatbid/';
const countedPosts = new Set(['application', 'listing']);

async function report(db: D1Database) {
  const [totals, applications, listings, activity] = await db.batch([
    db.prepare(`SELECT (SELECT count(*) FROM profiles) AS members,
      (SELECT count(*) FROM waitlist) AS waitlisted,
      (SELECT count(*) FROM support_messages WHERE status='OPEN') AS openSupport,
      (SELECT count(*) FROM profiles WHERE created_at >= ?) AS newMembers24h`).bind(Date.now() - 86400000),
    db.prepare('SELECT status, count(*) AS count FROM seller_applications GROUP BY status'),
    db.prepare('SELECT status, count(*) AS count FROM launch_listings GROUP BY status'),
    db.prepare("SELECT day,event,count FROM activity_counts WHERE day >= date('now','-6 days') ORDER BY day,event")
  ]);
  return { asOf: new Date().toISOString(), usage: totals.results[0], applications: applications.results,
    listings: listings.results, activityLast7UtcDays: activity.results };
}

export async function withActivity(request: Request, env: Cloudflare.Env, ctx: ExecutionContext,
  next: () => Promise<Response> | Response) {
  const url = new URL(request.url);
  const path = url.pathname.startsWith(base) ? url.pathname.slice(base.length) : '';
  if (request.method === 'GET' && path === 'agent-report') {
    const key = env.SEATBID_REPORT_TOKEN;
    if (!key || request.headers.get('Authorization') !== 'Bearer ' + key)
      return new Response(null, { status: 403, headers: { 'Cache-Control': 'no-store' } });
    if (!env.DB) return new Response(null, { status: 503 });
    return Response.json(await report(env.DB), { headers: { 'Cache-Control': 'no-store' } });
  }
  const signIn = request.method === 'GET' && path === 'signin-start';
  const response = signIn
    ? new Response(null, { status: 302, headers: { Location: '/signin-with-chatgpt?return_to=%2Fmarketplace%2Findex.html', 'Cache-Control': 'no-store' } })
    : await next();
  if (env.DB && (signIn || (request.method === 'POST' && countedPosts.has(path)))) {
    const event = signIn ? 'signin_start' : path + (response.ok ? '_saved' : '_failed');
    const day = new Date().toISOString().slice(0, 10);
    ctx.waitUntil(env.DB.prepare(`INSERT INTO activity_counts (key, day, event, count) VALUES (?, ?, ?, 1)
      ON CONFLICT(key) DO UPDATE SET count=count+1`).bind(day + ':' + event, day, event)
      .run().catch(() => console.error('seatbid_activity_count_failed')));
  }
  return response;
}
