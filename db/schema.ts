// Intentionally empty by default.
// Add Drizzle tables here when the site actually needs a database.
// See examples/d1/db/schema.ts for an opt-in example.
import {sqliteTable,text,integer,index,uniqueIndex} from 'drizzle-orm/sqlite-core';
export const profiles=sqliteTable('profiles',{id:text('id').primaryKey(),email:text('email').notNull(),displayName:text('display_name').notNull(),createdAt:integer('created_at').notNull()});
export const applications=sqliteTable('seller_applications',{id:text('id').primaryKey(),userId:text('user_id').notNull().references(()=>profiles.id),name:text('name').notNull(),country:text('country').notNull(),experience:text('experience').notNull(),inventory:text('inventory').notNull(),status:text('status').notNull().default('SUBMITTED'),reviewNote:text('review_note'),createdAt:integer('created_at').notNull(),updatedAt:integer('updated_at').notNull()},t=>[uniqueIndex('seller_application_user').on(t.userId)]);
export const listings=sqliteTable('launch_listings',{id:text('id').primaryKey(),userId:text('user_id').notNull().references(()=>profiles.id),eventTitle:text('event_title').notNull(),venue:text('venue').notNull(),city:text('city').notNull(),country:text('country').notNull(),currency:text('currency').notNull(),startsAt:text('starts_at').notNull(),timeZone:text('time_zone').notNull(),sport:text('sport').notNull(),section:text('section').notNull(),rowLabel:text('row_label').notNull(),seatNumbers:text('seat_numbers').notNull(),quantity:integer('quantity').notNull(),together:integer('together'),admission:text('admission').notNull(),priceMinor:integer('price_minor').notNull(),method:text('method').notNull(),restrictionType:text('restriction_type').notNull(),restrictions:text('restrictions').notNull(),status:text('status').notNull().default('REVIEW'),reviewNote:text('review_note'),version:integer('version').notNull().default(0),createdAt:integer('created_at').notNull(),updatedAt:integer('updated_at').notNull()},t=>[index('launch_listings_status_date').on(t.status,t.startsAt),index('launch_listings_owner').on(t.userId)]);
export const waitlist=sqliteTable('waitlist',{userId:text('user_id').primaryKey().references(()=>profiles.id),country:text('country').notNull(),interests:text('interests').notNull(),consent:integer('consent').notNull(),createdAt:integer('created_at').notNull(),updatedAt:integer('updated_at').notNull()});
export const messages=sqliteTable('support_messages',{id:text('id').primaryKey(),userId:text('user_id').notNull().references(()=>profiles.id),body:text('body').notNull(),reply:text('reply'),status:text('status').notNull().default('OPEN'),createdAt:integer('created_at').notNull(),updatedAt:integer('updated_at').notNull()},t=>[index('support_owner').on(t.userId)]);
export const audit=sqliteTable('launch_audit',{id:text('id').primaryKey(),actorId:text('actor_id').notNull(),action:text('action').notNull(),targetId:text('target_id').notNull(),details:text('details').notNull(),createdAt:integer('created_at').notNull()});
export const outbox=sqliteTable('notification_outbox',{id:text('id').primaryKey(),userId:text('user_id').notNull().references(()=>profiles.id),type:text('type').notNull(),subject:text('subject').notNull(),body:text('body').notNull(),status:text('status').notNull().default('PENDING_PROVIDER'),createdAt:integer('created_at').notNull(),sentAt:integer('sent_at')});

export const activityCounts = sqliteTable('activity_counts', {
  key: text('key').primaryKey(),
  day: text('day').notNull(),
  event: text('event').notNull(),
  count: integer('count').notNull(),
});
