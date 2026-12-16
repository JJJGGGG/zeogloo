import { AmountInput } from '@/components/ui/amount-input';
import { AppText } from '@/components/ui/app-text';
import { MoneyText } from '@/components/ui/money-text';
import { useLanguageSetting } from '@/hooks/use-language-setting';
import { categoryLabel, type Messages, useT } from '@/i18n';
import { color, compactMaxFontScale, minTouchTarget, radius, space, type } from '@/theme';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { type ComponentRef, type ReactNode, useRef } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { HelperText } from 'react-native-paper';
import { amountFieldText, CATEGORIES, type MovementFieldErrors, type MovementType } from '../model';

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
      <AppText variant="caption" tone="tertiary">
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
  return (
    <RowError error={error}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value}`}
        accessibilityHint={t.confirmation.editHint}
        onPress={onEdit}
        style={({ pressed }) => [styles.reviewRow, pressed && { backgroundColor: color.surface.muted }]}>
        <RowLabel label={label} />
        <AppText variant="bodyStrong" style={styles.flex}>
          {value}
        </AppText>
        <RowPencil />
      </Pressable>
    </RowError>
  );
}

function RowLabel({ label }: { label: string }) {
  return (
    <AppText variant="caption" tone="tertiary" style={styles.reviewLabel}>
      {label}
    </AppText>
  );
}

function RowPencil() {
  return <MaterialCommunityIcons name="pencil-outline" size={18} color={color.text.secondary} />;
}

/** A card row with its error under it; the error takes space only when there is one. */
function RowError({ error, children }: { error?: string; children: ReactNode }) {
  return (
    <View>
      {children}
      {error && <HelperText type="error">{error}</HelperText>}
    </View>
  );
}

type AmountReviewProps = { amount: number; type: MovementType; onEdit: () => void };

/** The amount while its input is closed: large, and opening it when pressed. */
export function AmountReview({ amount, type: direction, onEdit }: AmountReviewProps) {
  const t = useT();
  const { language } = useLanguageSetting();
  return (
    <Pressable accessibilityRole="button" accessibilityHint={t.confirmation.editAmountHint} onPress={onEdit} style={styles.amount}>
      {/* Never masked: the user is reviewing this amount. */}
      <MoneyText amount={amount} direction={direction} language={language} masked={false} size="display" />
      <MaterialCommunityIcons name="pencil-outline" size={18} color={color.text.secondary} />
    </Pressable>
  );
}

type AmountEditorProps = {
  value: string;
  type: MovementType;
  error?: string;
  autoFocus: boolean;
  onChange: (amount: string) => void;
  onBlur: () => void;
};

export function AmountEditor({ value, type: direction, error, autoFocus, onChange, onBlur }: AmountEditorProps) {
  const t = useT();
  const { language } = useLanguageSetting();
  return (
    <RowError error={error}>
      <AmountInput
        value={value}
        direction={direction}
        language={language}
        label={t.confirmation.fields.amount}
        accessibilityLabel={t.confirmation.amountOf[direction]}
        invalid={!!error}
        autoFocus={autoFocus}
        onChangeText={(typed) => onChange(amountFieldText(typed))}
        onBlur={onBlur}
      />
    </RowError>
  );
}

type NameEditorProps = {
  value: string;
  error?: string;
  autoFocus: boolean;
  onChange: (name: string) => void;
  onBlur: () => void;
};

/** The name's row while it is edited: the same row, with the value typed in place. */
export function NameEditor({ value, error, autoFocus, onChange, onBlur }: NameEditorProps) {
  const t = useT();
  const label = t.confirmation.fields.name;
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  return (
    <RowError error={error}>
      {/* The label and pencil are part of the field: without this, a tap on them would reach the card and close it. */}
      <Pressable accessible={false} onPress={() => input.current?.focus()} style={styles.reviewRow}>
        <RowLabel label={label} />
        <TextInput
          ref={input}
          accessibilityLabel={label}
          value={value}
          onChangeText={onChange}
          onBlur={onBlur}
          autoFocus={autoFocus}
          selectionColor={color.text.accent}
          style={[type.bodyStrong, styles.input, { borderBottomColor: error ? color.status.danger.text : color.border.strong }]}
        />
        <RowPencil />
      </Pressable>
    </RowError>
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
  input: { flex: 1, minHeight: minTouchTarget, padding: 0, color: color.text.primary, borderBottomWidth: 2 },
  amount: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: minTouchTarget, paddingVertical: space[2] },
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
