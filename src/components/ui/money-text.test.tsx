import { SettingsProviders } from '@/test/providers';
import { render, screen } from '@testing-library/react-native';
import Storage from 'expo-sqlite/kv-store';
import { MoneyText } from './money-text';

const nbsp = /\s/g;

type Props = Parameters<typeof MoneyText>[0];

async function renderMoney(props: Pick<Props, 'amount'> & Partial<Props>) {
  return render(<MoneyText language="es" masked={false} {...props} />, { wrapper: SettingsProviders });
}

beforeEach(async () => {
  await (Storage as any).clear();
  await Storage.setItem('language', 'es');
});

describe('MoneyText', () => {
  it('renders an expense with a minus sign and a spoken label, not color alone', async () => {
    await renderMoney({ amount: 4500, direction: 'expense' });

    expect(screen.getByText('−$4.500')).toBeTruthy();
    expect(screen.getByLabelText('Gasto de $4.500')).toBeTruthy();
  });

  it('renders income with a plus sign', async () => {
    await renderMoney({ amount: 120000, direction: 'income' });

    expect(screen.getByText('+$120.000')).toBeTruthy();
    expect(screen.getByLabelText('Ingreso de $120.000')).toBeTruthy();
  });

  it.each([
    ['expense', '−••••', 'Gasto, monto oculto'],
    ['income', '+••••', 'Ingreso, monto oculto'],
  ] as const)('hides the figure of an %s when masked, keeping its direction', async (direction, shown, spoken) => {
    await renderMoney({ amount: 4500, direction, masked: true });

    expect(screen.getByText(shown)).toBeTruthy();
    expect(screen.getByLabelText(spoken)).toBeTruthy();
    expect(screen.queryByText(/4\.500/)).toBeNull();
  });

  it.each([
    [558000, false, '$558.000', '$558.000'],
    [-100000, false, '−$100.000', 'menos $100.000'],
    [558000, true, '••••', 'Monto oculto'],
    [-100000, true, '−••••', 'Monto negativo, oculto'],
  ])('shows %d without a direction (masked: %p) as %s', async (amount, masked, shown, spoken) => {
    await renderMoney({ amount, masked });

    expect(screen.getByText(shown)).toBeTruthy();
    expect(screen.getByLabelText(spoken)).toBeTruthy();
  });

  it('formats the amount for the language it is given', async () => {
    await Storage.setItem('language', 'en');
    await renderMoney({ amount: 4500, direction: 'expense', language: 'en' });

    expect(screen.getByLabelText(/^Expense of CLP\s?4,500$/)).toBeTruthy();
  });
});

// Guard against locale data changing the separator character.
it('test locale formats CLP with dots', () => {
  expect(new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP' }).format(4500).replace(nbsp, '')).toBe('$4.500');
});
