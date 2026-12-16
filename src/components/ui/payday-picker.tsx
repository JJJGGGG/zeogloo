import { latestDateWithDay } from '@/domain/dates';
import DateTimePicker from '@react-native-community/datetimepicker';

type PaydayPickerProps = {
  payday: number | null;
  onPick: (day: number) => void;
  /** Runs when the picker is done, whether or not a day was picked. */
  onClose: () => void;
};

/** The native date picker used to choose a day of the month: only the picked date's day counts. */
export function PaydayPicker({ payday, onPick, onClose }: PaydayPickerProps) {
  const today = new Date();
  return (
    <DateTimePicker
      // A date that really has that day, so a 31 isn't shown, and then saved, as a 30.
      value={latestDateWithDay(payday ?? today.getDate(), today)}
      mode="date"
      onValueChange={(_, selected) => {
        onClose();
        onPick(selected.getDate());
      }}
      onDismiss={onClose}
    />
  );
}
