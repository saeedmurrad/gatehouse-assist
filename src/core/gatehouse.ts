import { evaluate, missingItems } from './engine';
import { csvCell, elapsed, registrationKey, tidy, ukDate, ukDay, ukTime } from './text';
import {
  Activity, Actor, AuditEvent, Decision, Draft, Evaluation, EvaluationInput, Pass, Purpose, SiteContent, StampState, State, TrafficRow,
  VehicleType, Visit, VisitView,
} from './types';

export type ErrorCode = 'INVALID' | 'DUPLICATE_OPEN' | 'CONFLICT' | 'FORBIDDEN' | 'NOT_FOUND' | 'NOT_SAVED';
export class GatehouseError extends Error {
  constructor(readonly code: ErrorCode, message: string, readonly visitId?: string) {
    super(message);
  }
}
export interface Storage {
  read(): State | null;
  /** Must throw when the write did not happen. */
  write(state: State): void;
}
export interface NewVisit {
  requestId: string;
  registration: string;
  registrationChecked: boolean;
  vehicle: VehicleType;
  company: string;
  duplicateReason?: string;
  drafts: Draft[];
}
export interface CheckoutLine {
  activityId: string;
  outcome: 'COMPLETED' | 'NOT_COMPLETED';
  stamp: StampState | null;
  reason: string;
}
export interface TrafficFilter {
  registration?: string;
  company?: string;
  reference?: string;
  purpose?: Purpose | '';
  depot?: string;
  status?: 'OPEN' | 'CLOSED' | '';
  from?: string;
  to?: string;
}

const emptyState = (): State => ({ schema: 1, seq: 0, visits: [], activities: [], decisions: [], passes: [], audit: [], requests: {}, answers: {} });
export const emptyDraft = (purpose: Purpose, goods = ''): Draft => ({
  purpose, goods, trailer: '', reference: '', depot: '', reportingPoint: '', adviceFrom: '', adviceNote: '', overrideReason: '', acks: [],
});
const isOpen = (v: Visit) => v.status === 'AT_GATE' || v.status === 'ON_SITE';
const isLive = (a: Activity) => a.status === 'AWAITING' || a.status === 'BOOKED';

/**
 * All booking rules live here, with no knowledge of the screen or of where records are kept.
 * Each change re-reads storage, works on a copy and is only accepted once the write succeeds.
 */
export class Gatehouse {
  private state: State;

  constructor(
    readonly content: SiteContent,
    private readonly storage: Storage,
    private readonly actor: () => Actor,
    private readonly now: () => string = () => new Date().toISOString(),
  ) {
    this.state = storage.read() ?? emptyState();
  }

  get isEmpty() {
    return this.state.visits.length === 0;
  }
  /** Picks up changes another tab has saved. */
  refresh() {
    this.state = this.storage.read() ?? this.state;
  }
  clear() {
    this.storage.write(emptyState());
    this.state = emptyState();
  }

  /* ---------- Reading ---------- */
  evaluate(input: EvaluationInput): Evaluation {
    return evaluate(this.content, input);
  }
  visit(id: string): VisitView | undefined {
    const v = this.state.visits.find((x) => x.id === id);
    return v && this.view(v);
  }
  activity(id: string): Activity | undefined {
    return this.state.activities.find((a) => a.id === id);
  }
  openVisits(): VisitView[] {
    return this.state.visits.filter(isOpen).map((v) => this.view(v)).sort((a, b) => b.arrivedAt.localeCompare(a.arrivedAt));
  }
  findOpen(registration: string): VisitView[] {
    const key = registrationKey(registration);
    return key ? this.openVisits().filter((v) => v.registrationKey.includes(key)) : [];
  }
  openWithExactly(registration: string): VisitView[] {
    const key = registrationKey(registration);
    return key ? this.openVisits().filter((v) => v.registrationKey === key) : [];
  }
  decisions(activityId: string): Decision[] {
    return this.state.decisions.filter((d) => d.activityId === activityId);
  }
  passes(activityId: string): Pass[] {
    return this.state.passes.filter((p) => p.activityId === activityId);
  }
  history(visitId: string): AuditEvent[] {
    return this.state.audit.filter((e) => e.visitId === visitId).reverse();
  }
  audit(): AuditEvent[] {
    this.supervisorOnly('see the audit trail');
    return [...this.state.audit].reverse();
  }
  answers(): Record<string, string> {
    return this.state.answers;
  }
  summary() {
    const today = ukDay(this.now());
    const open = this.openVisits();
    return {
      onSite: open.filter((v) => v.status === 'ON_SITE').length,
      atGate: open.filter((v) => v.status === 'AT_GATE').length,
      awaiting: open.flatMap((v) => v.activities).filter((a) => a.status === 'AWAITING').length,
      arrivalsToday: this.state.visits.filter((v) => v.status !== 'CANCELLED' && ukDay(v.arrivedAt) === today).length,
    };
  }
  traffic(f: TrafficFilter = {}): TrafficRow[] {
    const has = (value: string, wanted?: string) => !wanted?.trim() || value.toUpperCase().includes(wanted.trim().toUpperCase());
    const reg = registrationKey(f.registration ?? '');
    return this.state.activities
      .map((activity) => ({ activity, visit: this.state.visits.find((v) => v.id === activity.visitId)! }))
      .filter(({ visit, activity }) =>
        visit.registrationKey.includes(reg) &&
        has(visit.company, f.company) &&
        has(activity.reference, f.reference) &&
        (!f.purpose || activity.purpose === f.purpose) &&
        (!f.depot || activity.depot === f.depot) &&
        (!f.status || (f.status === 'OPEN') === isOpen(visit)) &&
        (!f.from || ukDay(visit.arrivedAt) >= f.from) &&
        (!f.to || ukDay(visit.arrivedAt) <= f.to))
      .sort((a, b) => b.visit.arrivedAt.localeCompare(a.visit.arrivedAt) || a.activity.sequence - b.activity.sequence);
  }
  elapsed(visit: Visit): string {
    return visit.status === 'CANCELLED' ? '' : elapsed(visit.arrivedAt, visit.departedAt ?? this.now());
  }

  /* ---------- Arrivals ---------- */
  createVisit(req: NewVisit): VisitView {
    const id = this.change((s) => {
      const repeat = s.requests[req.requestId];
      if (repeat) return repeat;
      if (!registrationKey(req.registration)) throw new GatehouseError('INVALID', 'Enter the registration.');
      if (!req.registrationChecked) throw new GatehouseError('INVALID', 'Check the registration against the vehicle first.');
      if (!tidy(req.company)) throw new GatehouseError('INVALID', 'Enter the company.');
      if (!req.drafts.length) throw new GatehouseError('INVALID', 'Add a collection or a delivery.');
      const duplicate = s.visits.find((v) => isOpen(v) && v.registrationKey === registrationKey(req.registration));
      if (duplicate && !req.duplicateReason?.trim()) {
        throw new GatehouseError('DUPLICATE_OPEN', 'This registration already has an open visit.', duplicate.id);
      }
      const visit: Visit = {
        id: this.id(s, 'V'), registration: tidy(req.registration).toUpperCase(), registrationKey: registrationKey(req.registration), vehicle: req.vehicle,
        company: tidy(req.company), trailer: tidy(req.drafts[0].trailer), arrivedAt: this.now(), enteredAt: null, departedAt: null,
        status: 'AT_GATE', createdBy: this.actor().name, rowVersion: 1,
      };
      s.visits.push(visit);
      s.requests[req.requestId] = visit.id;
      this.log(s, 'visit', visit.id, visit.id, 'ARRIVAL', `Arrival recorded for ${visit.registration}${duplicate ? `. Second open visit: ${tidy(req.duplicateReason!)}` : ''}`, null, visit);
      // Unloading comes first when a vehicle does both.
      const ordered = [...req.drafts].sort((a, b) => Number(b.purpose === 'DELIVERING') - Number(a.purpose === 'DELIVERING'));
      ordered.forEach((d, i) => this.addTo(s, visit, d, i + 1));
      return visit.id;
    });
    return this.visit(id)!;
  }

  addActivity(visitId: string, rowVersion: number, draft: Draft, requestId: string): VisitView {
    this.change((s) => {
      if (s.requests[requestId]) return;
      const visit = this.editable(s, visitId, rowVersion);
      const last = Math.max(0, ...s.activities.filter((a) => a.visitId === visitId).map((a) => a.sequence));
      this.addTo(s, visit, draft, last + 1);
      s.requests[requestId] = visitId;
      visit.rowVersion++;
    });
    return this.visit(visitId)!;
  }

  updateActivity(activityId: string, rowVersion: number, draft: Draft, reason = ''): VisitView {
    const visitId = this.change((s) => {
      const activity = s.activities.find((a) => a.id === activityId);
      if (!activity) throw new GatehouseError('NOT_FOUND', 'That entry no longer exists.');
      const visit = this.editable(s, activity.visitId, rowVersion);
      if (!isLive(activity)) throw new GatehouseError('INVALID', 'This entry is closed.');
      const correcting = activity.status === 'BOOKED';
      if (correcting && !reason.trim()) throw new GatehouseError('INVALID', 'Give a reason for correcting a saved booking.');
      const before = structuredClone(activity);
      Object.assign(activity, this.assess(visit, draft, activity.sequence === 1));
      if (activity.sequence === 1) visit.trailer = activity.trailer;
      if (correcting && activity.status === 'AWAITING') throw new GatehouseError('INVALID', `Not saved. ${activity.missing[0]}`);
      if (activity.status === 'BOOKED') activity.bookedAt ??= this.now();
      visit.rowVersion++;
      this.log(s, 'activity', activity.id, visit.id, correcting ? 'CORRECTION' : 'UPDATE',
        correcting ? `Booking corrected: ${tidy(reason)}` : activity.status === 'BOOKED' ? 'Details completed' : 'Details updated, still awaiting confirmation', before, activity);
      return visit.id;
    });
    return this.visit(visitId)!;
  }

  confirmEntry(visitId: string, rowVersion: number): VisitView {
    this.change((s) => {
      const visit = this.editable(s, visitId, rowVersion);
      if (visit.status !== 'AT_GATE') throw new GatehouseError('INVALID', 'Entry is already confirmed.');
      const first = s.activities.filter((a) => a.visitId === visitId && isLive(a)).sort((a, b) => a.sequence - b.sequence)[0];
      if (!first || first.status !== 'BOOKED') throw new GatehouseError('INVALID', 'The first entry still needs confirmation, so the vehicle cannot be sent in yet.');
      const before = structuredClone(visit);
      visit.enteredAt = this.now();
      visit.status = 'ON_SITE';
      visit.rowVersion++;
      this.log(s, 'visit', visitId, visitId, 'ENTRY', `Officer confirmed the vehicle entered, sent to ${first.reportingPoint}`, before, visit);
    });
    return this.visit(visitId)!;
  }

  correctRegistration(visitId: string, rowVersion: number, registration: string, reason: string): VisitView {
    this.change((s) => {
      const visit = this.editable(s, visitId, rowVersion);
      if (!registrationKey(registration)) throw new GatehouseError('INVALID', 'Enter the registration.');
      if (!reason.trim()) throw new GatehouseError('INVALID', 'Give a reason for the correction.');
      const before = structuredClone(visit);
      visit.registration = tidy(registration).toUpperCase();
      visit.registrationKey = registrationKey(registration);
      visit.rowVersion++;
      this.log(s, 'visit', visitId, visitId, 'CORRECTION', `Registration changed from ${before.registration} to ${visit.registration}: ${tidy(reason)}`, before, visit);
    });
    return this.visit(visitId)!;
  }

  cancelVisit(visitId: string, rowVersion: number, reason: string): VisitView {
    this.change((s) => {
      const visit = this.editable(s, visitId, rowVersion);
      if (visit.status !== 'AT_GATE') throw new GatehouseError('INVALID', 'The vehicle has entered, so book it out instead.');
      if (!reason.trim()) throw new GatehouseError('INVALID', 'Give a reason for cancelling.');
      const before = structuredClone(visit);
      visit.status = 'CANCELLED';
      visit.rowVersion++;
      for (const a of s.activities.filter((x) => x.visitId === visitId)) Object.assign(a, { status: 'CANCELLED', closedAt: this.now() });
      this.log(s, 'visit', visitId, visitId, 'CANCEL', `Visit cancelled: ${tidy(reason)}`, before, visit);
    });
    return this.visit(visitId)!;
  }

  /* ---------- Departures ---------- */
  recordDecision(activityId: string, decision: Decision['decision'], authorisedBy: string, reason: string): Decision {
    return this.change((s) => {
      const activity = s.activities.find((a) => a.id === activityId);
      if (!activity || !isLive(activity)) throw new GatehouseError('INVALID', 'This entry is closed.');
      if (!authorisedBy.trim() || !reason.trim()) throw new GatehouseError('INVALID', 'Record who decided and what they said.');
      const d: Decision = {
        id: this.id(s, 'D'), visitId: activity.visitId, activityId, decision, authorisedBy: tidy(authorisedBy), reason: tidy(reason),
        officer: this.actor().name, at: this.now(),
      };
      s.decisions.push(d);
      this.log(s, 'activity', activityId, activity.visitId, 'DECISION', `${decision === 'AUTHORISED' ? 'Authorised to leave' : 'Told to wait'} by ${d.authorisedBy}: ${d.reason}`, null, d);
      return d;
    });
  }

  /** What stops this entry being closed, in words. Null means nothing does. */
  blocker(line: CheckoutLine): string | null {
    const activity = this.activity(line.activityId);
    if (!activity) return 'That entry no longer exists.';
    if (line.outcome === 'NOT_COMPLETED') return line.reason.trim() ? null : 'Say why this was not completed.';
    if (activity.status === 'AWAITING') return 'This entry was never confirmed. Complete its details, or mark it as not done.';
    if (!line.stamp) return activity.purpose === 'COLLECTING' ? 'Say whether you have seen the stamp.' : 'Say whether you have seen the paperwork.';
    if (line.stamp === 'SEEN') return null;
    return this.decisions(activity.id).at(-1)?.decision === 'AUTHORISED' ? null : 'Record a decision that lets the vehicle leave.';
  }

  checkout(visitId: string, rowVersion: number, registrationChecked: boolean, lines: CheckoutLine[]): VisitView {
    this.change((s) => {
      const visit = this.editable(s, visitId, rowVersion);
      if (visit.status !== 'ON_SITE') throw new GatehouseError('INVALID', 'Entry was never confirmed. Confirm entry first, or cancel the visit.');
      if (!registrationChecked) throw new GatehouseError('INVALID', 'Check the registration against the vehicle first.');
      const open = s.activities.filter((a) => a.visitId === visitId && isLive(a));
      const missed = open.filter((a) => !lines.some((l) => l.activityId === a.id));
      if (missed.length) throw new GatehouseError('INVALID', `${missed.length} open ${missed.length === 1 ? 'entry has' : 'entries have'} not been selected. Deal with each one before the vehicle leaves.`);
      const before = structuredClone(visit);
      for (const line of lines) {
        const activity = open.find((a) => a.id === line.activityId);
        if (!activity) throw new GatehouseError('INVALID', 'One of the selected entries is not open on this visit.');
        const problem = this.blocker(line);
        if (problem) throw new GatehouseError('INVALID', problem);
        Object.assign(activity, { status: line.outcome, stamp: line.stamp, outcomeReason: tidy(line.reason), closedAt: this.now() });
      }
      visit.departedAt = this.now();
      visit.status = 'DEPARTED';
      visit.rowVersion++;
      this.log(s, 'visit', visitId, visitId, 'DEPARTURE', `${visit.registration} booked out after ${elapsed(visit.arrivedAt, visit.departedAt)}`, before, { visit, lines });
    });
    return this.visit(visitId)!;
  }

  /* ---------- Passes, feedback, export ---------- */
  recordPass(activityId: string, result: Pass['result']): void {
    this.change((s) => {
      const activity = s.activities.find((a) => a.id === activityId);
      if (!activity) throw new GatehouseError('NOT_FOUND', 'That entry no longer exists.');
      const pass: Pass = { id: this.id(s, 'P'), activityId, visitId: activity.visitId, result, at: this.now(), officer: this.actor().name };
      s.passes.push(pass);
      this.log(s, 'activity', activityId, activity.visitId, 'PASS', result === 'PRINTED' ? 'Pass printed' : 'Printer unavailable, manual form used', null, pass);
    });
  }
  saveAnswer(key: string, text: string): void {
    this.change((s) => void (s.answers[key] = text));
  }
  trafficCsv(filter: TrafficFilter): string {
    this.supervisorOnly('export records');
    const rows = this.traffic(filter);
    const head = ['Collection Date', 'HAULIER', 'REF', 'DEPOT', 'REGISTRATION', 'TRAILER NUMBER', 'TIME IN', 'TIME OUT', 'Collecting/Delivering?'];
    const body = rows.map(({ visit: v, activity: a }) =>
      [ukDate(v.arrivedAt), v.company, a.reference, a.depot, v.registration, v.trailer, ukTime(v.arrivedAt), ukTime(v.departedAt), a.purpose]);
    this.change((s) => this.log(s, 'report', 'traffic', null, 'EXPORT', `Exported ${rows.length} traffic rows`, null, filter));
    return [head, ...body].map((r) => r.map(csvCell).join(',')).join('\r\n');
  }

  /* ---------- Internals ---------- */
  private view(v: Visit): VisitView {
    return { ...v, activities: this.state.activities.filter((a) => a.visitId === v.id).sort((a, b) => a.sequence - b.sequence) };
  }
  private change<T>(work: (s: State) => T): T {
    const draft = structuredClone(this.storage.read() ?? this.state);
    const result = work(draft);
    try {
      this.storage.write(draft);
    } catch {
      throw new GatehouseError('NOT_SAVED', 'Not saved. The record could not be stored, so treat it as if it does not exist and use the paper procedure.');
    }
    this.state = draft;
    return result;
  }
  private editable(s: State, visitId: string, rowVersion: number): Visit {
    const visit = s.visits.find((v) => v.id === visitId);
    if (!visit) throw new GatehouseError('NOT_FOUND', 'That visit no longer exists.');
    if (visit.rowVersion !== rowVersion) throw new GatehouseError('CONFLICT', 'Someone else changed this visit while you had it open. The latest version is shown now. Check it, then try again.');
    if (!isOpen(visit)) throw new GatehouseError('INVALID', 'This visit is closed.');
    return visit;
  }
  private assess(visit: Visit, draft: Draft, first: boolean) {
    const text = (s: string) => tidy(s ?? '');
    const clean: Draft = {
      purpose: draft.purpose, goods: draft.goods, trailer: text(first ? draft.trailer : visit.trailer), reference: text(draft.reference), depot: text(draft.depot),
      reportingPoint: text(draft.reportingPoint), adviceFrom: text(draft.adviceFrom), adviceNote: text(draft.adviceNote),
      overrideReason: text(draft.overrideReason), acks: [...(draft.acks ?? [])],
    };
    const input: EvaluationInput = { company: visit.company, vehicle: visit.vehicle, purpose: clean.purpose, goods: clean.goods, trailer: clean.trailer };
    const evaluation = evaluate(this.content, input);
    const missing = missingItems(evaluation, clean, !first);
    return {
      ...clean, missing, status: (missing.length ? 'AWAITING' : 'BOOKED') as Activity['status'], ruleId: evaluation.ruleId, rulesVersion: evaluation.rulesVersion,
      snapshot: { input, evaluation, at: this.now() },
    };
  }
  private addTo(s: State, visit: Visit, draft: Draft, sequence: number) {
    const assessed = this.assess(visit, draft, sequence === 1);
    const activity: Activity = {
      ...assessed, id: this.id(s, 'A'), visitId: visit.id, sequence, bookedAt: assessed.missing.length ? null : this.now(), closedAt: null, outcomeReason: '', stamp: null,
    };
    s.activities.push(activity);
    this.log(s, 'activity', activity.id, visit.id, activity.status === 'BOOKED' ? 'BOOKED' : 'AWAITING',
      `${activity.purpose === 'COLLECTING' ? 'Collection' : 'Delivery'} ${activity.status === 'BOOKED' ? 'booked' : 'saved, awaiting confirmation'}`, null, activity);
  }
  private id(s: State, prefix: string) {
    return `${prefix}${String(++s.seq).padStart(5, '0')}`;
  }
  private supervisorOnly(what: string) {
    if (this.actor().role !== 'SUPERVISOR') throw new GatehouseError('FORBIDDEN', `Only a supervisor can ${what}.`);
  }
  private log(s: State, entity: string, entityId: string, visitId: string | null, action: string, summary: string, before: unknown, after: unknown) {
    const { name, role } = this.actor();
    s.audit.push({ id: this.id(s, 'E'), at: this.now(), actor: name, role, entity, entityId, visitId, action, summary, before: structuredClone(before), after: structuredClone(after) });
  }
}
