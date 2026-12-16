import { movements } from '@/db/schema';
import type { Db } from '@/db/types';
import { asc, desc, eq } from 'drizzle-orm';
import type { Movement, NewMovement } from './model';

export interface MovementRepository {
  /** Newest date first; movements of the same date in the order they were saved. */
  list(): Promise<Movement[]>;
  /** Saves a validated movement and returns it with its new id. */
  insert(movement: NewMovement): Promise<Movement>;
  /** Replaces a saved movement's values with validated ones. Rejects if there is no movement with that id. */
  update(id: number, movement: NewMovement): Promise<Movement>;
  /** Deletes the movement with that id; does nothing if there is none. */
  remove(id: number): Promise<void>;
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
    async update(id, { name, category, amount, type, date }) {
      const [row] = await db.update(movements).set({ name, category, amount, type, date }).where(eq(movements.id, id)).returning();
      if (!row) throw new Error('No movement to update');
      return toMovement(row);
    },
    async remove(id) {
      await db.delete(movements).where(eq(movements.id, id));
    },
  };
}
