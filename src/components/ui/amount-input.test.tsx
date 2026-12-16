import { fireEvent, render, screen } from '@testing-library/react-native';
import { AmountInput } from './amount-input';

async function renderInput(value: string, direction: 'income' | 'expense' = 'expense') {
  const onChangeText = jest.fn();
  await render(
    <AmountInput
      value={value}
      direction={direction}
      language="es"
      label="Monto"
      accessibilityLabel="Monto del gasto"
      invalid={false}
      autoFocus={false}
      onChangeText={onChangeText}
      onBlur={jest.fn()}
    />,
  );
  return { onChangeText };
}

describe('AmountInput', () => {
  it.each([
    ['expense', '−$'],
    ['income', '+$'],
  ] as const)('shows the sign and currency of an %s', async (direction, prefix) => {
    await renderInput('', direction);
    expect(screen.getByText(prefix)).toBeTruthy();
  });

  it('groups the digits and keeps the cursor at the end', async () => {
    await renderInput('1234567');

    const input = screen.getByLabelText('Monto del gasto');
    expect(input.props.value).toBe('1.234.567');
    expect(input.props.selection).toEqual({ start: 9, end: 9 });
  });

  it('stays empty with no digits', async () => {
    await renderInput('');
    expect(screen.getByLabelText('Monto del gasto').props.value).toBe('');
  });

  it('reports what is typed', async () => {
    const { onChangeText } = await renderInput('45');

    await fireEvent.changeText(screen.getByLabelText('Monto del gasto'), '450');

    expect(onChangeText).toHaveBeenCalledWith('450');
  });
});
