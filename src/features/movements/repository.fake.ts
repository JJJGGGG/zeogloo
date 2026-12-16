import { createInMemoryStore } from '@/test/inMemoryStore';
import type { Movement } from './model';
import type { MovementRepository } from './repository';

// Same order as the SQL repository: newest date first, then the last one added first.
const newestDateFirst = (a: Movement, b: Movement) => b.date.localeCompare(a.date) || b.id - a.id;

export function createFakeMovementRepository(initial: Movement[] = []): MovementRepository {
  const store = createInMemoryStore(initial);
  let lastId = Math.max(0, ...initial.map((movement) => movement.id));
  return {
    list: async () => store.all().sort(newestDateFirst),
    insert: async ({ name, category, amount, type, date }) => {
      const saved = { id: ++lastId, name, category, amount, type, date };
      store.put(saved);
      return saved;
    },
    update: async (id, { name, category, amount, type, date }) => {
      if (!store.all().some((movement) => movement.id === id)) throw new Error('No movement to update');
      const saved = { id, name, category, amount, type, date };
      store.put(saved);
      return saved;
    },
    remove: async (id) => void store.remove(id),
  };
}
