import { MovementFormScreen } from '@/features/movements';
import { useT } from '@/i18n';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

/** Without an `id` param it records a new movement, starting on the `type` param; with one it changes that movement. */
export default function MovementFormModal() {
  const router = useRouter();
  const t = useT();
  const { id, type } = useLocalSearchParams<{ id?: string; type?: string }>();

  return (
    <>
      {id && <Stack.Screen options={{ title: t.screens.editMovement }} />}
      <MovementFormScreen editingId={id ? Number(id) : undefined} initialType={type} onDone={() => router.back()} />
    </>
  );
}
