import { getPaydaySetting, savePaydaySetting } from '@/utils/settings/payday-setting';
import { createContext, ReactNode, useContext, useState } from 'react';

interface PaydaySettingContextProps {
  /** The day of the month the user is paid, or null until they set it. */
  payday: number | null;
  setPayday: (day: number) => Promise<void>;
}

const PaydaySettingContext = createContext<PaydaySettingContextProps | undefined>(undefined);

export function PaydaySettingProvider({ children }: { children: ReactNode }) {
  const [payday, setPaydayState] = useState<number | null>(getPaydaySetting);

  const setPayday = async (day: number) => {
    await savePaydaySetting(day);
    setPaydayState(day);
  };

  return (
    <PaydaySettingContext.Provider value={{ payday, setPayday }}>
      {children}
    </PaydaySettingContext.Provider>
  );
}

export function usePaydaySetting() {
  const context = useContext(PaydaySettingContext);
  if (!context) throw new Error('usePaydaySetting must be executed inside a PaydaySettingProvider.');
  return context;
}
