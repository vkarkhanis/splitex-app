import React from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { spacing, radii, fontSizes } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { poolingHelpCard, tourOrganiserHelp } from '../utils/proFeatures';
import { useContributorPoolsAvailable } from '../hooks/useContributorPoolsAvailable';

interface FeatureCard {
  icon: string;
  title: string;
  desc: string;
  tag?: string;
}

const FEATURES: FeatureCard[] = [
  {
    icon: '👥',
    title: 'Groups & Group-Level Splitting',
    desc: 'Create groups within an event (e.g. "Family", "Couple") and split expenses at the group level. Every member of a group sees identical shares — no manual math.',
    tag: 'USP',
  },
  {
    icon: '💱',
    title: 'Multi-Currency Settlement (Pro)',
    desc: 'Settle an event in a different currency from its expenses. Traxettle converts the amounts at the rate set on the event, or the end-of-day rate.',
    tag: 'USP',
  },
  {
    icon: '🌍',
    title: 'Expenses in Another Currency (Pro)',
    desc: 'Paid in dollars on a rupee trip? Enter the cost in dollars: Traxettle converts it to the event’s currency at the event’s set rate or today’s rate, and shows both amounts. Works in events whose organiser has Pro.',
    tag: 'PRO',
  },
  {
    icon: '🚫',
    title: 'Completely Ad-Free',
    desc: 'No banners, no pop-ups, no interruptions — ever. Traxettle is 100% ad-free, even on the Free plan.',
    tag: 'USP',
  },
  {
    icon: '📊',
    title: 'Smart Split Types',
    desc: 'Split expenses equally, by ratio, by custom amounts, or on behalf of specific people. Choose the method that fits each expense.',
  },
  {
    icon: '🔒',
    title: 'Private Expenses',
    desc: 'Mark an expense as private so only you can see it. Great for personal purchases during a shared trip.',
  },
  {
    icon: '💳',
    title: 'Payment Methods',
    desc: 'Add your UPI, bank account, PayPal, or Wise details. Payers automatically see your matching-currency methods during settlement.',
  },
  {
    icon: '📩',
    title: 'Invite by Email',
    desc: 'Invite friends to events via email. They join with one tap — no need to share codes or links.',
  },
  {
    icon: '🔄',
    title: 'Real-Time Sync',
    desc: 'All changes sync instantly across devices. Add an expense on your phone and everyone sees it immediately.',
  },
  {
    icon: '📦',
    title: 'Event Lifecycle',
    desc: 'Events move through Active → Settled → Closed stages. Once settled, balances are locked. Close events when fully paid to archive them.',
  },
  {
    icon: '📈',
    title: 'Analytics (Coming soon)',
    desc: 'We’re rebuilding analytics for a future major release to make it more accurate, more useful, and easier to understand.',
  },
  {
    icon: '⚡',
    title: 'Priority Support (Pro)',
    desc: 'Pro members get faster responses and early access to new features.',
    tag: 'PRO',
  },
];

const TIPS = [
  'Tap your avatar on the Dashboard to access Profile, Invitations, Closed Events, and more.',
  'Use Groups to avoid splitting individually — great for families or couples sharing a single share.',
  'With Pro, an event can settle in another currency, and costs can be entered in the currency you paid in. Traxettle converts them to the event’s currency.',
  'Mark expenses as "On Behalf" when one person pays for specific others.',
  'Pull down on any list to refresh data from the server.',
];

export default function HelpScreen() {
  const { theme } = useTheme();
  const groupPools = useContributorPoolsAvailable();
  // Pooling sits after groups; it mentions "Several of us" as Pro only once released (§12).
  const pooling = poolingHelpCard(groupPools);
  const features: FeatureCard[] = [FEATURES[0], pooling, ...FEATURES.slice(1)];
  const tours = tourOrganiserHelp(groupPools);
  const c = theme.colors;

  const renderCard = (f: FeatureCard, key: string) => (
    <View key={key} style={[styles.featureCard, { backgroundColor: c.surface, shadowColor: c.black }]}>
      <View style={styles.featureHeader}>
        <Text style={styles.featureIcon}>{f.icon}</Text>
        <View style={{ flex: 1 }}>
          <Text style={[styles.featureTitle, { color: c.text }]}>{f.title}</Text>
        </View>
        {f.tag && (
          <View style={[
            styles.featureTag,
            { backgroundColor: f.tag === 'USP' ? c.primary + '15' : c.warning + '18' },
          ]}>
            <Text style={[
              styles.featureTagText,
              { color: f.tag === 'USP' ? c.primary : c.warning },
            ]}>{f.tag}</Text>
          </View>
        )}
      </View>
      <Text style={[styles.featureDesc, { color: c.textSecondary }]}>{f.desc}</Text>
    </View>
  );

  return (
    <ScrollView style={[styles.container, { backgroundColor: c.background }]} contentContainerStyle={styles.content}>
      {/* Hero */}
      <View style={styles.hero}>
        <Text style={styles.heroIcon}>🧾</Text>
        <Text style={[styles.heroTitle, { color: c.text }]}>Welcome to Traxettle</Text>
        <Text style={[styles.heroSub, { color: c.textSecondary }]}>
          The smartest way to split expenses with friends, family, and groups — across currencies, without ads.
        </Text>
      </View>

      {/* Features */}
      <Text style={[styles.sectionTitle, { color: c.text }]}>Features</Text>
      {features.map((f, i) => renderCard(f, `feature-${i}`))}

      {/* For tour organisers */}
      <View testID="help-tour-organisers">
        <Text style={[styles.sectionTitle, { color: c.text, marginTop: spacing.xl }]}>For Tour Organisers</Text>
        <Text style={[styles.sectionIntro, { color: c.textSecondary }]}>{tours.intro}</Text>
        {tours.cards.map((f, i) => renderCard(f, `tour-${i}`))}
        <View style={[styles.tipRow, { borderLeftColor: c.warning }]}>
          <Text style={[styles.tipText, { color: c.textSecondary }]}>{tours.note}</Text>
        </View>
      </View>

      {/* Tips */}
      <Text style={[styles.sectionTitle, { color: c.text, marginTop: spacing.xl }]}>Quick Tips</Text>
      {TIPS.map((tip, i) => (
        <View key={i} style={[styles.tipRow, { borderLeftColor: c.primary }]}>
          <Text style={[styles.tipText, { color: c.textSecondary }]}>{tip}</Text>
        </View>
      ))}

      <View style={{ height: spacing.xxxl * 2 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: spacing.xl },
  hero: { alignItems: 'center', marginBottom: spacing.xl, paddingTop: spacing.md },
  heroIcon: { fontSize: 48, marginBottom: spacing.md },
  heroTitle: { fontSize: fontSizes.xxl, fontWeight: '800', marginBottom: spacing.xs },
  heroSub: { fontSize: fontSizes.sm, textAlign: 'center', lineHeight: 20, paddingHorizontal: spacing.lg },
  sectionTitle: { fontSize: fontSizes.lg, fontWeight: '700', marginBottom: spacing.md },
  sectionIntro: { fontSize: fontSizes.sm, lineHeight: 20, marginTop: -spacing.xs, marginBottom: spacing.md },
  featureCard: {
    borderRadius: radii.md,
    padding: spacing.lg,
    marginBottom: spacing.sm,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  featureHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  featureIcon: { fontSize: 24 },
  featureTitle: { fontSize: fontSizes.sm, fontWeight: '700' },
  featureTag: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.full,
  },
  featureTagText: { fontSize: fontSizes.xs, fontWeight: '800' },
  featureDesc: { fontSize: fontSizes.sm, lineHeight: 20, paddingLeft: 24 + spacing.sm },
  tipRow: {
    borderLeftWidth: 3,
    paddingLeft: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.sm,
  },
  tipText: { fontSize: fontSizes.sm, lineHeight: 20 },
});
