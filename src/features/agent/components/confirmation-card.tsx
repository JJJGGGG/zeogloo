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
  type Draft,
  type DraftFailure,
  type DraftForm,
  type DraftResult,
  type DraftValues,
  editedDraftValues,
  reviewedDraftValues,
  withCardField,
  withSaveFailure,
} from '../model';
import { CategoryPicker, DraftEditForm, fieldErrorTexts, ReviewRow } from './draft-fields';
import { DraftOutcome } from './draft-outcome';

type ConfirmationCardProps = {
  draft: Draft;
  onConfirm: (values: DraftValues) => Promise<DraftResult>;
  onDiscard: () => void;
  onCardChange: (change: (card: CardState) => CardState) => void;
};

/** The card's actions, and its failure banner and field errors in the current language. */
function useDraftCard({ draft, onConfirm, onCardChange }: ConfirmationCardProps) {
  const t = useT();
  const { form, editing, fieldErrors, failure } = draft.card;
  const banners = { invalid: t.confirmation.checkFields, saveFailed: t.confirmation.saveFailed };

  const fail = (result: DraftFailure) => onCardChange((card) => withSaveFailure(card, result));

  async function submit(values: DraftValues) {
    const result = await onConfirm(values);
    if (!result.ok) fail(result);
  }

  async function save() {
    onCardChange((card) => ({ ...card, failure: null }));
    if (!editing) return submit(reviewedDraftValues(draft.values, form));
    const edited = editedDraftValues(draft.values, form);
    if (edited.ok) return submit(edited.values);
    fail({ ok: false, reason: 'invalid', fieldErrors: edited.fieldErrors });
  }

  return {
    form,
    editing,
    errors: fieldErrorTexts(t, fieldErrors),
    message: failure && banners[failure],
    startEditing: () => onCardChange((card) => ({ ...card, editing: true })),
    set: (field: keyof DraftForm) => (value: string) => onCardChange((card) => withCardField(card, field, value)),
    save,
  };
}

export function ConfirmationCard(props: ConfirmationCardProps) {
  const { draft, onDiscard } = props;
  const { language } = useLanguageSetting();
  const t = useT();
  const { editing, startEditing, form, errors, message, set, save } = useDraftCard(props);
  const [pickingDate, setPickingDate] = useState(false);

  if (draft.status === 'saved' || draft.status === 'discarded') return <DraftOutcome draft={draft} />;

  const saving = draft.status === 'saving';
  const categoryPicker = <CategoryPicker value={form.category} error={errors.category} onChange={set('category')} />;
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
      <View style={styles.header}>
        <AppText variant="heading" accessibilityRole="header">
          {t.confirmation.title}
        </AppText>
        <AppText variant="caption" tone="tertiary">
          {t.confirmation.notSavedYet}
        </AppText>
      </View>

      {editing ? (
        <DraftEditForm form={form} errors={errors} onChange={set}>
          {dateRow}
          {categoryPicker}
        </DraftEditForm>
      ) : (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityHint={t.confirmation.editAmountHint}
            onPress={startEditing}
            style={styles.amount}>
            {/* Never masked: the user is reviewing an amount they just dictated. */}
            <MoneyText
              amount={draft.values.amount}
              direction={draft.values.type}
              language={language}
              masked={false}
              size="display"
            />
          </Pressable>
          <View>
            <ReviewRow label={t.confirmation.fields.name} value={draft.values.name} onEdit={startEditing} />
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
        <Button variant="tertiary" label={t.confirmation.discard} onPress={onDiscard} disabled={saving} />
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
