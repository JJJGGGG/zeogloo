import { Button } from '@/components/ui/button';
import { useT } from '@/i18n';

/** Opens the form to record an expense by hand; the route decides where that is. */
export function AddMovementButton({ onPress }: { onPress: () => void }) {
  const t = useT();
  return <Button variant="secondary" icon="plus" label={t.movements.add} onPress={onPress} />;
}
