import { SettingsProviders } from '@/test/providers';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { PaydayRow } from './payday-row';

// The native picker can't render in Jest: this one "picks" the given date, or is dismissed.
jest.mock('@react-native-community/datetimepicker', () => {
  const { Pressable, Text } = require('react-native');
  return function MockPicker({ value, onValueChange, onDismiss }: any) {
    return (
      <>
        <Text>{`picker at ${value.getDate()}`}</Text>
        <Pressable accessibilityLabel="pick" onPress={() => onValueChange({}, new Date(2026, 11, 25))} />
        <Pressable accessibilityLabel="dismiss" onPress={onDismiss} />
      </>
    );
  };
});

const renderRow = (payday: number | null, onPick = jest.fn()) =>
  render(<PaydayRow payday={payday} onPick={onPick} />, { wrapper: SettingsProviders });

it('says the payday is not set', async () => {
  await renderRow(null);

  expect(screen.getByLabelText('Día de pago: Sin definir')).toBeOnTheScreen();
});

it('opens the picker on the saved day, reports the picked one and announces it', async () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  const onPick = jest.fn(async () => {});
  await renderRow(31, onPick);

  await fireEvent.press(screen.getByLabelText('Día de pago: Día 31'));
  expect(screen.getByText('picker at 31')).toBeOnTheScreen();
  await fireEvent.press(screen.getByLabelText('pick'));

  expect(onPick).toHaveBeenCalledWith(25);
  expect(announce).toHaveBeenCalledWith('Día de pago guardado: día 25');
  expect(screen.queryByLabelText('pick')).toBeNull();
});

it('keeps the payday when the picker is dismissed', async () => {
  const onPick = jest.fn();
  await renderRow(30, onPick);

  await fireEvent.press(screen.getByLabelText('Día de pago: Día 30'));
  await fireEvent.press(screen.getByLabelText('dismiss'));

  expect(onPick).not.toHaveBeenCalled();
  expect(screen.queryByLabelText('dismiss')).toBeNull();
});
