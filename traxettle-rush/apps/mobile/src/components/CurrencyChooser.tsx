import React, { useMemo, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { POPULAR_CURRENCIES, currenciesPopularFirst, currencyName, searchCurrencies } from '@traxettle/shared';
import { useTheme } from '../context/ThemeContext';
import { fontSizes, radii, spacing } from '../theme';

/**
 * TA-16: the seven popular currencies as chips, plus "More…", which opens a list of every
 * ISO 4217 currency you can filter by code or name. A currency picked from the list joins the
 * chips as the selected one.
 *
 * Test IDs: `${testIDPrefix}-${code}` for each chip, `${testIDPrefix}-more` for "More…", and in the
 * list `${testIDPrefix}-search`, `${testIDPrefix}-option-${code}`, `${testIDPrefix}-close`.
 */
export interface CurrencyChooserProps {
  testIDPrefix: string;
  value: string;
  onChange: (code: string) => void;
  /** A currency not to offer, e.g. the expense currency when choosing the settlement one. */
  exclude?: string;
  /** Chips shown before the currencies, e.g. "Same". */
  leading?: React.ReactNode;
  /** The list's heading, e.g. "Expense currency". */
  title: string;
}

const ALL_POPULAR_FIRST = currenciesPopularFirst();

export function CurrencyChooser({ testIDPrefix, value, onChange, exclude, leading, title }: CurrencyChooserProps) {
  const { colors } = useTheme().theme;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const popular = POPULAR_CURRENCIES.filter((c) => c !== exclude);
  // A currency chosen from the full list shows as a chip after the popular ones.
  const extra = value && value !== exclude && !(POPULAR_CURRENCIES as readonly string[]).includes(value) ? [value] : [];
  const results = useMemo(
    () => searchCurrencies(query, ALL_POPULAR_FIRST).filter((c) => c.code !== exclude),
    [query, exclude],
  );

  const close = () => {
    setOpen(false);
    setQuery('');
  };
  const pick = (code: string) => {
    onChange(code);
    close();
  };

  const chip = (code: string, label: string, selected: boolean, onPress: () => void, testID: string, a11yLabel?: string) => (
    <TouchableOpacity
      key={testID}
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={a11yLabel}
      style={[styles.chip, { borderColor: colors.border, backgroundColor: colors.surface }, selected && { borderColor: colors.primary, backgroundColor: colors.primary + '15' }]}
      onPress={onPress}
    >
      <Text style={[styles.chipText, { color: colors.text }, selected && { color: colors.primary, fontWeight: '600' }]}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <>
      <View style={styles.chipRow}>
        {leading}
        {[...popular, ...extra].map((code) => chip(code, code, value === code, () => onChange(code), `${testIDPrefix}-${code}`, `${code}, ${currencyName(code)}`))}
        <TouchableOpacity
          testID={`${testIDPrefix}-more`}
          accessibilityRole="button"
          accessibilityLabel={`More currencies for ${title.toLowerCase()}`}
          style={[styles.chip, { borderColor: colors.primary, backgroundColor: colors.surface, borderStyle: 'dashed' }]}
          onPress={() => setOpen(true)}
        >
          <Text style={[styles.chipText, { color: colors.primary, fontWeight: '600' }]}>More…</Text>
        </TouchableOpacity>
      </View>

      <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
        <View style={[styles.overlay, { backgroundColor: 'rgba(0,0,0,0.45)' }]}>
          <View testID={`${testIDPrefix}-sheet`} style={[styles.sheet, { backgroundColor: colors.surface }]}>
            <View style={styles.header}>
              <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
              <TouchableOpacity testID={`${testIDPrefix}-close`} accessibilityRole="button" accessibilityLabel="Close" onPress={close} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Text style={[styles.closeText, { color: colors.primary }]}>Close</Text>
              </TouchableOpacity>
            </View>
            <TextInput
              testID={`${testIDPrefix}-search`}
              accessibilityLabel="Search currencies"
              style={[styles.search, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
              value={query}
              onChangeText={setQuery}
              placeholder="Search by code or name, e.g. SGD or rupiah"
              placeholderTextColor={colors.muted}
              autoCapitalize="none"
              autoCorrect={false}
              clearButtonMode="while-editing"
              returnKeyType="done"
            />
            <ScrollView keyboardShouldPersistTaps="handled" testID={`${testIDPrefix}-list`}>
              {results.length === 0 && (
                <Text testID={`${testIDPrefix}-no-match`} style={[styles.empty, { color: colors.muted }]}>
                  No currency matches “{query.trim()}”
                </Text>
              )}
              {results.map((c) => {
                const selected = c.code === value;
                return (
                  <TouchableOpacity
                    key={c.code}
                    testID={`${testIDPrefix}-option-${c.code}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`${c.code}, ${c.name}`}
                    style={[styles.row, { borderBottomColor: colors.border }, selected && { backgroundColor: colors.primary + '15' }]}
                    onPress={() => pick(c.code)}
                  >
                    <Text style={[styles.rowCode, { color: selected ? colors.primary : colors.text }]}>{c.code}</Text>
                    <Text style={[styles.rowName, { color: colors.textSecondary }]} numberOfLines={1}>{c.name}</Text>
                    {selected && <Text style={{ color: colors.primary, fontWeight: '700' }}>✓</Text>}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.full, borderWidth: 1.5 },
  chipText: { fontSize: fontSizes.sm },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: { height: '85%', borderTopLeftRadius: radii.lg, borderTopRightRadius: radii.lg, padding: spacing.lg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
  title: { fontSize: fontSizes.lg, fontWeight: '700' },
  closeText: { fontSize: fontSizes.md, fontWeight: '600' },
  search: { borderWidth: 1, borderRadius: radii.sm, padding: spacing.md, fontSize: fontSizes.md, marginBottom: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, gap: spacing.md },
  rowCode: { fontSize: fontSizes.md, fontWeight: '700', width: 48 },
  rowName: { flex: 1, fontSize: fontSizes.sm },
  empty: { paddingVertical: spacing.lg, textAlign: 'center' },
});
