import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Keyboard, StyleSheet, TextInput, View } from 'react-native';
import { SelectionSheet, Sheet } from '../components/SelectionSheet';
import { categoryIconName } from '../components/categoryIcons';
import { CategoryIcon } from '../components/TrackerWidgets';
import { useToast } from '../components/Toast';
import { Action, AppText, Button, EmptyState, Field, Icon, IconButton, Screen, Status, styles } from '../components/ui';
import { useLedger } from '../local/ledger';
import { detectExpensePlace, unavailablePlace, type ExpensePlace } from '../local/expensePlace';
import { dateText, money, parseAmount, type CategoryKey, type Expense } from '../local/model';
import { useTheme } from '../theme/ThemeProvider';
import { categoryAppearance } from '../theme/categoryColors';
import { radius, space, type } from '../theme/tokens';

type FieldName = 'amount' | 'category';

export default function ExpenseForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const ledger = useLedger();
  const existing = id ? ledger.expenses.find(item => item.id === id) : undefined;
  return <ExpenseEditor key={id ?? 'new'} id={id} existing={existing} />;
}

function ExpenseEditor({ id, existing }: { id?: string; existing?: Expense }) {
  const router = useRouter();
  const showToast = useToast();
  const { palette } = useTheme();
  const { saveExpense, deleteExpense, categories, category: findCategory } = useLedger();
  const selectable = categories.filter(item => !item.archived || item.id === existing?.category);
  const [amount, setAmount] = useState(existing ? (existing.amount / 100).toFixed(2) : '');
  const [category, setCategory] = useState<CategoryKey | undefined>(existing?.category);
  const locationRequest = useRef<Promise<ExpensePlace> | undefined>(undefined);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [failure, setFailure] = useState<'save' | 'delete'>();
  const [busy, setBusy] = useState(false);
  const submitted = useRef(false);
  const back = () => router.canGoBack() ? router.back() : router.replace('/expenses');

  useEffect(() => {
    if (id) return;
    locationRequest.current = detectExpensePlace();
  }, [id]);

  async function validateAndSave() {
    if (submitted.current) return;
    const value = parseAmount(amount);
    const nextErrors: typeof errors = {};
    if (!value) nextErrors.amount = 'Enter an amount greater than zero with up to two decimal places.';
    if (!category) nextErrors.category = 'Choose a category.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      if (nextErrors.amount) AccessibilityInfo.announceForAccessibility(nextErrors.amount);
      else AccessibilityInfo.announceForAccessibility('Check the marked fields.');
      return;
    }
    if (!value || !category) return;
    submitted.current = true;
    setBusy(true);
    setFailure(undefined);
    Keyboard.dismiss();
    try {
      const merchant = id ? existing?.merchant ?? unavailablePlace : (await locationRequest.current)?.merchant ?? unavailablePlace;
      const record = await saveExpense({ amount: value, category, merchant, notes }, id);
      back();
      showToast({ title: id ? 'Expense updated' : 'Expense saved',
        detail: `${money(record.amount, true)} · Saved on this device` });
    } catch {
      setFailure('save');
      submitted.current = false;
    } finally {
      setBusy(false);
    }
  }

  async function removeExpense() {
    if (!existing || submitted.current) return;
    submitted.current = true;
    setBusy(true);
    setFailure(undefined);
    try {
      await deleteExpense(existing.id);
      setDeleteOpen(false);
      back();
      showToast({ title: 'Expense deleted', detail: `${money(existing.amount, true)} · Removed from this device` });
    } catch {
      setFailure('delete');
      submitted.current = false;
    } finally {
      setBusy(false);
    }
  }

  function openCategories() {
    setCategoryOpen(false);
    Keyboard.dismiss();
    router.push('/categories');
  }

  return <Screen title={id ? 'Edit expense' : 'Add expense'} subroute form
    subtitle={existing && dateText(existing.date, { month: 'long', day: 'numeric', year: 'numeric' })}
    headerAction={existing && !busy && <IconButton name="trash-2" label="Delete expense" danger onPress={() => {
      Keyboard.dismiss();
      setDeleteOpen(true);
    }} />}>
    {id && !existing ? <EmptyState icon="alert-circle" title="Expense unavailable" message="This expense may have been removed." action="Go back" onPress={back} />
      : <View style={{ gap: space.gutter }}>
        <View style={[local.amountBox, { backgroundColor: palette.selected, borderColor: errors.amount ? palette.danger : palette.line }]}>
          <View style={styles.between}><AppText variant="supporting" tone="muted">Amount</AppText><AppText variant="meta" tone="accent">PHP</AppText></View>
          <View style={styles.inline}>
            <AppText variant="entry" tone="accent">₱</AppText>
            <TextInput accessibilityLabel="Amount in Philippine pesos" inputMode="decimal" keyboardType="decimal-pad" maxLength={12} editable={!busy}
              value={amount} onChangeText={text => { setAmount(text); setErrors(old => ({ ...old, amount: undefined })); }} placeholder="0.00"
              placeholderTextColor={palette.muted} selectionColor={palette.accent}
              style={[styles.flex, type.entry, { color: palette.ink, minHeight: space.control, padding: 0 }]} />
          </View>
          {errors.amount && <AppText variant="supporting" tone="danger">{errors.amount}</AppText>}
        </View>
        <View style={{ gap: space.xs }}>
          <AppText variant="supporting">Category</AppText>
          <Action accessibilityLabel={category ? `Category, ${findCategory(category).label}` : selectable.length ? 'Choose a category' : 'Create a category'} disabled={busy}
            onPress={selectable.length ? () => setCategoryOpen(true) : openCategories}
            style={[styles.input, styles.between, { backgroundColor: palette.surface, borderColor: errors.category ? palette.danger : palette.control }]}>
            {category ? <CategoryIcon category={category} size={30} /> : <Icon name="tag" size={18} />}
            <AppText style={styles.flex} tone={category ? 'ink' : 'muted'}>{category ? findCategory(category).label : selectable.length ? 'Select a category' : 'Create a category'}</AppText>
            <Icon name={selectable.length ? 'chevron-down' : 'chevron-right'} />
          </Action>
          {errors.category && <AppText variant="supporting" tone="danger">{errors.category}</AppText>}
        </View>
        {existing && <View style={{ gap: space.xs }}>
          <AppText variant="supporting">Place</AppText>
          <View style={[styles.input, styles.inline, { backgroundColor: palette.surface, borderColor: palette.control }]}>
            <Icon name="map-pin" size={18} />
            <AppText style={styles.flex}>{existing.merchant}</AppText>
          </View>
          <AppText variant="meta" tone="muted">Original recorded place</AppText>
        </View>}
        <Field label="Item or notes (optional)" value={notes} onChangeText={setNotes} maxLength={500} editable={!busy}
          multiline style={{ minHeight: 76, textAlignVertical: 'top' }} />
        {failure === 'save' && <Status icon="alert-circle" error>Expense couldn’t be saved. Your entries are still here.</Status>}
        <View style={{ gap: space.xs }}>
          <Button label={busy && !deleteOpen ? 'Saving…' : failure === 'save' ? 'Retry save' : 'Save expense'} icon="check" disabled={busy} onPress={validateAndSave} />
          <AppText variant="meta" tone="muted" style={styles.centerText}>
            {id ? 'Saves on this device' : 'Automatically dated when saved · Asia/Manila'}
          </AppText>
        </View>
      </View>}
    {categoryOpen && <SelectionSheet title="Select a category" items={selectable.map(item => item.id)} selected={category} iconFor={key => categoryIconName(findCategory(key).label)}
      colorFor={key => categoryAppearance(findCategory(key), palette).icon}
      label={key => findCategory(key).label} onSelect={value => { setCategory(value); setErrors(old => ({ ...old, category: undefined })); }}
      onClose={() => setCategoryOpen(false)} />}
    {deleteOpen && <Sheet title="Delete expense?" onClose={() => { if (!busy) setDeleteOpen(false); }}>
      <AppText tone="muted">This permanently removes the expense from this device.</AppText>
      {failure === 'delete' && <Status icon="alert-circle" error>The expense couldn’t be deleted. Try again.</Status>}
      <Button kind="danger" label={busy ? 'Deleting…' : 'Delete'} disabled={busy} onPress={removeExpense} />
      <Button kind="secondary" label="Cancel" disabled={busy} onPress={() => setDeleteOpen(false)} />
    </Sheet>}
  </Screen>;
}

const local = StyleSheet.create({
  amountBox: { padding: space.md, gap: space.xs, borderRadius: radius.hero, borderWidth: StyleSheet.hairlineWidth },
});
