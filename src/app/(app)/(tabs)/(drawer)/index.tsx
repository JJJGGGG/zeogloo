import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { useT } from '@/i18n';

export default function Index() {
  const t = useT();
  return (
    <Screen>
      <EmptyState icon="home-outline" title={t.screens.home} description={t.screens.underConstruction} />
    </Screen>
  );
}
