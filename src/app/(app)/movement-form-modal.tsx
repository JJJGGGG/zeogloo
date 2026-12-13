import { MovementFormScreen } from '@/features/movements';
import { useT } from '@/i18n';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

/** Without an `id` param it records a new expense; with one it changes that movement. */
export default function MovementFormModal() {
  const router = useRouter();
  const t = useT();
  const { id } = useLocalSearchParams<{ id?: string }>();

  return (
    <>
      {id && <Stack.Screen options={{ title: t.screens.editExpense }} />}
      <MovementFormScreen editingId={id ? Number(id) : undefined} onDone={() => router.back()} />
    </>
  );
}
