import type { Route } from '@/features/agent/model';

// Only the expense cases are expenses: what isn't built yet (`future`) is `other` for now.
export const expectedCategory = (feature: string): Route => (feature === 'expense' ? 'expense' : 'other');
