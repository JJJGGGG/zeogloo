import { Screen } from '@/components/ui/screen';
import { MovementsView } from '@/features/movements';
import { useRouter } from 'expo-router';

export default function Gastos() {
  const router = useRouter();
  return (
    <Screen padded={false} withTabBar={false}>
      <MovementsView
        onEdit={(id) => router.push({ pathname: '/movement-form-modal', params: { id } })}
        onAdd={(type) => router.push({ pathname: '/movement-form-modal', params: { type } })}
      />
    </Screen>
  );
}
