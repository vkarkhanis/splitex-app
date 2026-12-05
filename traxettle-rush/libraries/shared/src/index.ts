export { isStrongPassword, PASSWORD_RULE_MESSAGE } from './passwordRules';
export * from './pool';
export * from './pool-math';
export * from './pool-ui';
export * from './expense-visibility';
export * from './currencies';
import { currencyExponent } from './pool';
import { POPULAR_CURRENCIES } from './currencies';
import type { PopularCurrency } from './currencies';
import type {
  CreatePoolConfigDto,
  EventFundingModel,
  ExpenseFundingSource,
  PoolConfig,
  PoolDrawState,
  PoolExpenseFlag,
  PoolPaidFrom,
} from './pool';

// User Types
export interface User {
  id: string;
  email: string;
  phoneNumber: string;
  displayName: string;
  photoURL?: string;
  authProviders: ('email' | 'google' | 'apple' | 'microsoft' | 'phone')[];
  preferences: UserPreferences;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserPreferences {
  notifications: boolean;
  currency: string;
  timezone: string;
}

export type PlanTier = 'free' | 'pro';
export type EntitlementStatus = 'active' | 'grace_period' | 'billing_retry' | 'expired' | 'revoked';
export type EntitlementSource = 'revenuecat' | 'manual_override' | 'system';

export interface UserCapabilities {
  multiCurrencySettlement: boolean;
  /** Create "Several of us" (group) pools (design doc §12). Absent from servers before Phase 2 ⇒ false. */
  contributorPools?: boolean;
}

/**
 * Pro that is paid up (or inside the store's grace period). The API applies this one rule to
 * every Pro limit; apps use it on profile data so they never offer what the API will refuse.
 * A lapsed subscription can still read `tier: 'pro'` with status `expired`.
 */
export function hasActivePro(entitlement: {
  tier?: string | null;
  entitlementStatus?: string | null;
}): boolean {
  if (entitlement.tier !== 'pro') return false;
  const status = entitlement.entitlementStatus || 'active';
  return status === 'active' || status === 'grace_period';
}

export type PaymentMethodType = 'upi' | 'bank' | 'paypal' | 'wise' | 'swift' | 'other';

export interface UserPaymentMethod {
  id: string;
  label: string;
  currency: string;
  type: PaymentMethodType;
  details: string;
  isActive: boolean;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

export interface UserProfile {
  userId: string;
  displayName: string;
  email: string;
  phoneNumber?: string;
  photoURL?: string;
  authProviders?: ('email' | 'google' | 'apple' | 'microsoft' | 'phone')[];
  hasPassword?: boolean;
  tier: PlanTier;
  entitlementStatus: EntitlementStatus;
  entitlementExpiresAt?: Date | string | null;
  entitlementSource?: EntitlementSource;
  internalTester?: boolean;
  capabilities: UserCapabilities;
  preferences: UserPreferences;
  paymentMethods?: UserPaymentMethod[];
}

// Event Types
export interface Event {
  id: string;
  name: string;
  description?: string;
  type: 'trip' | 'event';
  startDate: Date;
  endDate?: Date;
  currency: string;
  /** Currency in which settlements are made (defaults to event currency) */
  settlementCurrency?: string;
  /** How FX rates are determined: 'predefined' = set at event creation, 'eod' = latest EOD rate at settlement time */
  fxRateMode?: 'predefined' | 'eod';
  /** Predefined FX rates: key = "FROM_TO" (e.g. "USD_INR"), value = rate */
  predefinedFxRates?: Record<string, number>;
  /**
   * Computed by the API, not stored: expenses may be entered in another currency and are
   * converted to the event currency (Phase 3). Needs the creator's multi-currency (Pro) capability.
   */
  otherCurrencyExpenses?: boolean;
  status: 'active' | 'review' | 'payment' | 'settled' | 'closed';
  /** Per-entity approval status for settlement review phase */
  settlementApprovals?: Record<string, SettlementApproval>;
  /** True when expenses have been modified after settlement generation but before all approvals */
  settlementStale?: boolean;
  /** Absent ⇒ 'peer_to_peer'. Never written on peer-to-peer events. */
  fundingModel?: EventFundingModel;
  /** Present only when fundingModel is 'pool' or 'hybrid'. */
  poolConfig?: PoolConfig;
  createdBy: string;
  admins: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface EventParticipant {
  userId: string;
  displayName?: string;
  email?: string;
  groupId?: string;
  role: 'admin' | 'member';
  joinedAt: Date;
  invitedBy: string;
  status: 'pending' | 'accepted' | 'declined';
  /** The account was deleted; the record stays (anonymised) because expenses and payments refer to it. */
  deleted?: boolean;
}

/** Shown to other participants in place of a deleted account's name. */
export const DELETED_USER_NAME = 'Deleted user';

/** What is still unsettled for one user in one event (amounts in the event's currency, ≥ 0). */
export interface OutstandingBalance {
  eventId: string;
  eventName: string;
  currency: string;
  /** What the user still owes. */
  owes: number;
  /** What others still owe the user. */
  owed: number;
}

const MONEY_SYMBOLS: Record<string, string> = { USD: '$', EUR: '€', GBP: '£', INR: '₹', JPY: '¥', AUD: 'A$', CAD: 'C$' };

/**
 * "₹1,200.00", with the currency's own number of decimals ("¥15,000", "KWD 1.250"); currencies
 * without a symbol here get their code, e.g. "CHF 5.00".
 */
export function formatMoney(amount: number, currency: string): string {
  const [whole, decimals] = Math.abs(amount).toFixed(currencyExponent(currency)).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const symbol = MONEY_SYMBOLS[currency] ?? `${currency} `;
  return `${amount < 0 ? '-' : ''}${symbol}${grouped}${decimals ? `.${decimals}` : ''}`;
}

/**
 * The warning shown before deleting an account when amounts are still unsettled, or null.
 * Deleting stays possible: it's a reminder, not a block (the app tracks money, it doesn't collect it).
 */
export function accountDeletionWarning(items: OutstandingBalance[]): string | null {
  const lines = items.flatMap((item) => [
    ...(item.owes > 0 ? [`${item.eventName}: you owe ${formatMoney(item.owes, item.currency)}`] : []),
    ...(item.owed > 0 ? [`${item.eventName}: you're owed ${formatMoney(item.owed, item.currency)}`] : []),
  ]);
  if (lines.length === 0) return null;
  return (
    `You still have unsettled amounts:\n${lines.map((line) => `• ${line}`).join('\n')}\n\n` +
    `Deleting your account won't settle them. Others will see you as "${DELETED_USER_NAME}", ` +
    'and an event admin can close these payments as paid or written off.'
  );
}

export interface SettlementApproval {
  approved: boolean;
  approvedAt?: string;
  entityType: 'user' | 'group';
  displayName?: string;
}

export interface CreateEventDto {
  name: string;
  description?: string;
  type: 'trip' | 'event';
  startDate: Date;
  endDate?: Date;
  currency: string;
  settlementCurrency?: string;
  fxRateMode?: 'predefined' | 'eod';
  predefinedFxRates?: Record<string, number>;
  /** Omit for today's split-expenses behaviour. */
  fundingModel?: EventFundingModel;
  pool?: CreatePoolConfigDto;
}

export interface ParticipantDto {
  userId: string;
  role?: 'admin' | 'member';
}

// Group Types
export interface Group {
  id: string;
  eventId: string;
  eventIds?: string[];
  name: string;
  description?: string;
  createdBy: string;
  members: string[];
  representative: string;
  payerUserId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateGroupDto {
  eventId: string;
  name: string;
  description?: string;
  memberIds: string[];
  payerUserId: string;
  representative?: string;
}

// On Behalf Of: payer fronts money for one or more entities; payer's share = 0
export interface OnBehalfOfEntry {
  entityId: string;
  entityType: 'user' | 'group';
}

// Expense Types
export interface Expense {
  id: string;
  eventId: string;
  title: string;
  description?: string;
  amount: number;
  currency: string;
  paidBy: string;
  /** Entities the payer is fronting money for. When set, payer's own split = 0. */
  paidOnBehalfOf?: OnBehalfOfEntry[];
  isPrivate: boolean;
  splitType: 'equal' | 'ratio' | 'custom';
  splits: ExpenseSplit[];
  selectedEntities?: SplitEntity[];
  attachments: string[];
  /** Absent ⇒ 'self' (today's behaviour). */
  fundingSource?: ExpenseFundingSource;
  poolCycleId?: string;
  /** Approval state for pool-funded expenses. Only approved draws deduct. */
  poolDraw?: PoolDrawState;
  /** Limits this expense breached when it was recorded after the fact. */
  poolFlags?: PoolExpenseFlag[];
  /** Date the expense occurred, as a date-only string (YYYY-MM-DD). Falls back to createdAt for legacy records. */
  date?: string;
  /**
   * Entered in another currency (Phase 3): `amount` and `currency` are the converted values in the
   * event currency, used everywhere; these keep what was entered and the rate used.
   */
  originalAmount?: number;
  originalCurrency?: string;
  fxRate?: number;
  /** YYYY-MM-DD of the rate. */
  fxRateDate?: string;
  fxRateSource?: 'predefined' | 'eod';
  createdAt: Date;
  updatedAt: Date;
}

export interface SplitEntity {
  entityType: 'user' | 'group';
  entityId: string;
  name?: string;
}

export interface ExpenseSplit {
  entityType: 'user' | 'group';
  entityId: string;
  amount: number;
  ratio?: number;
}

export interface CreateExpenseDto {
  eventId: string;
  title: string;
  description?: string;
  amount: number;
  currency: string;
  splitType: 'equal' | 'ratio' | 'custom';
  splits: ExpenseSplit[];
  selectedEntities?: SplitEntity[];
  attachments?: string[];
  isPrivate?: boolean;
  paidOnBehalfOf?: OnBehalfOfEntry[];
  /** Omit for 'self'. Pool events require 'pool' or 'pool_reimbursement'. */
  fundingSource?: ExpenseFundingSource;
  /**
   * Pool draws: true when the money has already been spent. Such draws are
   * always recorded (and flagged) even past the overdraft limit.
   */
  alreadyIncurred?: boolean;
  /** Pool spends by anyone but the custodian: paid from pool money they hold, or with the custodian's card/UPI (§9.3). */
  paidFrom?: PoolPaidFrom;
  /** Date the expense occurred (YYYY-MM-DD). Defaults to the current date if omitted. */
  date?: string;
}

// Settlement Types
export interface Balance {
  entityId: string;
  entityType: 'user' | 'group';
  amount: number;
}

export interface Settlement {
  id: string;
  eventId: string;
  fromEntityId: string;
  fromEntityType: 'user' | 'group';
  toEntityId: string;
  toEntityType: 'user' | 'group';
  /** The actual user who must pay (for groups, this is the group payer) */
  fromUserId: string;
  /** The actual user who receives payment (for groups, this is the group payer) */
  toUserId: string;
  /** Amount in the event's expense currency */
  amount: number;
  currency: string;
  /** Amount converted to settlement currency (if different from expense currency) */
  settlementAmount?: number;
  /** The settlement currency (if different from expense currency) */
  settlementCurrency?: string;
  /** FX rate used for conversion (expenseCurrency → settlementCurrency) */
  fxRate?: number;
  /**
   * `netted`: a pool repayment or unpaid claim folded into the event's final settlement plan
   * (design doc §11). It counts as done and can't be paid on its own.
   */
  status: 'pending' | 'initiated' | 'failed' | 'completed' | 'netted';
  paymentMethod?: string;
  paymentId?: string;
  paymentReference?: string;
  payerNote?: string;
  proofUrl?: string;
  checkoutUrl?: string;
  failureReason?: string;
  rejectionReason?: string;
  retryCount?: number;
  payerMarkedAt?: Date;
  payeeConfirmedAt?: Date;
  rejectedAt?: Date;
  payeePaymentMethods?: UserPaymentMethod[];
  auditTrail?: SettlementAuditEntry[];
  /**
   * Absent ⇒ 'standard' (part of the event's settlement plan). Pool legs live
   * alongside the plan without driving the event lifecycle.
   */
  kind?: SettlementKind;
  poolCycleId?: string;
  /** pool_reimbursement: the expense being reimbursed. */
  expenseId?: string;
  /** status 'netted': when it was folded in. */
  nettedAt?: string | null;
  /** status 'netted': the plan it was folded into (the event's `lastSettlementGeneratedAt` then). */
  nettedPlanAt?: string | null;
  initiatedAt?: Date;
  createdAt: Date;
  failedAt?: Date;
  completedAt?: Date;
  /**
   * Closed by an event admin because one side deleted their account: 'paid' records the money
   * changed hands; 'written_off' records it didn't. Either way the payment counts as done.
   */
  closedForDeletedUser?: { outcome: 'paid' | 'written_off'; by: string; at: string };
}

/**
 * The participant who deleted their account on one side of this payment, if any. Such a
 * payment can't finish the usual way (they can't pay or confirm), so an admin may close it.
 */
export function deletedPaymentParty<P extends { userId: string; deleted?: boolean }>(
  leg: Pick<Settlement, 'fromUserId' | 'toUserId'>,
  participants: P[],
): P | null {
  return participants.find((p) => p.deleted && (p.userId === leg.fromUserId || p.userId === leg.toUserId)) ?? null;
}

export type SettlementKind = 'standard' | 'pool_reimbursement' | 'pool_repayment' | 'pool_cycle' | 'pool_member_exit';

/** Legs that belong to an active pool rather than the event's final settlement. */
export function isPoolSideLeg(settlement: { kind?: SettlementKind | null } | null | undefined): boolean {
  const kind = settlement?.kind ?? 'standard';
  return kind === 'pool_reimbursement' || kind === 'pool_repayment' || kind === 'pool_cycle' || kind === 'pool_member_exit';
}

/** What a pool payment is for, in plain words. Null for the event's ordinary settlement payments. */
export function poolLegLabel(settlement: { kind?: SettlementKind | null } | null | undefined): string | null {
  switch (settlement?.kind) {
    case 'pool_reimbursement': return 'Reimbursement';
    case 'pool_repayment': return 'Repayment (spend not approved)';
    case 'pool_member_exit': return 'Leaving settlement';
    case 'pool_cycle': return 'Cycle refund';
    default: return null;
  }
}

/**
 * Pool payments not yet done and still paid on their own. Rows folded into the final settlement
 * (`netted`, MONEY_POOLING_DESIGN.md §11) count as done and are left out.
 */
export function openPoolSideLegs<T extends { kind?: SettlementKind | null; status?: string | null }>(settlements: T[]): T[] {
  return settlements.filter((s) => isPoolSideLeg(s) && s.status !== 'completed' && s.status !== 'terminated' && s.status !== 'netted');
}

/** Shown wherever the final settlement lists pool payments next to its own payments. */
export const POOL_LEGS_PAID_SEPARATELY_NOTE =
  "Pool payments (reimbursements and repayments) are paid on their own. They aren't combined with the other payments.";

/** Shown above pool repayments and claims folded into the final settlement plan (design doc §11). */
export const POOL_LEGS_NETTED_NOTE = "Repayments and unpaid claims are included in these payments. They aren't paid on their own.";

type PoolLegLike = Pick<Settlement, 'kind' | 'status' | 'fromUserId' | 'toUserId'>;

/** Pool payments waiting on a user: ones they must pay, and ones paid to them awaiting their confirmation. */
export function poolPaymentActions<T extends PoolLegLike>(
  settlements: T[],
  userId: string | null | undefined,
): { toPay: T[]; toConfirm: T[] } {
  const legs = userId ? settlements.filter((s) => isPoolSideLeg(s)) : [];
  return {
    toPay: legs.filter((s) => s.fromUserId === userId && (s.status === 'pending' || s.status === 'failed')),
    toConfirm: legs.filter((s) => s.toUserId === userId && s.status === 'initiated'),
  };
}

/**
 * Credit that ExchangeRate-API's free service (open.er-api.com, the API's end-of-day
 * rates) requires on every page that shows its rates.
 */
export const FX_RATES_ATTRIBUTION = {
  text: 'Rates By Exchange Rate API',
  url: 'https://www.exchangerate-api.com',
} as const;

/**
 * Whether any of these settlement legs shows a rate from the end-of-day provider, so the
 * page needs FX_RATES_ATTRIBUTION. Mirrors the API: a predefined event uses the group's own
 * rate for a pair it set (either direction) and the provider for any other pair.
 */
export function showsProviderFxRates(
  event: { fxRateMode?: 'predefined' | 'eod'; predefinedFxRates?: Record<string, number> } | null | undefined,
  legs: Array<Pick<Settlement, 'currency' | 'settlementCurrency' | 'fxRate'>>,
): boolean {
  return legs.some((leg) => {
    if (typeof leg.fxRate !== 'number' || !leg.settlementCurrency || leg.settlementCurrency === leg.currency) {
      return false;
    }
    if (event?.fxRateMode !== 'predefined') return true;
    const rates = event.predefinedFxRates ?? {};
    return !rates[`${leg.currency}_${leg.settlementCurrency}`] && !rates[`${leg.settlementCurrency}_${leg.currency}`];
  });
}

export interface SettlementAuditEntry {
  id: string;
  /** `netted` / `unfolded`: a pool repayment or claim folded into the final plan, or restored when it's re-run (§11). */
  action: 'created' | 'marked_paid' | 'confirmed' | 'rejected' | 'retry_requested' | 'closed_by_admin' | 'netted' | 'unfolded';
  actorUserId: string;
  note?: string;
  referenceId?: string;
  proofUrl?: string;
  statusFrom?: string;
  statusTo?: string;
  createdAt: string;
}

export interface SettlementPlan {
  eventId: string;
  settlements: Settlement[];
  totalTransactions: number;
  totalAmount: number;
}

export interface CreateSettlementDto {
  eventId: string;
  fromEntityId: string;
  fromEntityType: 'user' | 'group';
  toEntityId: string;
  toEntityType: 'user' | 'group';
  amount: number;
  currency: string;
}

// Notification Types
export interface Notification {
  id: string;
  userId: string;
  type: 'expense_added' | 'settlement_requested' | 'event_closed' | 'invitation';
  title: string;
  message: string;
  data?: Record<string, any>;
  read: boolean;
  createdAt: Date;
}

export interface NotificationData {
  [key: string]: any;
}

// Payment Types
export interface PaymentIntent {
  id: string;
  settlementId: string;
  amount: number;
  currency: string;
  status: 'pending' | 'processing' | 'succeeded' | 'failed';
  clientSecret?: string;
}

export interface PaymentResult {
  success: boolean;
  paymentId?: string;
  error?: string;
}

export interface UPIData {
  vpa: string;
  amount: number;
  currency: string;
}

export interface CardData {
  number: string;
  expMonth: number;
  expYear: number;
  cvc: string;
  name: string;
}

export interface PaymentMethod {
  id: string;
  type: 'card' | 'upi' | 'bank_account';
  details: CardData | UPIData | any;
  isDefault: boolean;
}

// Invitation Types
export interface Invitation {
  id: string;
  eventId: string;
  invitedBy: string;
  inviteeEmail?: string;
  inviteePhone?: string;
  inviteeUserId?: string;
  groupId?: string;
  role: 'admin' | 'member';
  status: 'pending' | 'accepted' | 'declined' | 'expired';
  token: string;
  message?: string;
  emailSent?: boolean;
  emailError?: string;
  createdAt: Date;
  expiresAt: Date;
  respondedAt?: Date;
}

export interface CreateInvitationDto {
  eventId: string;
  inviteeEmail?: string;
  inviteePhone?: string;
  inviteeUserId?: string;
  groupId?: string;
  role?: 'admin' | 'member';
  message?: string;
}

export interface UpdateEventDto {
  name?: string;
  description?: string;
  type?: 'trip' | 'event';
  startDate?: Date;
  endDate?: Date;
  currency?: string;
  settlementCurrency?: string;
  fxRateMode?: 'predefined' | 'eod';
  predefinedFxRates?: Record<string, number>;
  status?: 'active' | 'review' | 'payment' | 'settled' | 'closed';
  settlementApprovals?: Record<string, SettlementApproval>;
  settlementStale?: boolean;
}

export interface UpdateGroupDto {
  name?: string;
  description?: string;
  memberIds?: string[];
  payerUserId?: string;
  representative?: string;
}

export interface UpdateExpenseDto {
  title?: string;
  description?: string;
  amount?: number;
  currency?: string;
  splitType?: 'equal' | 'ratio' | 'custom';
  splits?: ExpenseSplit[];
  selectedEntities?: SplitEntity[];
  attachments?: string[];
  isPrivate?: boolean;
  paidOnBehalfOf?: OnBehalfOfEntry[] | null;
  /** Pool draws: see CreateExpenseDto.alreadyIncurred. */
  alreadyIncurred?: boolean;
  /** Pool draws: see CreateExpenseDto.paidFrom. */
  paidFrom?: PoolPaidFrom;
  /** Date the expense occurred (YYYY-MM-DD). */
  date?: string;
}

export enum InvitationStatus {
  PENDING = 'pending',
  ACCEPTED = 'accepted',
  DECLINED = 'declined',
  EXPIRED = 'expired'
}

// Enums
export enum UserRole {
  ADMIN = 'admin',
  MEMBER = 'member'
}

export enum EventType {
  TRIP = 'trip',
  EVENT = 'event'
}

export enum EventStatus {
  ACTIVE = 'active',
  REVIEW = 'review',
  PAYMENT = 'payment',
  SETTLED = 'settled',
  CLOSED = 'closed'
}

export enum ExpenseType {
  SHARED = 'shared',
  PRIVATE = 'private'
}

export enum SplitType {
  EQUAL = 'equal',
  RATIO = 'ratio',
  CUSTOM = 'custom'
}

export enum SettlementStatus {
  PENDING = 'pending',
  INITIATED = 'initiated',
  FAILED = 'failed',
  COMPLETED = 'completed'
}

export enum NotificationType {
  EXPENSE_ADDED = 'expense_added',
  EXPENSE_UPDATED = 'expense_updated',
  EXPENSE_DELETED = 'expense_deleted',
  SETTLEMENT_REQUESTED = 'settlement_requested',
  SETTLEMENT_CALCULATED = 'settlement_calculated',
  EVENT_CLOSED = 'event_closed',
  EVENT_DELETED = 'event_deleted',
  GROUP_DELETED = 'group_deleted',
  INVITATION = 'invitation'
}

export enum PaymentStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  SUCCEEDED = 'succeeded',
  FAILED = 'failed'
}

export enum FxRateMode {
  PREDEFINED = 'predefined',
  EOD = 'eod'
}

/**
 * @deprecated Events can use any currency in `CURRENCIES` (TA-16). These are only the quick picks:
 * use `POPULAR_CURRENCIES`.
 */
export const SUPPORTED_CURRENCIES = POPULAR_CURRENCIES;
/** @deprecated Use `PopularCurrency`. */
export type SupportedCurrency = PopularCurrency;

export interface FxRate {
  from: string;
  to: string;
  rate: number;
  date: string; // ISO date
  source: 'predefined' | 'eod';
}

/** Payment provider routing: determines which gateway to use based on settlement currency */
export enum PaymentProvider {
  RAZORPAY = 'razorpay',  // INR settlements in India
  BILLDESK = 'billdesk',  // INR settlements (pending approval)
  STRIPE = 'stripe',       // International transfers
}

// API Response Types
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  code?: string;
  feature?: string;
}

export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

// Token Types
export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

// Validation Types
export interface ValidationError {
  field: string;
  message: string;
}

export interface LoginRequest {
  identifier: string; // email or phone
  password?: string;
  otp?: string;
  provider?: 'google' | 'apple' | 'microsoft' | 'phone';
}

export interface RegisterRequest {
  email: string;
  phoneNumber: string;
  displayName: string;
  password?: string;
  provider?: 'google' | 'apple' | 'microsoft' | 'phone';
}
