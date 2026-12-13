import { ZodError } from 'zod';
import type { Movement } from './model';
import { createFakeMovementRepository } from './repository.fake';
import { createMovementService } from './service';

const expense = { name: 'Almuerzo', amount: 4500, type: 'expense' as const, category: 'Comida', date: '2026-11-25' };

function setup(initial: Movement[] = []) {
  const movements = createFakeMovementRepository(initial);
  return { movements, service: createMovementService({ movements }) };
}

describe('record', () => {
  it('saves a valid movement and returns it with an id', async () => {
    const { service, movements } = setup();
    const saved = await service.record(expense);
    expect(saved).toEqual({ id: 1, ...expense });
    expect(await movements.list()).toEqual([saved]);
  });

  it('rejects a text amount and saves nothing', async () => {
    const { service, movements } = setup();
    await expect(service.record({ ...expense, amount: '-4.500' })).rejects.toBeInstanceOf(ZodError);
    expect(await movements.list()).toEqual([]);
  });

  it('throws a ZodError and saves nothing on invalid input', async () => {
    const { service, movements } = setup();
    await expect(service.record({ ...expense, category: 'Nada' })).rejects.toBeInstanceOf(ZodError);
    expect(await movements.list()).toEqual([]);
  });

  it.each(['', '.', '  ', null])('rejects an empty amount %p and saves nothing', async (amount) => {
    const { service, movements } = setup();
    await expect(service.record({ ...expense, amount })).rejects.toBeInstanceOf(ZodError);
    expect(await movements.list()).toEqual([]);
  });

  it('ignores extra fields such as a model-provided id', async () => {
    const { service } = setup();
    const saved = await service.record({ ...expense, id: 999 });
    expect(saved).toEqual({ id: 1, ...expense });
  });
});

describe('edit', () => {
  const saved = { id: 1, ...expense };

  it('saves the new values under the same id', async () => {
    const { service, movements } = setup([saved]);
    expect(await service.edit(1, { ...expense, name: 'Cena' })).toEqual({ ...saved, name: 'Cena' });
    expect(await movements.list()).toEqual([{ ...saved, name: 'Cena' }]);
  });

  it('throws a ZodError and leaves the movement as it was on invalid input', async () => {
    const { service, movements } = setup([saved]);
    await expect(service.edit(1, { ...expense, amount: 0 })).rejects.toBeInstanceOf(ZodError);
    expect(await movements.list()).toEqual([saved]);
  });

  it('rejects an id that does not exist', async () => {
    const { service } = setup();
    await expect(service.edit(1, expense)).rejects.toThrow('No movement to update');
  });
});

describe('delete', () => {
  it('removes that movement only', async () => {
    const first = { id: 1, ...expense };
    const second = { id: 2, ...expense };
    const { service, movements } = setup([first, second]);

    await service.delete(1);

    expect(await movements.list()).toEqual([second]);
  });
});

describe('list', () => {
  it('returns the saved movements, newest date first', async () => {
    const older = { id: 1, ...expense, date: '2026-11-20' };
    const newer = { id: 2, ...expense, date: '2026-11-25' };
    const { service } = setup([older, newer]);
    expect(await service.list()).toEqual([newer, older]);
  });
});
