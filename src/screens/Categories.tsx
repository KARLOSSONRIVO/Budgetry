import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { categoryIconName } from '../components/categoryIcons';
import { useToast } from '../components/Toast';
import { Action, AppText, Button, EmptyState, Field, Icon, MenuRow, Screen, Section, Status, Surface, styles } from '../components/ui';
import { useLedger } from '../local/ledger';
import type { Category, CategoryColor } from '../local/model';
import { categoryAppearance, categoryColorOptions, legacyCategoryColor } from '../theme/categoryColors';
import { useTheme } from '../theme/ThemeProvider';
import { radius, space } from '../theme/tokens';

export default function Categories() {
  const router = useRouter();
  const showToast = useToast();
  const { palette } = useTheme();
  const { categories, saveCategory, setCategoryArchived } = useLedger();
  const [editor, setEditor] = useState<{ category?: Category }>();
  const [name, setName] = useState('');
  const [color, setColor] = useState<CategoryColor>('green');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const editing = editor?.category;
  const active = categories.filter(item => !item.archived);
  const archived = categories.filter(item => item.archived);
  const preview = categoryAppearance({ style: editing?.style ?? 'other', color }, palette);

  function open(category?: Category) {
    setName(category?.label ?? '');
    setColor(category?.color ?? (category ? legacyCategoryColor[category.style] : 'green'));
    setError('');
    setEditor({ category });
  }

  async function change(action: () => Promise<unknown>, title: string, detail = name.trim()) {
    if (running.current) return;
    setBusy(true);
    running.current = true;
    setError('');
    try {
      await action();
      setEditor(undefined);
      showToast({ title, detail });
    } catch {
      setError('The category couldn’t be saved. Try again.');
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  return <Screen title="Categories" icon="tag" subroute form limit={680}>
    {editor ? <Section title={editing ? 'Edit category' : 'New category'} trailing={<View style={[local.preview, { backgroundColor: preview.background }]}>
      <Icon name={categoryIconName(name)} color={preview.icon} size={24} />
    </View>}>
      <Field label="Category name" value={name} onChangeText={setName} maxLength={50} editable={!busy} />
      <View style={{ gap: space.xs }}>
        <AppText variant="supporting">Category color</AppText>
        <AppText variant="supporting" tone="muted">Used in charts and expenses.</AppText>
        <View style={local.colors} accessibilityRole="radiogroup" accessibilityLabel="Category color">
          {categoryColorOptions.map(option => {
            const selected = color === option.value;
            const appearance = categoryAppearance({ style: 'other', color: option.value }, palette);
            return <Action key={option.value} accessibilityRole="radio" accessibilityLabel={option.label}
              accessibilityState={{ checked: selected, disabled: busy }} disabled={busy} onPress={() => setColor(option.value)}
              style={[local.colorOption, { borderColor: selected ? palette.accent : palette.line, backgroundColor: selected ? palette.selected : palette.surface }]}>
              <View style={[local.swatch, { backgroundColor: option.fill }]}>
                {selected && <Icon name="check" size={16} color={appearance.onFill} />}
              </View>
              <AppText variant="supporting" style={styles.flex}>{option.label}</AppText>
            </Action>;
          })}
        </View>
      </View>
      {error !== '' && <Status icon="alert-circle" error>{error}</Status>}
      <Button label={busy ? 'Saving…' : 'Save category'} disabled={busy} onPress={() => {
        if (!name.trim()) { setError('Enter a category name.'); return; }
        void change(() => saveCategory(name, editing?.id, color), editing ? 'Category updated' : 'Category saved');
      }} />
      {editing && <Button kind="secondary" label={editing.archived ? 'Reactivate category' : 'Archive category'} disabled={busy}
        onPress={() => change(() => setCategoryArchived(editing.id, !editing.archived),
          editing.archived ? 'Category reactivated' : 'Category archived', editing.label)} />}
      {editing && !editing.archived && <Status icon="info">Archived categories stay on past expenses.</Status>}
      <Button kind="secondary" label="Cancel" disabled={busy} onPress={() => setEditor(undefined)} />
    </Section> : <>
      {active.length ? <Section title="Active categories">
        <Surface padded={false}>{active.map((item, index) => <MenuRow key={item.id} first={index === 0}
          icon={categoryIconName(item.label)} iconColor={categoryAppearance(item, palette).icon} title={item.label} onPress={() => open(item)} />)}</Surface>
      </Section> : <EmptyState icon="tag" title="No active categories" message="Create a category to group your expenses." />}
      {archived.length > 0 && <Section title="Archived categories">
        <Surface padded={false}>{archived.map((item, index) => <MenuRow key={item.id} first={index === 0}
          icon={categoryIconName(item.label)} iconColor={categoryAppearance(item, palette).icon} title={item.label} onPress={() => open(item)} />)}</Surface>
      </Section>}
      <View style={{ gap: space.sm }}>
        <Button label="Add category" icon="plus" onPress={() => open()} />
        {router.canGoBack() && <Button label="Done" kind="secondary" onPress={() => router.back()} />}
      </View>
    </>}
  </Screen>;
}

const local = StyleSheet.create({
  preview: { width: 44, height: 44, borderRadius: radius.input, alignItems: 'center', justifyContent: 'center' },
  colors: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  colorOption: { flexBasis: '45%', flexGrow: 1, minHeight: space.touch, padding: space.xs, borderWidth: 1,
    borderRadius: radius.input, flexDirection: 'row', alignItems: 'center', gap: space.xs },
  swatch: { width: 24, height: 24, borderRadius: radius.round, alignItems: 'center', justifyContent: 'center' },
});
