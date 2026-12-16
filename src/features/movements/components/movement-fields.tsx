import { AppText } from '@/components/ui/app-text';
import { formatNumber, parseAmount } from '@/domain/money';
import { useLanguageSetting } from '@/hooks/use-language-setting';
import { categoryLabel, type Messages, useT } from '@/i18n';
import { color, compactMaxFontScale, minTouchTarget, radius, space, type } from '@/theme';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { HelperText, TextInput } from 'react-native-paper';
import { amountFieldText, CATEGORIES, type MovementFieldErrors, type MovementForm, type MovementType } from '../model';

type FieldErrors = Partial<Record<keyof MovementFieldErrors, string>>;

/** The message to show under each invalid field, in the current language. */
export function fieldErrorTexts(t: Messages, errors: MovementFieldErrors): FieldErrors {
  return {
    name: errors.name && t.confirmation.fieldErrors.name[errors.name],
    amount: errors.amount && t.confirmation.amountErrors[errors.amount],
    category: errors.category && t.confirmation.fieldErrors.category[errors.category],
    date: errors.date && t.confirmation.fieldErrors.date[errors.date],
  };
}

function CategoryChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={{ top: 6, bottom: 6 }}
      style={[styles.chip, selected && styles.chipSelected]}>
      {selected && <MaterialCommunityIcons name="check" size={14} color={color.text.primary} />}
      <Text maxFontSizeMultiplier={compactMaxFontScale} style={[type.label, { color: color.text.primary }]}>
        {label}
      </Text>
    </Pressable>
  );
}

type CategoryPickerProps = {
  /** Which categories are offered. */
  type: MovementType;
  value: string;
  error?: string;
  onChange: (category: string) => void;
};

/** The category chips; the user must pick one before saving. */
export function CategoryPicker({ type: movementType, value, error, onChange }: CategoryPickerProps) {
  const t = useT();
  return (
    <View>
      <AppText variant="label" tone="secondary">
        {t.confirmation.fields.category}
      </AppText>
      <View style={styles.chips} accessibilityRole="radiogroup">
        {CATEGORIES[movementType].map((c) => (
          <CategoryChip key={c} label={categoryLabel(t, c)} selected={value === c} onPress={() => onChange(c)} />
        ))}
      </View>
      <HelperText type={error ? 'error' : 'info'} visible={!!error || !value}>
        {error ?? t.confirmation.pickCategory}
      </HelperText>
    </View>
  );
}

type ReviewRowProps = { label: string; value: string; error?: string; onEdit: () => void };

export function ReviewRow({ label, value, error, onEdit }: ReviewRowProps) {
  const t = useT();
  const row = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      accessibilityHint={t.confirmation.editHint}
      onPress={onEdit}
      style={({ pressed }) => [styles.reviewRow, pressed && { backgroundColor: color.surface.muted }]}>
      <AppText variant="caption" tone="tertiary" style={styles.reviewLabel}>
        {label}
      </AppText>
      <AppText variant="bodyStrong" style={styles.flex}>
        {value}
      </AppText>
      <MaterialCommunityIcons name="pencil-outline" size={18} color={color.text.secondary} />
    </Pressable>
  );
  if (!error) return row;
  return (
    <View>
      {row}
      <HelperText type="error">{error}</HelperText>
    </View>
  );
}

type MovementEditFormProps = {
  form: MovementForm;
  errors: FieldErrors;
  onChange: (field: keyof MovementForm) => (value: string) => void;
  children: ReactNode;
};

/** The amount and name inputs, shown when the user taps a field; `children` adds the date and category. */
export function MovementEditForm({ form, errors, onChange, children }: MovementEditFormProps) {
  const t = useT();
  const { language } = useLanguageSetting();
  const amountPreview = parseAmount(form.amount);
  return (
    <View style={styles.form}>
      <View>
        <TextInput
          mode="outlined"
          label={t.confirmation.fields.amount}
          value={form.amount}
          onChangeText={(typed) => onChange('amount')(amountFieldText(typed))}
          keyboardType="number-pad"
          error={!!errors.amount}
          right={amountPreview.ok ? <TextInput.Affix text={formatNumber(amountPreview.value, language)} /> : undefined}
        />
        <HelperText type="error" visible={!!errors.amount}>
          {errors.amount}
        </HelperText>
      </View>
      <View>
        <TextInput
          mode="outlined"
          label={t.confirmation.fields.name}
          value={form.name}
          onChangeText={onChange('name')}
          error={!!errors.name}
        />
        <HelperText type="error" visible={!!errors.name}>
          {errors.name}
        </HelperText>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  reviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: minTouchTarget,
    paddingVertical: space[2],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.border.subtle,
  },
  reviewLabel: { width: 72 },
  flex: { flex: 1 },
  form: { gap: space[1] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], marginTop: space[2] },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    minHeight: 36,
    paddingHorizontal: space[3],
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: color.border.strong,
    backgroundColor: color.surface.default,
  },
  chipSelected: { backgroundColor: color.status.success.surface, borderColor: color.text.accent },
});
