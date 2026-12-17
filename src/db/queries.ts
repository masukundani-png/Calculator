import { and, asc, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  calculationHistory,
  savedExpressions,
  userPreferences,
  users,
  workspaceItems,
  workspaces,
} from './schema.ts';

const DB_ERROR = 'Database request failed. Please try again later.';

export async function getOrCreateUser(uid: string, email: string, name: string) {
  try {
    const rows = await db
      .insert(users)
      .values({ uid, email, name })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, name },
      })
      .returning();
    return rows[0];
  } catch (error) {
    console.error('User upsert failed:', error);
    throw new Error(DB_ERROR, { cause: error });
  }
}

export async function listHistory(userId: string, limit = 100) {
  try {
    return await db
      .select()
      .from(calculationHistory)
      .where(eq(calculationHistory.userId, userId))
      .orderBy(desc(calculationHistory.createdAt))
      .limit(limit);
  } catch (error) {
    console.error('List history failed:', error);
    throw new Error(DB_ERROR, { cause: error });
  }
}

export async function insertHistory(data: {
  userId: string;
  expression: string;
  result: string;
  calculationType: string;
  precision: number;
  angleMode: string;
}) {
  try {
    const rows = await db.insert(calculationHistory).values(data).returning();
    return rows[0];
  } catch (error) {
    console.error('Insert history failed:', error);
    throw new Error(DB_ERROR, { cause: error });
  }
}

export async function deleteHistoryItem(userId: string, id: string) {
  try {
    const rows = await db
      .delete(calculationHistory)
      .where(and(eq(calculationHistory.id, id), eq(calculationHistory.userId, userId)))
      .returning({ id: calculationHistory.id });
    return rows.length > 0;
  } catch (error) {
    console.error('Delete history failed:', error);
    throw new Error(DB_ERROR, { cause: error });
  }
}

export async function clearHistory(userId: string) {
  try {
    await db.delete(calculationHistory).where(eq(calculationHistory.userId, userId));
  } catch (error) {
    console.error('Clear history failed:', error);
    throw new Error(DB_ERROR, { cause: error });
  }
}

export async function listSavedExpressions(userId: string) {
  try {
    return await db
      .select()
      .from(savedExpressions)
      .where(eq(savedExpressions.userId, userId))
      .orderBy(desc(savedExpressions.updatedAt));
  } catch (error) {
    console.error('List saved expressions failed:', error);
    throw new Error(DB_ERROR, { cause: error });
  }
}

export async function createSavedExpression(data: {
  userId: string;
  title: string;
  expression: string;
  description: string;
  category: string;
}) {
  try {
    const rows = await db.insert(savedExpressions).values(data).returning();
    return rows[0];
  } catch (error) {
    console.error('Create saved expression failed:', error);
    throw new Error(DB_ERROR, { cause: error });
  }
}

export async function deleteSavedExpression(userId: string, id: string) {
  try {
    const rows = await db
      .delete(savedExpressions)
      .where(and(eq(savedExpressions.id, id), eq(savedExpressions.userId, userId)))
      .returning({ id: savedExpressions.id });
    return rows.length > 0;
  } catch (error) {
    console.error('Delete saved expression failed:', error);
    throw new Error(DB_ERROR, { cause: error });
  }
}

export async function listWorkspacesWithItems(userId: string) {
  try {
    const wsRows = await db
      .select()
      .from(workspaces)
      .where(eq(workspaces.userId, userId))
      .orderBy(desc(workspaces.updatedAt));

    const results = await Promise.all(
      wsRows.map(async (ws) => {
        const items = await db
          .select()
          .from(workspaceItems)
          .where(eq(workspaceItems.workspaceId, ws.id))
          .orderBy(asc(workspaceItems.position), asc(workspaceItems.createdAt));
        return { ...ws, items };
      }),
    );
    return results;
  } catch (error) {
    console.error('List workspaces failed:', error);
    throw new Error(DB_ERROR, { cause: error });
  }
}

export async function createWorkspace(userId: string, name: string, description: string) {
  try {
    const rows = await db
      .insert(workspaces)
      .values({ userId, name, description })
      .returning();
    return { ...rows[0], items: [] };
  } catch (error) {
    console.error('Create workspace failed:', error);
    throw new Error(DB_ERROR, { cause: error });
  }
}

export async function deleteWorkspace(userId: string, id: string) {
  try {
    const rows = await db
      .delete(workspaces)
      .where(and(eq(workspaces.id, id), eq(workspaces.userId, userId)))
      .returning({ id: workspaces.id });
    return rows.length > 0;
  } catch (error) {
    console.error('Delete workspace failed:', error);
    throw new Error(DB_ERROR, { cause: error });
  }
}

export async function addWorkspaceItem(
  userId: string,
  workspaceId: string,
  itemType: string,
  contentJson: Record<string, unknown>,
) {
  try {
    const owned = await db
      .select({ id: workspaces.id })
      .from(workspaces)
      .where(and(eq(workspaces.id, workspaceId), eq(workspaces.userId, userId)));
    if (owned.length === 0) return null;

    const existing = await db
      .select({ id: workspaceItems.id })
      .from(workspaceItems)
      .where(eq(workspaceItems.workspaceId, workspaceId));

    const rows = await db
      .insert(workspaceItems)
      .values({
        workspaceId,
        itemType,
        contentJson,
        position: existing.length,
      })
      .returning();

    await db
      .update(workspaces)
      .set({ updatedAt: new Date() })
      .where(eq(workspaces.id, workspaceId));

    return rows[0];
  } catch (error) {
    console.error('Add workspace item failed:', error);
    throw new Error(DB_ERROR, { cause: error });
  }
}

export async function deleteWorkspaceItem(userId: string, workspaceId: string, itemId: string) {
  try {
    const owned = await db
      .select({ id: workspaces.id })
      .from(workspaces)
      .where(and(eq(workspaces.id, workspaceId), eq(workspaces.userId, userId)));
    if (owned.length === 0) return false;

    const rows = await db
      .delete(workspaceItems)
      .where(and(eq(workspaceItems.id, itemId), eq(workspaceItems.workspaceId, workspaceId)))
      .returning({ id: workspaceItems.id });
    return rows.length > 0;
  } catch (error) {
    console.error('Delete workspace item failed:', error);
    throw new Error(DB_ERROR, { cause: error });
  }
}

export async function getPreferences(userId: string) {
  try {
    const rows = await db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId));
    return rows[0] ?? null;
  } catch (error) {
    console.error('Get preferences failed:', error);
    throw new Error(DB_ERROR, { cause: error });
  }
}

export async function upsertPreferences(
  userId: string,
  prefs: {
    theme: string;
    angleMode: string;
    decimalPrecision: number;
    scientificNotation: boolean;
    aiEnabled: boolean;
  },
) {
  try {
    const rows = await db
      .insert(userPreferences)
      .values({ userId, ...prefs, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: userPreferences.userId,
        set: { ...prefs, updatedAt: new Date() },
      })
      .returning();
    return rows[0];
  } catch (error) {
    console.error('Upsert preferences failed:', error);
    throw new Error(DB_ERROR, { cause: error });
  }
}
