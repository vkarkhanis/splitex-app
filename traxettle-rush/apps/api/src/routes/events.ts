import { Router } from 'express';
import { ApiResponse, CreateEventDto, UpdateEventDto, hasActivePro, isCurrencyCode } from '@traxettle/shared';
import { EventService } from '../services/event.service';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth';
import { emitToEvent } from '../config/websocket';
import { notifyEventParticipants, getUserDisplayName } from '../utils/notification-helper';
import { EmailService } from '../services/email.service';
import { getEventLockStatus, requireActiveEvent } from '../utils/event-guards';
import { db } from '../config/firebase';
import { EntitlementService } from '../services/entitlement.service';
import { PoolError, PoolService } from '../services/pool.service';
import { SettlementService } from '../services/settlement.service';
import { poolCreateSchema } from '../validation/pool.schemas';
import { groupPoolRefusal } from '../utils/pro-gates';
import { ExpenseFxError, ExpenseFxService } from '../services/expense-fx.service';
import { EventAccessError, requireEventAccess } from '../utils/event-access';

const emailService = new EmailService();

const router: Router = Router();
const eventService = new EventService();
const entitlementService = new EntitlementService();
const poolService = new PoolService();
const settlementService = new SettlementService();
const planner = settlementService.calculateSettlementPlan.bind(settlementService);
const expenseFx = new ExpenseFxService();

/** Keep a pool's roster in step after a genuine membership change. Never fails the caller. */
async function syncPoolMembership(eventId: string, actorId: string, change: { joinedUserIds?: string[]; leftUserIds?: string[] }) {
  try {
    const result = await poolService.onMembershipChanged(eventId, actorId, change, planner);
    if (result.action !== 'none') emitToEvent(eventId, 'pool:updated', { reason: result.action, settlementIds: result.settlementIds });
  } catch (err) {
    console.error('Pool membership sync failed:', err);
  }
}

function parseLimit(v: any): number | null {
  const n = Number.parseInt(String(v || ''), 10);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.min(n, 200);
}

const FX_FIELDS = ['currency', 'settlementCurrency', 'fxRateMode', 'predefinedFxRates'] as const;

/** Compares currency and FX values: blank and missing both mean "not set". */
function normalizeFxValue(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value === 'string') return value.trim() || null;
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b));
    return entries.length > 0 ? JSON.stringify(entries) : null;
  }
  return String(value);
}

/**
 * The currency and FX settings an update would actually change. The web and app edit forms send
 * every field, unchanged ones included, so a field counts only if its value differs from the event's.
 */
export function changedFxFields(dto: UpdateEventDto, current: Record<string, any> | null | undefined): string[] {
  return FX_FIELDS.filter((field) => {
    const next = (dto as Record<string, unknown>)[field];
    return next !== undefined && normalizeFxValue(next) !== normalizeFxValue(current?.[field]);
  });
}

/**
 * TA-16: the currency fields that aren't an ISO 4217 code the app knows, or null when both are
 * fine. A blank settlement currency means "same as the expense currency". `only` limits the check
 * to the fields an update actually changes, so an event saved before the check isn't refused for
 * resending its existing values.
 */
export function invalidCurrencyMessage(
  body: Pick<CreateEventDto, 'currency' | 'settlementCurrency'> | UpdateEventDto,
  only?: readonly string[],
): string | null {
  const check = (field: 'currency' | 'settlementCurrency') => !only || only.includes(field);
  const { currency, settlementCurrency } = body as { currency?: unknown; settlementCurrency?: unknown };
  if (check('currency') && currency !== undefined && !isCurrencyCode(currency)) {
    return `"${String(currency).slice(0, 12)}" isn't a supported currency code`;
  }
  const blankSettlement = settlementCurrency === undefined || settlementCurrency === null
    || (typeof settlementCurrency === 'string' && settlementCurrency.trim() === '');
  if (check('settlementCurrency') && !blankSettlement && !isCurrencyCode(settlementCurrency)) {
    return `"${String(settlementCurrency).slice(0, 12)}" isn't a supported settlement currency code`;
  }
  return null;
}

function requiresProForFx(body: CreateEventDto | UpdateEventDto): boolean {
  const hasSettlementCurrency = typeof body.settlementCurrency === 'string' && body.settlementCurrency.trim().length > 0;
  const isDifferentCurrency = hasSettlementCurrency && typeof body.currency === 'string'
    ? body.settlementCurrency !== body.currency
    : hasSettlementCurrency;

  return Boolean(
    isDifferentCurrency ||
    body.fxRateMode !== undefined ||
    body.predefinedFxRates !== undefined,
  );
}

// Get all events for the authenticated user
router.get('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const uid = req.user!.uid;
    const events = await eventService.getUserEvents(uid);
    const filter = String(req.query.filter || 'all');
    const limit = parseLimit(req.query.limit);

    const sorted = [...(events || [])].sort((a: any, b: any) => {
      const at = a?.updatedAt ? Date.parse(String(a.updatedAt)) : (a?.createdAt ? Date.parse(String(a.createdAt)) : 0);
      const bt = b?.updatedAt ? Date.parse(String(b.updatedAt)) : (b?.createdAt ? Date.parse(String(b.createdAt)) : 0);
      if (at !== bt) return bt - at;
      return String(a?.id || '').localeCompare(String(b?.id || ''));
    });

    let out = sorted;
    if (filter === 'active') out = out.filter((e: any) => e?.status && e.status !== 'closed');
    if (filter === 'history') out = out.filter((e: any) => e?.status === 'closed');
    if (limit) out = out.slice(0, limit);

    return res.json({ success: true, data: out } as ApiResponse);
  } catch (err) {
    console.error('GET /events error:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch events' } as ApiResponse);
  }
});

// Email event history to the current user (ignores notification preference)
router.post('/history-email', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const uid = req.user!.uid;
    const recipientEmail = req.user!.email;
    if (!recipientEmail) {
      return res.status(400).json({ success: false, error: 'No email found for this account' } as ApiResponse);
    }
    const events = await eventService.getUserEvents(uid);
    const threeMonthsAgo = Date.now() - (1000 * 60 * 60 * 24 * 31 * 3);
    const history = (events || []).filter((e: any) => {
      if (e?.status !== 'closed') return false;
      const ts = e?.updatedAt ? Date.parse(String(e.updatedAt)) : (e?.createdAt ? Date.parse(String(e.createdAt)) : 0);
      return ts >= threeMonthsAgo;
    });
    history.sort((a: any, b: any) => {
      const at = a?.updatedAt ? Date.parse(String(a.updatedAt)) : 0;
      const bt = b?.updatedAt ? Date.parse(String(b.updatedAt)) : 0;
      return bt - at;
    });

    const esc = (s: any) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const rows = history.map((e: any) => {
      return `<tr>
        <td>${esc(e.name)}</td>
        <td>${esc(e.type)}</td>
        <td>${esc(e.currency)}</td>
        <td>${esc(e.startDate || '')}</td>
        <td>${esc(e.updatedAt || '')}</td>
      </tr>`;
    }).join('');

    const subject = 'Your Traxettle event history';
    const html = `<!doctype html><html><body style="font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Arial,sans-serif;margin:24px;color:#111">
      <h1 style="margin:0 0 6px;font-size:18px">Event history (closed)</h1>
      <div style="color:#666;font-size:12px;margin-bottom:14px">Closed events from the last 3 months: ${history.length}</div>
      <table style="width:100%;border-collapse:collapse;font-size:12px">
        <thead><tr>
          <th style="text-align:left;border:1px solid #e5e7eb;padding:8px;background:#f8fafc">Event</th>
          <th style="text-align:left;border:1px solid #e5e7eb;padding:8px;background:#f8fafc">Type</th>
          <th style="text-align:left;border:1px solid #e5e7eb;padding:8px;background:#f8fafc">Currency</th>
          <th style="text-align:left;border:1px solid #e5e7eb;padding:8px;background:#f8fafc">Start</th>
          <th style="text-align:left;border:1px solid #e5e7eb;padding:8px;background:#f8fafc">Updated</th>
        </tr></thead>
        <tbody>${rows || '<tr><td colspan="5" style="border:1px solid #e5e7eb;padding:8px;color:#666">No closed events.</td></tr>'}</tbody>
      </table>
    </body></html>`;
    const text = `Event history (closed events from the last 3 months: ${history.length})\n\n` + history.map((e: any) => {
      return `- ${e.name} | ${e.type} | ${e.currency} | ${e.startDate || ''} | ${e.updatedAt || ''}`;
    }).join('\n');

    const result = await emailService.sendUserReportEmail({ recipientEmail, subject, html, text });
    if (!result.success) {
      return res.status(500).json({ success: false, error: result.error || 'Failed to send email' } as ApiResponse);
    }
    return res.json({ success: true, data: { sent: true } } as ApiResponse);
  } catch (err: any) {
    console.error('POST /events/history-email error:', err);
    return res.status(500).json({ success: false, error: 'Failed to send event history' } as ApiResponse);
  }
});

// Get a single event by ID
router.get('/:eventId', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const event = await eventService.getEvent(req.params.eventId);
    if (!event) {
      return res.status(404).json({ success: false, error: 'Event not found' } as ApiResponse);
    }
    // Phase 3: whether expenses may be entered in another currency (the creator's multi-currency Pro).
    const otherCurrencyExpenses = await expenseFx.otherCurrencyAllowed(event);
    return res.json({ success: true, data: { ...event, otherCurrencyExpenses } } as ApiResponse);
  } catch (err) {
    console.error('GET /events/:id error:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch event' } as ApiResponse);
  }
});

// What an amount in another currency comes to in the event currency, for the expense form (Phase 3).
router.get('/:eventId/fx-preview', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await requireEventAccess(req.params.eventId, req.user!.uid);
    const event = await eventService.getEvent(req.params.eventId);
    if (!event) return res.status(404).json({ success: false, error: 'Event not found' } as ApiResponse);
    const amount = Number(req.query.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ success: false, error: 'amount must be greater than zero' } as ApiResponse);
    }
    if (!(await expenseFx.otherCurrencyAllowed(event))) {
      return res.status(403).json({
        success: false,
        error: `Expenses in another currency need the organiser to have Pro. Enter the amount in ${event.currency}.`,
        code: 'OTHER_CURRENCY_NOT_ALLOWED',
      } as ApiResponse);
    }
    const from = String(req.query.from || '');
    const quote = await expenseFx.quote(event, from, amount);
    return res.json({ success: true, data: { from: from.toUpperCase(), to: event.currency, ...quote } } as ApiResponse);
  } catch (err) {
    if (err instanceof ExpenseFxError) return res.status(err.status).json({ success: false, error: err.message, code: err.code } as ApiResponse);
    if (err instanceof EventAccessError) return res.status(err.statusCode).json({ success: false, error: err.message } as ApiResponse);
    console.error('GET /events/:id/fx-preview error:', err);
    return res.status(500).json({ success: false, error: 'Failed to get the rate' } as ApiResponse);
  }
});

// Create a new event
router.post('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const uid = req.user!.uid;
    const body = req.body as CreateEventDto;

    if (!body.name || !body.type || !body.startDate || !body.currency) {
      return res.status(400).json({
        success: false,
        error: 'Name, type, startDate, and currency are required'
      } as ApiResponse);
    }

    if (!['trip', 'event'].includes(body.type)) {
      return res.status(400).json({
        success: false,
        error: 'Type must be "trip" or "event"'
      } as ApiResponse);
    }

    const currencyError = invalidCurrencyMessage(body);
    if (currencyError) {
      return res.status(400).json({ success: false, error: currencyError, code: 'CURRENCY_INVALID' } as ApiResponse);
    }

    if (requiresProForFx(body)) {
      try {
        await entitlementService.assertCapability(uid, 'multiCurrencySettlement');
      } catch {
        return res.status(403).json({
          success: false,
          error: 'Multi-currency settlement requires Pro',
          code: 'FEATURE_REQUIRES_PRO',
          feature: 'multi_currency_settlement',
        } as ApiResponse);
      }
    }

    // Free-tier limit: max 3 active or closed events/trips.
    // Same rule as the Pro features: a lapsed subscription (tier still 'pro', status
    // 'expired') counts as free. Missing tier defaults to free.
    const entitlement = await entitlementService.getEntitlement(uid);
    const isMockUser = uid.startsWith('mock-');
    if (!hasActivePro(entitlement) && !isMockUser) {
      const existingEvents = await eventService.getUserEvents(uid);
      const activeOrClosedCount = existingEvents.filter(
        (evt) => evt.status === 'active' || evt.status === 'closed'
      ).length;
      if (activeOrClosedCount >= 3) {
        return res.status(403).json({
          success: false,
          error: 'Free users can have at most 3 active or closed events/trips'
        } as ApiResponse);
      }
    }

    // Pool funding (optional). Absent ⇒ today's split-expenses event, unchanged.
    let pool: ReturnType<PoolService['buildConfigForNewEvent']> | undefined;
    const wantsPool = body.pool !== undefined || (body.fundingModel !== undefined && body.fundingModel !== 'peer_to_peer');
    if (wantsPool) {
      if (body.fundingModel !== undefined && !['pool', 'hybrid'].includes(body.fundingModel)) {
        return res.status(400).json({ success: false, error: 'fundingModel must be "peer_to_peer", "pool", or "hybrid"' } as ApiResponse);
      }
      const parsed = poolCreateSchema.safeParse(body.pool ?? {});
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        return res.status(400).json({ success: false, error: `pool.${issue?.path.join('.') || ''}: ${issue?.message || 'invalid'}`, code: 'VALIDATION_ERROR' } as ApiResponse);
      }
      pool = poolService.buildConfigForNewEvent(uid, {
        ...parsed.data,
        allowPeerExpenses: body.fundingModel === 'hybrid' || parsed.data.allowPeerExpenses,
      });
      // "Several of us" pools are Pro (design doc §12). Checked on the built config, so overrides
      // can't get round it. "Just me" budgets stay free.
      if (pool.poolConfig.funderMode === 'contributors') {
        const refusal = await groupPoolRefusal(uid);
        if (refusal) return res.status(403).json(refusal);
      }
    }

    const event = await eventService.createEvent(uid, body, pool);
    if (pool) {
      try {
        await poolService.openFirstCycle(event.id, uid);
      } catch (cycleErr) {
        // Never leave a pool event without a cycle.
        await db.collection('events').doc(event.id).delete().catch(() => undefined);
        throw cycleErr;
      }
    }
    return res.status(201).json({ success: true, data: event } as ApiResponse);
  } catch (err) {
    if (err instanceof PoolError) {
      return res.status(err.statusCode).json({ success: false, error: err.message, code: err.code } as ApiResponse);
    }
    console.error('POST /events error:', err);
    return res.status(500).json({ success: false, error: 'Failed to create event' } as ApiResponse);
  }
});

// Update an event
router.put('/:eventId', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const uid = req.user!.uid;
    const dto = req.body as UpdateEventDto;

    // Enforce status-based restrictions on event updates
    const lockStatus = await getEventLockStatus(req.params.eventId);
    if (lockStatus === 'closed') {
      return res.status(403).json({ success: false, error: 'Cannot modify a closed event' } as ApiResponse);
    }
    if (lockStatus === 'payment') {
      // In payment mode, no edits allowed at all (settlements handle status transitions)
      return res.status(403).json({ success: false, error: 'Cannot modify event while payments are in progress' } as ApiResponse);
    }
    if (lockStatus === 'settled') {
      // Only allow status change to 'closed', nothing else
      const onlyClosing = dto.status === 'closed' && Object.keys(dto).filter(k => k !== 'status').length === 0;
      if (!onlyClosing) {
        return res.status(403).json({ success: false, error: 'Event is settled. You can only close it.' } as ApiResponse);
      }
    }

    // Only real changes count: the edit forms resend the current currency with every save, so a
    // rename during review, or by an admin without Pro, used to be refused.
    const currentEvent = await eventService.getEvent(req.params.eventId);
    const fxChanges = changedFxFields(dto, currentEvent as Record<string, any> | null);

    const currencyError = invalidCurrencyMessage(dto, fxChanges);
    if (currencyError) {
      return res.status(400).json({ success: false, error: currencyError, code: 'CURRENCY_INVALID' } as ApiResponse);
    }

    // During review, block currency/FX changes (would invalidate settlements)
    if (currentEvent?.status === 'review' && fxChanges.length > 0) {
      return res.status(403).json({
        success: false,
        error: 'Cannot change currency or FX settings while settlement is under review. Regenerate settlement first.',
      } as ApiResponse);
    }

    // Keeping an event's existing FX settings doesn't need Pro; changing them does.
    if (fxChanges.length > 0 && requiresProForFx(dto)) {
      try {
        await entitlementService.assertCapability(uid, 'multiCurrencySettlement');
      } catch {
        return res.status(403).json({
          success: false,
          error: 'Multi-currency settlement requires Pro',
          code: 'FEATURE_REQUIRES_PRO',
          feature: 'multi_currency_settlement',
        } as ApiResponse);
      }
    }

    const event = await eventService.updateEvent(req.params.eventId, uid, dto);

    if (!event) {
      return res.status(404).json({ success: false, error: 'Event not found' } as ApiResponse);
    }

    emitToEvent(req.params.eventId, 'event:updated', { event });
    notifyEventParticipants(req.params.eventId, uid, 'event_updated', {
      Name: event.name,
      Status: event.status,
      Currency: event.currency,
    });
    return res.json({ success: true, data: event } as ApiResponse);
  } catch (err: any) {
    console.error('PUT /events/:id error:', err);
    if (err.message?.includes('Forbidden')) {
      return res.status(403).json({ success: false, error: err.message } as ApiResponse);
    }
    return res.status(500).json({ success: false, error: 'Failed to update event' } as ApiResponse);
  }
});

// Delete an event
router.delete('/:eventId', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const uid = req.user!.uid;

    // Prevent deletion of settled or closed events
    const lockStatus = await getEventLockStatus(req.params.eventId);
    if (lockStatus) {
      return res.status(403).json({
        success: false,
        error: `Cannot delete a ${lockStatus} event. ${lockStatus === 'settled' ? 'You may close it instead.' : ''}`
      } as ApiResponse);
    }

    // Get event and participants BEFORE deletion for notification emails
    const eventToDelete = await eventService.getEvent(req.params.eventId);
    const participantsBefore = await eventService.getParticipants(req.params.eventId);
    const actorName = await getUserDisplayName(uid);

    const deleted = await eventService.deleteEvent(req.params.eventId, uid);

    if (!deleted) {
      return res.status(404).json({ success: false, error: 'Event not found' } as ApiResponse);
    }

    emitToEvent(req.params.eventId, 'event:deleted', { eventId: req.params.eventId });

    // Send deletion notification emails (fire-and-forget)
    if (eventToDelete) {
      const recipients = participantsBefore.map(p => ({ userId: p.userId, email: p.email }));
      emailService.sendBulkNotifications(recipients, uid, {
        eventName: eventToDelete.name,
        eventId: req.params.eventId,
        actorName,
        type: 'event_deleted',
        details: { 'Event Name': eventToDelete.name },
      });
    }
    return res.json({ success: true, data: { message: 'Event deleted successfully' } } as ApiResponse);
  } catch (err: any) {
    console.error('DELETE /events/:id error:', err);
    if (err.message?.includes('Forbidden')) {
      return res.status(403).json({ success: false, error: err.message } as ApiResponse);
    }
    return res.status(500).json({ success: false, error: 'Failed to delete event' } as ApiResponse);
  }
});

// Get event participants
router.get('/:eventId/participants', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const participants = await eventService.getParticipants(req.params.eventId);
    return res.json({ success: true, data: participants } as ApiResponse);
  } catch (err) {
    console.error('GET /events/:id/participants error:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch participants' } as ApiResponse);
  }
});

// Add a participant to an event
router.post('/:eventId/participants', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const uid = req.user!.uid;
    const { userId, role } = req.body;

    if (!userId) {
      return res.status(400).json({ success: false, error: 'userId is required' } as ApiResponse);
    }

    const isAdmin = await eventService.isAdmin(req.params.eventId, uid);
    if (!isAdmin) {
      return res.status(403).json({ success: false, error: 'Only admins can add participants' } as ApiResponse);
    }

    await requireActiveEvent(req.params.eventId);
    const alreadyMember = await eventService.isParticipant(req.params.eventId, userId);
    const participant = await eventService.addParticipant(req.params.eventId, userId, uid, role || 'member');
    if (!alreadyMember) await syncPoolMembership(req.params.eventId, uid, { joinedUserIds: [userId] });
    return res.status(201).json({ success: true, data: participant } as ApiResponse);
  } catch (err) {
    console.error('POST /events/:id/participants error:', err);
    return res.status(500).json({ success: false, error: 'Failed to add participant' } as ApiResponse);
  }
});

// Remove a participant from an event
router.delete('/:eventId/participants/:userId', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const requesterId = req.user!.uid;
    await poolService.assertCanLeave(req.params.eventId, req.params.userId);
    const removed = await eventService.removeParticipant(req.params.eventId, req.params.userId, requesterId);

    if (!removed) {
      return res.status(404).json({ success: false, error: 'Participant not found' } as ApiResponse);
    }

    await syncPoolMembership(req.params.eventId, requesterId, { leftUserIds: [req.params.userId] });
    return res.json({ success: true, data: { message: 'Participant removed successfully' } } as ApiResponse);
  } catch (err: any) {
    if (err instanceof PoolError) {
      return res.status(err.statusCode).json({ success: false, error: err.message, code: err.code } as ApiResponse);
    }
    console.error('DELETE /events/:id/participants/:userId error:', err);
    if (err.message?.includes('Forbidden') || err.message?.includes('Cannot remove')) {
      return res.status(403).json({ success: false, error: err.message } as ApiResponse);
    }
    return res.status(500).json({ success: false, error: 'Failed to remove participant' } as ApiResponse);
  }
});

// Update a participant's role (promote to admin / demote to member)
router.put('/:eventId/participants/:userId/role', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const requesterId = req.user!.uid;
    const { role } = req.body;

    if (!role || !['admin', 'member'].includes(role)) {
      return res.status(400).json({ success: false, error: 'role must be "admin" or "member"' } as ApiResponse);
    }

    await eventService.updateParticipantRole(req.params.eventId, req.params.userId, requesterId, role);
    const participants = await eventService.getParticipants(req.params.eventId);

    emitToEvent(req.params.eventId, 'participants:updated', { participants });
    return res.json({ success: true, data: { message: `Role updated to ${role}` } } as ApiResponse);
  } catch (err: any) {
    console.error('PUT /events/:id/participants/:userId/role error:', err);
    if (err.message?.includes('Forbidden') || err.message?.includes('Cannot change')) {
      return res.status(403).json({ success: false, error: err.message } as ApiResponse);
    }
    if (err.message?.includes('not found')) {
      return res.status(404).json({ success: false, error: err.message } as ApiResponse);
    }
    return res.status(500).json({ success: false, error: 'Failed to update participant role' } as ApiResponse);
  }
});

// Backfill participantIds for an event (migration helper)
router.post('/:eventId/backfill-participants', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const uid = req.user!.uid;
    const isAdmin = await eventService.isAdmin(req.params.eventId, uid);
    if (!isAdmin) {
      return res.status(403).json({ success: false, error: 'Only admins can trigger backfill' } as ApiResponse);
    }

    const ids = await eventService.backfillParticipantIds(req.params.eventId);
    return res.json({ success: true, data: { participantIds: ids, count: ids.length } } as ApiResponse);
  } catch (err: any) {
    console.error('POST /events/:id/backfill-participants error:', err);
    return res.status(500).json({ success: false, error: 'Failed to backfill participants' } as ApiResponse);
  }
});

export { router as eventRoutes };
