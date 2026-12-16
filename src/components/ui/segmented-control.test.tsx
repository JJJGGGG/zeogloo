import { color } from '@/theme';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SegmentedControl } from './segmented-control';

const tone = { text: color.money.expense, surface: color.money.expenseSurface };

const textColor = (label: string) => StyleSheet.flatten(screen.getByText(label).props.style).color;

describe('SegmentedControl', () => {
  it('reports the pressed option', async () => {
    const onChange = jest.fn();
    await render(<SegmentedControl value="a" options={[{ value: 'a', label: 'Uno' }, { value: 'b', label: 'Dos' }]} onChange={onChange} />);

    await fireEvent.press(screen.getByLabelText('Dos'));

    expect(onChange).toHaveBeenCalledWith('b');
  });

  it('marks the selected option with a check when it has no icon', async () => {
    await render(<SegmentedControl value="a" options={[{ value: 'a', label: 'Uno' }]} onChange={jest.fn()} />);

    expect(screen.getByTestId('a-check-icon')).toBeTruthy();
  });

  it('keeps an option icon instead of the check when it is selected', async () => {
    await render(<SegmentedControl value="a" options={[{ value: 'a', label: 'Uno', icon: 'check' }]} onChange={jest.fn()} />);

    expect(screen.getByTestId('a-icon')).toBeTruthy();
    expect(screen.queryByTestId('a-check-icon')).toBeNull();
  });

  it('colors an option with its tone only while it is selected', async () => {
    const options = [
      { value: 'a', label: 'Uno', tone },
      { value: 'b', label: 'Dos', tone },
    ];
    await render(<SegmentedControl value="a" options={options} onChange={jest.fn()} />);

    expect(textColor('Uno')).toBe(tone.text);
    expect(textColor('Dos')).not.toBe(tone.text);
  });
});
