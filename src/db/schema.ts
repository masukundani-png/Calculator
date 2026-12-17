import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  name: text('name').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const calculationHistory = pgTable(
  'calculation_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    expression: text('expression').notNull(),
    result: text('result').notNull(),
    calculationType: text('calculation_type').notNull().default('scientific'),
    precision: integer('precision').notNull().default(10),
    angleMode: text('angle_mode').notNull().default('DEG'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('calculation_history_user_created_idx').on(table.userId, table.createdAt)],
);

export const savedExpressions = pgTable(
  'saved_expressions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    expression: text('expression').notNull(),
    description: text('description').notNull().default(''),
    category: text('category').notNull().default('General'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('saved_expressions_user_idx').on(table.userId)],
);

export const workspaces = pgTable(
  'workspaces',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('workspaces_user_idx').on(table.userId)],
);

export const workspaceItems = pgTable(
  'workspace_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .references(() => workspaces.id, { onDelete: 'cascade' })
      .notNull(),
    itemType: text('item_type').notNull(),
    contentJson: jsonb('content_json').notNull(),
    position: integer('position').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('workspace_items_ws_pos_idx').on(table.workspaceId, table.position)],
);

export const userPreferences = pgTable('user_preferences', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  theme: text('theme').notNull().default('light'),
  angleMode: text('angle_mode').notNull().default('DEG'),
  decimalPrecision: integer('decimal_precision').notNull().default(10),
  scientificNotation: boolean('scientific_notation').notNull().default(false),
  aiEnabled: boolean('ai_enabled').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many, one }) => ({
  history: many(calculationHistory),
  savedExpressions: many(savedExpressions),
  workspaces: many(workspaces),
  preferences: one(userPreferences),
}));

export const calculationHistoryRelations = relations(calculationHistory, ({ one }) => ({
  user: one(users, { fields: [calculationHistory.userId], references: [users.id] }),
}));

export const savedExpressionsRelations = relations(savedExpressions, ({ one }) => ({
  user: one(users, { fields: [savedExpressions.userId], references: [users.id] }),
}));

export const workspacesRelations = relations(workspaces, ({ one, many }) => ({
  user: one(users, { fields: [workspaces.userId], references: [users.id] }),
  items: many(workspaceItems),
}));

export const workspaceItemsRelations = relations(workspaceItems, ({ one }) => ({
  workspace: one(workspaces, { fields: [workspaceItems.workspaceId], references: [workspaces.id] }),
}));

export const userPreferencesRelations = relations(userPreferences, ({ one }) => ({
  user: one(users, { fields: [userPreferences.userId], references: [users.id] }),
}));
