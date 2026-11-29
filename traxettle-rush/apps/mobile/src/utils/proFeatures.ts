/**
 * What Pro includes, as shown on the upgrade screen, the Profile row, after a purchase and in Help.
 * "Group pools" appears only when "Several of us" is released (`useContributorPoolsAvailable`,
 * design doc §12), so the lists never advertise something users can't open yet.
 */
import { GROUP_POOLS_PRO_FEATURE } from '@traxettle/shared';

export interface ProFeature {
  icon: string;
  title: string;
  desc: string;
}

const BASE_FEATURES: ProFeature[] = [
  {
    icon: '✨',
    title: 'No Ads — Even in Free Version',
    desc: 'Traxettle is completely ad-free. No banners, no pop-ups, no interruptions — ever.',
  },
  {
    icon: '📅',
    title: 'Unlimited Events',
    desc: 'Free plan is limited to 3 events. Go Pro for unlimited events.',
  },
  {
    icon: '💱',
    title: 'Multi-Currency Settlement',
    desc: 'Settle an event in a different currency from its expenses, at a rate you set or the end-of-day rate.',
  },
  {
    icon: '🌍',
    title: 'Expenses in Another Currency',
    desc: 'Enter a cost in the currency you paid in; it is converted to the event’s currency. Everyone in the events you create can use it.',
  },
  {
    icon: '📊',
    title: 'Analytics (Coming soon)',
    desc: 'We’re rebuilding analytics for a future major release to make it more accurate, more useful, and easier to understand.',
  },
  {
    icon: '⚡',
    title: 'Priority Support',
    desc: 'Get faster responses and early access to new features.',
  },
];

/** The upgrade screen's list: group pools go right after the currency features when released. */
export function proFeatureList(groupPools: boolean): ProFeature[] {
  if (!groupPools) return BASE_FEATURES;
  const at = BASE_FEATURES.findIndex((f) => f.title === 'Expenses in Another Currency') + 1;
  return [...BASE_FEATURES.slice(0, at), { icon: '👥', ...GROUP_POOLS_PRO_FEATURE }, ...BASE_FEATURES.slice(at)];
}

/** The Profile "Upgrade to Pro" row, before the price. */
export function proSummaryLine(groupPools: boolean): string {
  return groupPools ? 'Unlimited events, group pools, multi-currency & more' : 'Unlimited events, multi-currency & more';
}

/** Shown once a purchase is confirmed by the server. */
export function proReadyMessage(groupPools: boolean): string {
  return groupPools
    ? 'You now have access to all Pro features, including group pools, multi-currency settlement and expenses in other currencies.'
    : 'You now have access to all Pro features including multi-currency settlement.';
}

/** The Help screen's pooling card. "Just me" budgets are free; "Several of us" is Pro once released. */
export function poolingHelpCard(groupPools: boolean): ProFeature & { tag?: string } {
  return groupPools
    ? {
      icon: '👛',
      title: 'Pool Money',
      desc: 'Collect money up front and spend from it. "Just me" budgets are free; "Several of us" pools (trip kitty, shared fund, club treasury, collection) need Pro for the person who creates them. Everyone else joins free. The organiser can choose who spends and who approves spends.',
    }
    : {
      icon: '👛',
      title: 'Pool Money — Just Me',
      desc: 'Fund a budget yourself: the people you allow pay from it or claim their own money back, and you approve each spend.',
    };
}

/** The Help screen's "For Tour Organisers" section: a short intro, the cards, and a closing note. */
export interface TourOrganiserHelp {
  intro: string;
  cards: Array<ProFeature & { tag?: string }>;
  note: string;
}

/**
 * How a tour operator or group leader can use Traxettle, matching the web user guide's
 * "For Tour Organisers" section. The travellers' kitty is a "Several of us" pool, so it's listed
 * only where group pools are available.
 */
export function tourOrganiserHelp(groupPools: boolean): TourOrganiserHelp {
  const cards: Array<ProFeature & { tag?: string }> = [
    {
      icon: '🧳',
      title: 'Company-Funded Tours',
      desc: 'Pool money → Just me (free). Put in the tour’s float and name your guides as spenders, each with an optional limit. Guides record each spend with a receipt, claim back what they pay themselves, and return what they don’t spend. The ledger and exports give your accounts a full record.',
    },
  ];
  if (groupPools) {
    cards.push({
      icon: '🎟️',
      title: 'Travellers Chip In',
      desc: 'Pool money → Several of us → Kitty, or Collection if the money must be in first. Each traveller pays in for tips, entry fees and shared meals. Make the guide the only spender and choose which spends need approval. What’s left is refunded fairly at the end. Only you need Pro; travellers join free.',
      tag: 'PRO',
    });
  }
  cards.push(
    {
      icon: '➕',
      title: 'Optional Extras & Families',
      desc: 'Split an excursion or upgrade only among the travellers who took it. Add a family or couple as a group, so they count as one unit and one person pays for them all.',
    },
    {
      icon: '🌐',
      title: 'Tours Abroad',
      desc: 'Enter each cost in the local currency; it’s converted to the tour’s currency and both amounts are shown. You can also settle in the travellers’ home currency at a rate you set.',
      tag: 'PRO',
    },
    {
      icon: '🧑‍💼',
      title: 'Your Team & Many Tours',
      desc: 'Make other staff admins of the event, and name a manager to approve spends and claims. The free plan allows 3 events at a time; Pro gives unlimited events.',
    },
  );
  return {
    intro: 'Run each tour departure as its own event, and invite your staff and travellers.',
    cards,
    note: 'Traxettle records payments; it doesn’t take or send money. Bookings, package prices and invoices stay in your usual tools.',
  };
}
