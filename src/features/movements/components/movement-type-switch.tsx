import { MONEY_ICON } from '@/components/ui/money-text';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { useT } from '@/i18n';
import { color } from '@/theme';
import { MOVEMENT_TYPES, type MovementType } from '../model';

type MovementTypeSwitchProps = {
  value: MovementType;
  disabled: boolean;
  onChange: (type: MovementType) => void;
};

const TONE = {
  income: { text: color.money.income, surface: color.money.incomeSurface },
  expense: { text: color.money.expense, surface: color.money.expenseSurface },
} as const;

/** Picks whether the movement being recorded is an expense or an income. */
export function MovementTypeSwitch({ value, disabled, onChange }: MovementTypeSwitchProps) {
  const t = useT();
  const options = MOVEMENT_TYPES.map((type) => ({
    value: type,
    label: t.movements.types[type],
    icon: MONEY_ICON[type],
    tone: TONE[type],
  }));
  return <SegmentedControl value={value} options={options} disabled={disabled} onChange={onChange} />;
}
