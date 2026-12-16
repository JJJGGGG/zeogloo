import { Screen } from '@/components/ui/screen';
import { BalanceView } from '@/features/summary';

export default function Balance() {
  return (
    <Screen scroll>
      <BalanceView />
    </Screen>
  );
}
