import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { AddMovementButton } from '@/features/movements';
import { useT } from '@/i18n';
import { useRouter } from 'expo-router';

export default function Index() {
  const t = useT();
  const router = useRouter();
  return (
    <Screen>
      <EmptyState icon="home-outline" title={t.screens.home} description={t.screens.underConstruction} />
      <AddMovementButton onPress={() => router.push('/movement-form-modal')} />
    </Screen>
  );
}
