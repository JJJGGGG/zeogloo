import { movements } from '@/db/schema';
import type { Db } from '@/db/types';
import { asc, desc } from 'drizzle-orm';
import type { Movement, NewMovement } from './model';

export interface MovementRepository {
  /** Newest date first; movements of the same date in the order they were saved. */
  list(): Promise<Movement[]>;
  /** Saves a validated movement and returns it with its new id. */
  insert(movement: NewMovement): Promise<Movement>;
}

type MovementRow = typeof movements.$inferSelect;

function toMovement(row: MovementRow): Movement {
  return { id: row.id, name: row.name, category: row.category, amount: row.amount, type: row.type, date: row.date };
}

export function createMovementRepository(db: Db): MovementRepository {
  return {
    async list() {
      const rows = await db.select().from(movements).orderBy(desc(movements.date), asc(movements.id));
      return rows.map(toMovement);
    },
    // Only the movement's own columns are written, so an id or extra field in the input never reaches the db.
    async insert({ name, category, amount, type, date }) {
      const [row] = await db.insert(movements).values({ name, category, amount, type, date }).returning();
      // An insert always returns the row it wrote; this guard only narrows the type.
      if (!row) throw new Error('Insert returned no row');
      return toMovement(row);
    },
  };
}
