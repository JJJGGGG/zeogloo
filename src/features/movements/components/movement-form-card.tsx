import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { InlineBanner } from '@/components/ui/inline-banner';
import { MoneyText } from '@/components/ui/money-text';
import { formatDate, fromIsoDate, toIsoDate } from '@/domain/dates';
import { useLanguageSetting } from '@/hooks/use-language-setting';
import { useT } from '@/i18n';
import { minTouchTarget, space } from '@/theme';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  type CardState,
  editedValues,
  type MovementForm,
  type NewMovement,
  reviewedValues,
  type SaveFailure,
  type SaveResult,
  withCardField,
  withSaveFailure,
} from '../model';
import { CategoryPicker, fieldErrorTexts, MovementEditForm, ReviewRow } from './movement-fields';

type MovementFormCardProps = {
  /** The heading and the line under it; left out where the screen's own header names the card. */
  heading?: { title: string; subtitle: string };
  /** The values the card started from. */
  values: NewMovement;
  card: CardState;
  saving: boolean;
  cancelLabel: string;
  onSave: (values: NewMovement) => Promise<SaveResult>;
  onCancel: () => void;
  onCardChange: (change: (card: CardState) => CardState) => void;
};

/** The card's actions, and its failure banner and field errors in the current language. */
function useMovementCard({ values, card, onSave, onCardChange }: MovementFormCardProps) {
  const t = useT();
  const { form, editing, fieldErrors, failure } = card;
  const banners = { invalid: t.confirmation.checkFields, saveFailed: t.confirmation.saveFailed };

  const fail = (result: SaveFailure) => onCardChange((current) => withSaveFailure(current, result));

  async function submit(saved: NewMovement) {
    const result = await onSave(saved);
    if (!result.ok) fail(result);
  }

  async function save() {
    onCardChange((current) => ({ ...current, failure: null }));
    if (!editing) return submit(reviewedValues(values, form));
    const edited = editedValues(values, form);
    if (edited.ok) return submit(edited.values);
    fail({ ok: false, reason: 'invalid', fieldErrors: edited.fieldErrors });
  }

  return {
    form,
    editing,
    errors: fieldErrorTexts(t, fieldErrors),
    message: failure && banners[failure],
    startEditing: () => onCardChange((current) => ({ ...current, editing: true })),
    set: (field: keyof MovementForm) => (value: string) => onCardChange((current) => withCardField(current, field, value)),
    save,
  };
}

function CardHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <View style={styles.header}>
      <AppText variant="heading" accessibilityRole="header">
        {title}
      </AppText>
      <AppText variant="caption" tone="tertiary">
        {subtitle}
      </AppText>
    </View>
  );
}

/** A movement to review or fill in: nothing is saved until the user presses save. */
export function MovementFormCard(props: MovementFormCardProps) {
  const { heading, values, saving, cancelLabel, onCancel } = props;
  const { language } = useLanguageSetting();
  const t = useT();
  const { editing, startEditing, form, errors, message, set, save } = useMovementCard(props);
  const [pickingDate, setPickingDate] = useState(false);

  const categoryPicker = <CategoryPicker type={values.type} value={form.category} error={errors.category} onChange={set('category')} />;
  const dateRow = (
    <ReviewRow
      label={t.confirmation.fields.date}
      value={formatDate(form.date, language)}
      error={errors.date}
      onEdit={() => setPickingDate(true)}
    />
  );

  return (
    <Card variant="raised" radiusSize="lg" style={styles.card}>
      {heading && <CardHeading {...heading} />}

      {editing ? (
        <MovementEditForm form={form} errors={errors} onChange={set}>
          {dateRow}
          {categoryPicker}
        </MovementEditForm>
      ) : (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityHint={t.confirmation.editAmountHint}
            onPress={startEditing}
            style={styles.amount}>
            {/* Never masked: the user is reviewing this amount. */}
            <MoneyText
              amount={values.amount}
              direction={values.type}
              language={language}
              masked={false}
              size="display"
            />
          </Pressable>
          <View>
            <ReviewRow label={t.confirmation.fields.name} value={values.name} onEdit={startEditing} />
            {dateRow}
          </View>
          {categoryPicker}
        </>
      )}

      {pickingDate && (
        <DateTimePicker
          value={fromIsoDate(form.date)}
          mode="date"
          maximumDate={new Date()}
          onChange={(event, selected) => {
            setPickingDate(false);
            if (event.type === 'set' && selected) set('date')(toIsoDate(selected));
          }}
        />
      )}

      {message && <InlineBanner tone="danger" message={message} />}

      <View style={styles.actions}>
        <Button variant="tertiary" label={cancelLabel} onPress={onCancel} disabled={saving} />
        <Button variant="primary" icon="check" label={t.confirmation.save} onPress={save} loading={saving} disabled={!form.category} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space[3], alignSelf: 'stretch' },
  header: { gap: space[1] },
  amount: { paddingVertical: space[2], minHeight: minTouchTarget, justifyContent: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: space[2] },
});
