import { SegmentedControl } from '@/components/ui/segmented-control';
import { useT } from '@/i18n';
import { MOVEMENT_TYPES, type MovementType } from '../model';

type MovementTypeSwitchProps = {
  value: MovementType;
  disabled: boolean;
  onChange: (type: MovementType) => void;
};

/** Picks whether the movement being recorded is an expense or an income. */
export function MovementTypeSwitch({ value, disabled, onChange }: MovementTypeSwitchProps) {
  const t = useT();
  const options = MOVEMENT_TYPES.map((type) => ({ value: type, label: t.movements.types[type] }));
  return <SegmentedControl value={value} options={options} disabled={disabled} onChange={onChange} />;
}
