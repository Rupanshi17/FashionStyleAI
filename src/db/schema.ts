import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').default(''),
  photoUrl: text('photo_url').default(''),
  location: text('location').notNull().default('Singapore'),
  budgetMonthly: integer('budget_monthly').notNull().default(300),
  clothingSize: text('clothing_size').notNull().default('M'),
  shoeSize: text('shoe_size').notNull().default('38'),
  preferredColors: jsonb('preferred_colors')
    .$type<string[]>()
    .notNull()
    .default(['Oxblood', 'Ivory', 'Charcoal', 'Sand']),
  preferredStyles: jsonb('preferred_styles')
    .$type<string[]>()
    .notNull()
    .default(['Minimalist', 'Tailored', 'Quiet Luxury']),
  preferredOccasions: jsonb('preferred_occasions')
    .$type<string[]>()
    .notNull()
    .default(['Work', 'Dinner', 'Weekend', 'Event']),
  notificationsEnabled: boolean('notifications_enabled').notNull().default(true),
  weatherAlertsEnabled: boolean('weather_alerts_enabled').notNull().default(true),
  laundryWarningsEnabled: boolean('laundry_warnings_enabled').notNull().default(true),
  privacyHideProfile: boolean('privacy_hide_profile').notNull().default(false),
  subscriptionTier: text('subscription_tier').notNull().default('Free'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const wardrobeItems = pgTable('wardrobe_items', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  category: text('category').notNull(),
  color: text('color').notNull(),
  secondaryColor: text('secondary_color').default(''),
  pattern: text('pattern').notNull().default('Solid'),
  style: text('style').notNull().default('Minimalist'),
  season: text('season').notNull().default('All Season'),
  brand: text('brand').default(''),
  size: text('size').default(''),
  imageUrl: text('image_url').notNull(),
  imageHash: text('image_hash').notNull(),
  status: text('status').notNull().default('available'),
  isFavorite: boolean('is_favorite').notNull().default(false),
  wearCount: integer('wear_count').notNull().default(0),
  lastWornDate: text('last_worn_date').default(''),
  notes: text('notes').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const outfits = pgTable('outfits', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  occasion: text('occasion').notNull(),
  season: text('season').notNull().default('All Season'),
  rationale: text('rationale').notNull(),
  colorHarmony: text('color_harmony').default(''),
  itemIds: jsonb('item_ids').$type<number[]>().notNull(),
  feedback: text('feedback'),
  isSaved: boolean('is_saved').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const plannerEvents = pgTable('planner_events', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  outfitId: integer('outfit_id').references(() => outfits.id, {
    onDelete: 'set null',
  }),
  title: text('title').notNull(),
  date: text('date').notNull(),
  occasion: text('occasion').notNull().default('Everyday'),
  reminderTime: text('reminder_time').default('08:00'),
  notes: text('notes').default(''),
  status: text('status').notNull().default('scheduled'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const tryOnResults = pgTable('try_on_results', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  garmentName: text('garment_name').notNull(),
  garmentCategory: text('garment_category').notNull().default('Dresses'),
  garmentImageUrl: text('garment_image_url').notNull(),
  modelPreset: text('model_preset').notNull().default('Studio Classic'),
  resultImageUrl: text('result_image_url').notNull(),
  promptNotes: text('prompt_notes').default(''),
  isSaved: boolean('is_saved').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const chatMessages = pgTable('chat_messages', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  role: text('role').notNull(),
  content: text('content').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  type: text('type').notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  wardrobeItems: many(wardrobeItems),
  outfits: many(outfits),
  plannerEvents: many(plannerEvents),
  tryOnResults: many(tryOnResults),
  chatMessages: many(chatMessages),
  notifications: many(notifications),
}));

export const wardrobeItemsRelations = relations(wardrobeItems, ({ one }) => ({
  user: one(users, {
    fields: [wardrobeItems.userId],
    references: [users.id],
  }),
}));

export const outfitsRelations = relations(outfits, ({ one, many }) => ({
  user: one(users, {
    fields: [outfits.userId],
    references: [users.id],
  }),
  plannerEvents: many(plannerEvents),
}));

export const plannerEventsRelations = relations(plannerEvents, ({ one }) => ({
  user: one(users, {
    fields: [plannerEvents.userId],
    references: [users.id],
  }),
  outfit: one(outfits, {
    fields: [plannerEvents.outfitId],
    references: [outfits.id],
  }),
}));
