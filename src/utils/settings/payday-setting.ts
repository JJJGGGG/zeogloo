import { createSetting } from './create-setting';

/** The day of the month the user is paid (1 to 31), or null until they set it. */
const paydaySetting = createSetting<number | null>(
  'payday',
  (stored) => {
    const day = Number(stored);
    return Number.isInteger(day) && day >= 1 && day <= 31 ? day : null;
  },
  (day) => String(day),
);

export const getPaydaySetting = paydaySetting.get;
export const savePaydaySetting = paydaySetting.save;
