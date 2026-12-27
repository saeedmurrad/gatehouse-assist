import { changedFields, evaluate, missingItems } from './engine';
import { isLive, jobsLeft } from './jobs';
import { placeFor, usesOf, whereIs } from './places';
import { referenceKey } from './plan';
import { closeTo, leaving, Leaving, Seen, seenBefore } from './suggest';
import { csvCell, elapsed, minutesBetween, nameKey, registrationKey, tidy, ukDate, ukDay, ukTime } from './text';
import {
  Activity, Actor, AuditEvent, BayState, BayUse, Call, Decision, Draft, Evaluation, EvaluationInput, Handover, Incident, Instruction, InstructionDraft, Notice, NoticeDraft, Pass, PassBack, Plan, PlanCheck, PlanLayout, PlanLoad, PlanLoadDraft, PlanLoadView,
  Purpose, SiteContent, StampState, State, TrafficRow,
  VehicleType, Visit, VisitView,
} from './types';

export type ErrorCode = 'INVALID' | 'DUPLICATE_OPEN' | 'BAY_TAKEN' | 'CONFLICT' | 'FORBIDDEN' | 'NOT_FOUND' | 'NOT_SAVED';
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
export interface VehicleDetails {
  registration: string;
  company: string;
  vehicle: VehicleType;
  trailer: string;
}
export interface NewVisit {
  requestId: string;
  registration: string;
  registrationChecked: boolean;
  vehicle: VehicleType;
  company: string;
  duplicateReason?: string;
  /** Who authorised entry, when a notice restricts this vehicle. May be left empty and recorded later. */
  authorisedBy?: string;
  drafts: Draft[];
}
export interface BayRequest {
  activityId: string;
  rowVersion: number;
  /** The name of a place on the plan. */
  place: string;
  /** Who gave the bay. The software never chooses one. */
  toldBy: string;
  /** Why the vehicle is being moved, or sent somewhere other than the rule's own place. */
  reason?: string;
  /** Why a bay that takes one vehicle is being given to a second. */
  shareReason?: string;
}
export interface CheckoutLine {
  activityId: string;
  outcome: 'COMPLETED' | 'NOT_COMPLETED';
  stamp: StampState | null;
  /** Null only for an entry that never had a pass. */
  pass: PassBack | null;
  reason: string;
}
export interface PlanUpload {
  haulier: string;
  /** Used for loads whose sheet gives no collection date. */
  day: string;
  layout: PlanLayout;
  source: string;
  loads: PlanLoadDraft[];
}
export interface TrafficFilter {
  /** Matches the registration, company or reference. */
  text?: string;
  registration?: string;
  company?: string;
  reference?: string;
  purpose?: Purpose | '';
  depot?: string;
  status?: 'OPEN' | 'CLOSED' | '';
  from?: string;
  to?: string;
}

const restrictionIn = (s: State, registration: string) => {
  const key = registrationKey(registration);
  return key ? s.notices.find((n) => n.registrationKey === key) : undefined;
};
const emptyState = (): State => ({ schema: 10, seq: 0, visits: [], activities: [], decisions: [], passes: [], calls: [], incidents: [], handovers: [], instructions: [], plans: [], planLoads: [], notices: [], audit: [], requests: {} });
export const emptyDraft = (purpose: Purpose, goods = ''): Draft => ({
  purpose, goods, trailer: '', reference: '', depot: '', reportingPoint: '', adviceFrom: '', adviceNote: '', overrideReason: '', acks: [],
});
const isOpen = (v: Visit) => v.status === 'AT_GATE' || v.status === 'ON_SITE';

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
  /** Vehicles on site to offer at sign out, by plate, haulier, bay, trailer or reference. */
  leaving(typed = ''): Leaving[] {
    return leaving(this.content, this.openVisits(), typed);
  }
  /** Vehicles on site whose plate is nearly what was typed. */
  closeTo(typed: string): Leaving[] {
    return closeTo(this.content, this.openVisits(), typed);
  }
  /** What to offer at sign in: loads still to come on today's plan, and vehicles that have been before. */
  arriving(typed = ''): { due: PlanLoadView[]; seen: Seen[] } {
    const [key, words] = [referenceKey(typed), nameKey(typed)];
    const due = this.plans(ukDay(this.now())).flatMap((p) => p.loads)
      .filter((l) => l.progress === 'DUE' && (!typed.trim() || (key.length > 1 && l.key.includes(key)) || (!!words && nameKey(l.haulier).startsWith(words))))
      .sort((a, b) => (a.dueIn ?? Infinity) - (b.dueIn ?? Infinity));
    return { due, seen: seenBefore(this.content, this.state.visits, (v) => this.view(v), typed) };
  }
  openWithExactly(registration: string): VisitView[] {
    const key = registrationKey(registration);
    return key ? this.openVisits().filter((v) => v.registrationKey === key) : [];
  }
  decisions(activityId: string): Decision[] {
    return this.state.decisions.filter((d) => d.activityId === activityId);
  }
  /** The entries whose gate passes the driver has to hand back: every one that was confirmed, so a delivery and a collection make two. */
  passesDue(visit: VisitView): Activity[] {
    return visit.activities.filter((a) => a.status === 'BOOKED' || (a.status === 'AWAITING' && this.passes(a.id).length > 0));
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
  /** The latest events in words, for anyone on shift. The full audit trail stays with supervisors. */
  feed(count: number): Pick<AuditEvent, 'id' | 'at' | 'actor' | 'action' | 'summary' | 'visitId'>[] {
    return this.state.audit.slice(-count).reverse().map(({ id, at, actor, action, summary, visitId }) => ({ id, at, actor, action, summary, visitId }));
  }
  calls(activityId: string): Call[] {
    return this.state.calls.filter((c) => c.activityId === activityId);
  }
  /** True once the last calls in a row, as many as the site asks for, all went unanswered. */
  fallbackReady(activityId: string): boolean {
    const { attempts } = this.content.calls;
    const last = this.calls(activityId).slice(-attempts);
    return last.length === attempts && last.every((c) => c.outcome === 'NO_ANSWER');
  }
  incidents(): Incident[] {
    return [...this.state.incidents].reverse();
  }
  activeIncident(): Incident | undefined {
    return this.state.incidents.find((i) => !i.clearedAt);
  }
  /** Instructions passed on at a handover and not done yet, the important ones first. */
  openInstructions(): Instruction[] {
    return this.state.instructions.filter((i) => i.handoverId && !i.doneAt).sort((a, b) => Number(b.important) - Number(a.important) || a.at.localeCompare(b.at));
  }
  /** Instructions being written for the next officer. They are saved as they are added and passed on at the handover. */
  draftInstructions(): Instruction[] {
    return this.state.instructions.filter((i) => !i.handoverId);
  }
  /** Every instruction that belongs to these ids, for looking back at a handover. */
  instructionsIn(ids: string[]): Instruction[] {
    return this.state.instructions.filter((i) => ids.includes(i.id));
  }
  handovers(): Handover[] {
    return [...this.state.handovers].reverse();
  }
  isLongStay(v: Visit): boolean {
    return v.status === 'ON_SITE' && minutesBetween(v.arrivedAt, this.now()) >= this.content.longStayMinutes;
  }
  /** Vehicles on site at each quarter hour, oldest first, ending now. */
  onSiteSeries(hours: number): { at: string; count: number }[] {
    const end = Date.parse(this.now());
    return Array.from({ length: hours * 4 + 1 }, (_, i) => {
      const at = new Date(end - (hours * 4 - i) * 900_000).toISOString();
      return { at, count: this.state.visits.filter((v) => v.enteredAt && v.enteredAt <= at && (!v.departedAt || v.departedAt > at)).length };
    });
  }
  /** Average minutes from entry to departure for each load, slowest first. */
  turnaround(): { goods: string; minutes: number; visits: number }[] {
    const byGoods = new Map<string, number[]>();
    for (const v of this.state.visits) {
      if (!v.enteredAt || !v.departedAt) continue;
      const own = this.state.activities.filter((a) => a.visitId === v.id);
      // A visit with two entries has one time on site, so it cannot be split between loads.
      if (own.length === 1) byGoods.set(own[0].goods, [...(byGoods.get(own[0].goods) ?? []), minutesBetween(v.enteredAt, v.departedAt)]);
    }
    return [...byGoods].map(([goods, m]) => ({ goods, minutes: Math.round(m.reduce((a, b) => a + b, 0) / m.length), visits: m.length })).sort((a, b) => b.minutes - a.minutes);
  }
  /** A factual record built only from what was entered. */
  incidentLog(i: Incident): string {
    const line = (at: string, text: string) => [at, `${ukDate(at)} ${ukTime(at)}  ${text}`] as const;
    return [
      line(i.startedAt, 'Emergency started. Vehicles stopped from entering.'),
      ...i.notes.map((n) => line(n.at, `${n.text} (${n.officer})`)),
      ...(i.stoppedAt ? [line(i.stoppedAt, 'Alarm stopped. All clear not yet given.')] : []),
      ...(i.clearedAt ? [line(i.clearedAt, `All clear given by ${i.clearedBy}. Vehicles may enter.`)] : []),
    ].sort((a, b) => a[0].localeCompare(b[0])).map((l) => l[1]).join('\n');
  }
  /* ---------- Daily collection plans ---------- */
  /** Days that have a plan, newest first. */
  /** Every place on the plan with the vehicles given it: free, allocated, in use, or given to too many. */
  bayBoard(): BayState[] {
    const open = this.openVisits();
    return this.content.places.map((place) => {
      const uses = usesOf(this.content, open, place.name);
      const status = !uses.length ? 'FREE' : place.single && uses.length > 1 ? 'CLASH' : uses.some((u) => u.state === 'IN_USE') ? 'IN_USE' : 'ALLOCATED';
      const next = open.filter((v) => jobsLeft(v.activities).slice(v.status === 'AT_GATE' ? 1 : 0).some((a) => !a.sentAt && placeFor(this.content, a.reportingPoint)?.name === place.name));
      return { place, status, uses, next };
    });
  }
  /** The vehicles already given the bay that this text names, leaving out one visit. Empty for an area or free text. */
  bayTaken(reportingPoint: string, ignoreVisitId = ''): BayUse[] {
    const place = placeFor(this.content, reportingPoint);
    return place?.single ? usesOf(this.content, this.openVisits(), place.name).filter((u) => u.visit.id !== ignoreVisitId) : [];
  }
  /** Open vehicles whose current job has no place yet, the longest waiting first. An empty lorry waiting for its collection bay counts. */
  awaitingBay(): VisitView[] {
    return this.openVisits().filter((v) => {
      const [now] = jobsLeft(v.activities);
      return now && !placeFor(this.content, now.reportingPoint);
    }).reverse();
  }
  notices(): Notice[] {
    return this.state.notices;
  }
  /** The notice that says this vehicle must not enter without authorisation, if there is one. */
  restriction(registration: string): Notice | undefined {
    return restrictionIn(this.state, registration);
  }
  planDays(): string[] {
    return [...new Set(this.state.plans.map((p) => p.day))].sort().reverse();
  }
  plans(day: string): { plan: Plan; loads: PlanLoadView[] }[] {
    return this.state.plans
      .filter((p) => p.day === day)
      .sort((a, b) => a.haulier.localeCompare(b.haulier))
      .map((plan) => ({ plan, loads: this.state.planLoads.filter((l) => l.planId === plan.id).map((l) => this.loadView(l)).sort((a, b) => (a.collect || '99').localeCompare(b.collect || '99')) }));
  }
  planSummary(day: string) {
    const loads = this.plans(day).flatMap((p) => p.loads);
    const count = (...states: PlanLoadView['progress'][]) => loads.filter((l) => states.includes(l.progress)).length;
    return {
      loads: loads.length, collected: count('COLLECTED', 'LEFT_WITHOUT'), here: count('AT_GATE', 'ON_SITE'), due: count('DUE'),
      next: loads.filter((l) => l.progress === 'DUE' && l.dueIn !== null && l.dueIn >= 0).sort((a, b) => a.dueIn! - b.dueIn!)[0] ?? null,
      overdue: loads.filter((l) => l.progress === 'DUE' && l.dueIn !== null && l.dueIn < -this.content.earlyMinutes),
    };
  }
  /** Every planned load whose reference contains what was typed. Exact matches first, then today's, then the newest day. */
  findReference(typed: string): PlanLoadView[] {
    const key = referenceKey(typed);
    if (key.length < 2) return [];
    const today = ukDay(this.now());
    const rank = (l: PlanLoad) => Number(l.key !== key) * 4 + Number(l.day !== today) * 2;
    return this.state.planLoads
      .filter((l) => l.key.includes(key))
      .sort((a, b) => rank(a) - rank(b) || b.day.localeCompare(a.day) || a.reference.localeCompare(b.reference))
      .slice(0, 12)
      .map((l) => this.loadView(l));
  }
  /** What the plan says about a job reference given at the gate. Advice only: it never blocks a booking. */
  planCheck(reference: string, company: string, ignoreVisitId = ''): PlanCheck | null {
    const key = referenceKey(reference);
    if (!key) return null;
    const today = ukDay(this.now());
    const loadsToday = this.state.planLoads.filter((l) => l.day === today).length;
    const exact = this.state.planLoads.filter((l) => l.key === key).sort((a, b) => Number(a.day !== today) - Number(b.day !== today) || b.day.localeCompare(a.day));
    const used = this.state.activities.find((a) => a.purpose === 'COLLECTING' && a.status !== 'CANCELLED' && a.visitId !== ignoreVisitId && referenceKey(a.reference) === key
      && Math.abs(Date.parse(this.now()) - Date.parse(this.state.visits.find((v) => v.id === a.visitId)!.arrivedAt)) < 36 * 3_600_000);
    const usedBy = used ? this.state.visits.find((v) => v.id === used.visitId)! : null;
    if (!exact.length) return { state: loadsToday ? 'NOT_ON_PLAN' : 'NO_PLAN', load: null, otherHaulier: false, usedBy, early: false, loadsToday };
    const load = this.loadView(exact[0]);
    return {
      state: load.day === today ? 'ON_PLAN' : 'OTHER_DAY', load, usedBy, loadsToday,
      otherHaulier: !!tidy(company) && nameKey(company) !== nameKey(load.haulier),
      early: load.day === today && load.dueIn !== null && load.dueIn > this.content.earlyMinutes,
    };
  }
  summary() {
    const today = ukDay(this.now());
    const open = this.openVisits();
    return {
      departuresToday: this.state.visits.filter((v) => v.departedAt && ukDay(v.departedAt) === today).length,
      longStays: open.filter((v) => this.isLongStay(v)).length,
      onSite: open.filter((v) => v.status === 'ON_SITE').length,
      atGate: open.filter((v) => v.status === 'AT_GATE').length,
      awaiting: open.flatMap((v) => v.activities).filter((a) => a.status === 'AWAITING').length,
      arrivalsToday: this.state.visits.filter((v) => v.status !== 'CANCELLED' && ukDay(v.arrivedAt) === today).length,
    };
  }
  traffic(f: TrafficFilter = {}): TrafficRow[] {
    const has = (value: string, wanted?: string) => !wanted?.trim() || value.toUpperCase().includes(wanted.trim().toUpperCase());
    const reg = registrationKey(f.registration ?? '');
    const text = (f.text ?? '').trim().toUpperCase();
    const textKey = registrationKey(text);
    return this.state.activities
      .map((activity) => ({ activity, visit: this.state.visits.find((v) => v.id === activity.visitId)! }))
      .filter(({ visit, activity }) =>
        visit.registrationKey.includes(reg) &&
        (!text || (!!textKey && visit.registrationKey.includes(textKey)) || visit.company.toUpperCase().includes(text) || activity.reference.toUpperCase().includes(text)) &&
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
      const restricted = restrictionIn(s, req.registration);
      const visit: Visit = {
        id: this.id(s, 'V'), registration: tidy(req.registration).toUpperCase(), registrationKey: registrationKey(req.registration), vehicle: req.vehicle,
        company: tidy(req.company), trailer: tidy(req.drafts.find((d) => tidy(d.trailer))?.trailer ?? ''), trailerOut: '', arrivedAt: this.now(), enteredAt: null, departedAt: null,
        status: 'AT_GATE', createdBy: this.actor().name, authorisedBy: restricted ? tidy(req.authorisedBy ?? '') : '', rowVersion: 1,
      };
      s.visits.push(visit);
      s.requests[req.requestId] = visit.id;
      this.log(s, 'visit', visit.id, visit.id, 'ARRIVAL', `Arrival recorded for ${visit.registration}${duplicate ? `. Second open visit: ${tidy(req.duplicateReason!)}` : ''}${visit.authorisedBy ? `. Entry authorised by ${visit.authorisedBy}` : ''}`, null, visit);
      // Unloading comes first when a vehicle does both.
      const ordered = [...req.drafts].sort((a, b) => Number(b.purpose === 'DELIVERING') - Number(a.purpose === 'DELIVERING'));
      ordered.forEach((d, i) => this.addTo(s, visit, d, i + 1));
      this.settle(s, visit);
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
      this.settle(s, visit);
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
      if (!activity.reportingPoint) activity.sentAt = null;
      // A changed bay moves the vehicle only if it is there, or on its way there. For a later job it is still a plan.
      else if (activity.reportingPoint !== before.reportingPoint && (activity.sentAt || this.isNow(s, activity))) activity.sentAt = this.now();
      if (activity.sequence === 1) visit.trailer = activity.trailer;
      if (correcting && activity.status === 'AWAITING') throw new GatehouseError('INVALID', `Not saved. ${activity.missing[0]}`);
      if (activity.status === 'BOOKED') activity.bookedAt ??= this.now();
      this.settle(s, visit);
      visit.rowVersion++;
      this.log(s, 'activity', activity.id, visit.id, correcting ? 'CORRECTION' : 'UPDATE',
        correcting ? `Booking corrected: ${tidy(reason)}` : activity.status === 'BOOKED' ? 'Details completed' : 'Details updated, still awaiting confirmation', before, activity);
      return visit.id;
    });
    return this.visit(visitId)!;
  }

  /** Takes a bay back from a vehicle that has not gone in to it. The vehicle waits at the gate for a new one. */
  withdrawBay(activityId: string, rowVersion: number, reason: string): VisitView {
    const visitId = this.change((s) => {
      const activity = s.activities.find((a) => a.id === activityId);
      if (!activity) throw new GatehouseError('NOT_FOUND', 'That entry no longer exists.');
      const visit = this.editable(s, activity.visitId, rowVersion);
      if (!isLive(activity) || !activity.reportingPoint) throw new GatehouseError('INVALID', 'This vehicle has no bay to take back.');
      if (visit.status !== 'AT_GATE') throw new GatehouseError('INVALID', 'This vehicle has gone in. Move it somewhere else to free the bay.');
      if (!tidy(reason)) throw new GatehouseError('INVALID', 'Say why the bay is being taken back.');
      const before = structuredClone(activity);
      const from = placeFor(this.content, activity.reportingPoint)?.name ?? activity.reportingPoint;
      const { purpose, goods, trailer, reference, depot, acks } = activity;
      Object.assign(activity, this.assess(visit, { purpose, goods, trailer, reference, depot, acks, reportingPoint: '', adviceFrom: '', adviceNote: '', overrideReason: '' }, activity.sequence === 1));
      activity.sentAt = null;
      this.settle(s, visit);
      visit.rowVersion++;
      this.log(s, 'activity', activity.id, visit.id, 'BAY', `${from} taken back from ${visit.registration}: ${tidy(reason)}`, before, activity);
      return visit.id;
    });
    return this.visit(visitId)!;
  }

  /**
   * Gives a vehicle a place on the plan, moves it to another, or frees a bay by moving it to an area.
   * A person always names the place. A bay that takes one vehicle is not given to a second without a reason.
   */
  allocateBay(req: BayRequest): VisitView {
    const visitId = this.change((s) => {
      const activity = s.activities.find((a) => a.id === req.activityId);
      if (!activity) throw new GatehouseError('NOT_FOUND', 'That entry no longer exists.');
      const visit = this.editable(s, activity.visitId, req.rowVersion);
      if (!isLive(activity)) throw new GatehouseError('INVALID', 'This entry is closed.');
      const place = this.content.places.find((p) => p.name === req.place);
      if (!place) throw new GatehouseError('INVALID', 'Choose a place on the plan.');
      const from = placeFor(this.content, activity.reportingPoint);
      // Until the first job is done, a bay for the second is only a plan: the vehicle does not move.
      const going = !!activity.sentAt || this.isNow(s, activity);
      if (from?.name === place.name && (activity.sentAt || !going)) throw new GatehouseError('INVALID', `${visit.registration} already has ${place.name}.`);
      const [toldBy, reason, shareReason] = [tidy(req.toldBy), tidy(req.reason ?? ''), tidy(req.shareReason ?? '')];
      if (!toldBy) throw new GatehouseError('INVALID', 'Enter who gave the bay.');
      const moving = !!activity.reportingPoint && from?.name !== place.name;
      if (moving && !reason) throw new GatehouseError('INVALID', 'Say why the vehicle is being moved.');

      const open = s.visits.filter(isOpen).map((v) => ({ ...v, activities: s.activities.filter((a) => a.visitId === v.id).sort((a, b) => a.sequence - b.sequence) }));
      const others = usesOf(this.content, open, place.name).filter((u) => u.visit.id !== visit.id);
      if (going && place.single && others.length && !shareReason) {
        const o = others[0];
        throw new GatehouseError('BAY_TAKEN', `${place.name} is ${o.state === 'IN_USE' ? 'in use by' : 'allocated to'} ${o.visit.registration}. Choose another bay, or say why both are going to it.`, o.visit.id);
      }

      // Where the rule has its own place, its wording is kept when the same place is chosen. Anything else needs a reason.
      const evaluation = evaluate(this.content, { company: visit.company, vehicle: visit.vehicle, purpose: activity.purpose, goods: activity.goods, trailer: visit.trailer });
      const rule = evaluation.fields.reportingPoint;
      const fixed = rule.kind === 'SUGGESTED' ? rule.value : '';
      const asRule = !!fixed && placeFor(this.content, fixed)?.name === place.name;
      if (fixed && !asRule && !reason) throw new GatehouseError('INVALID', `This load normally goes to ${fixed}. Say why it is going to ${place.name}.`);

      const before = structuredClone(activity);
      const { purpose, goods, trailer, reference, depot, adviceNote, acks } = activity;
      const draft: Draft = {
        purpose, goods, trailer, reference, depot, adviceNote, acks, reportingPoint: asRule ? fixed : place.name, adviceFrom: toldBy,
        overrideReason: activity.overrideReason,
      };
      if (moving) draft.adviceNote = '';
      if (fixed && !asRule) draft.overrideReason = reason;
      // The old reason goes once nothing differs from the rule.
      else if (!changedFields(evaluation, draft, activity.sequence > 1).length) draft.overrideReason = '';
      Object.assign(activity, this.assess(visit, draft, activity.sequence === 1));
      activity.sentAt = going ? this.now() : null;
      this.settle(s, visit);
      if (activity.status === 'BOOKED') activity.bookedAt ??= this.now();
      visit.rowVersion++;
      const shared = going && others.length ? `. Shared with ${others.map((o) => o.visit.registration).join(' and ')}: ${shareReason}` : '';
      this.log(s, 'activity', activity.id, visit.id, 'BAY',
        !going ? `${place.name} planned for ${visit.registration} once it is empty, as told by ${toldBy}` : moving ? `${visit.registration} moved from ${from?.name ?? before.reportingPoint} to ${place.name}, as told by ${toldBy}: ${reason}${shared}` : `${place.name} allocated to ${visit.registration}, as told by ${toldBy}${shared}`,
        before, activity);
      return visit.id;
    });
    return this.visit(visitId)!;
  }

  confirmEntry(visitId: string, rowVersion: number): VisitView {
    this.change((s) => {
      const visit = this.editable(s, visitId, rowVersion);
      if (visit.status !== 'AT_GATE') throw new GatehouseError('INVALID', 'Entry is already confirmed.');
      if (s.incidents.some((i) => !i.clearedAt)) throw new GatehouseError('INVALID', 'Entry is stopped while the emergency is open. Vehicles may leave.');
      const first = jobsLeft(s.activities.filter((a) => a.visitId === visitId))[0];
      if (!first || first.status !== 'BOOKED') throw new GatehouseError('INVALID', 'The first entry still needs confirmation, so the vehicle cannot be sent in yet.');
      const restricted = restrictionIn(s, visit.registration);
      if (restricted && !visit.authorisedBy) {
        throw new GatehouseError('INVALID', `${visit.registration} must not enter without authorisation from ${restricted.authorisers}. Record who authorised it first.`);
      }
      const before = structuredClone(visit);
      visit.enteredAt = this.now();
      visit.status = 'ON_SITE';
      visit.rowVersion++;
      this.log(s, 'visit', visitId, visitId, 'ENTRY', `Officer confirmed the vehicle entered, sent to ${first.reportingPoint}`, before, visit);
    });
    return this.visit(visitId)!;
  }

  /** Records that a vehicle has finished the job it is on: emptied, or loaded. It stays where it is until it is sent on. */
  finishJob(activityId: string, rowVersion: number): VisitView {
    return this.onJob(activityId, rowVersion, (s, visit, a) => {
      if (a.doneAt) throw new GatehouseError('INVALID', 'This job is already marked as finished.');
      if (!this.isNow(s, a) || !a.sentAt) throw new GatehouseError('INVALID', 'The vehicle has not been sent to this job yet.');
      a.doneAt = this.now();
      return `${visit.registration} is ${a.purpose === 'DELIVERING' ? 'empty' : 'loaded'} at ${a.reportingPoint}`;
    });
  }
  /** Puts right a job that was marked finished too soon. The vehicle goes back to it, and anything after it waits again. */
  reopenJob(activityId: string, rowVersion: number): VisitView {
    return this.onJob(activityId, rowVersion, (s, visit, a) => {
      if (!a.doneAt) throw new GatehouseError('INVALID', 'This job is not marked as finished.');
      a.doneAt = null;
      for (const x of s.activities) if (x.visitId === visit.id && x.id !== a.id && isLive(x) && !x.doneAt) x.sentAt = null;
      return `${visit.registration} is not finished at ${a.reportingPoint} after all`;
    });
  }
  /** Sends a vehicle to the next job. A lorry that still has a load to drop is never sent for its collection. */
  sendToJob(activityId: string, rowVersion: number): VisitView {
    return this.onJob(activityId, rowVersion, (s, visit, a) => {
      if (!this.isNow(s, a)) {
        const first = jobsLeft(s.activities.filter((x) => x.visitId === visit.id))[0];
        throw new GatehouseError('INVALID', `Unload first. ${visit.registration} is not empty yet${first?.reportingPoint ? ` at ${first.reportingPoint}` : ''}.`);
      }
      if (a.sentAt) throw new GatehouseError('INVALID', `${visit.registration} has already been sent to ${a.reportingPoint}.`);
      if (a.status !== 'BOOKED') throw new GatehouseError('INVALID', `This job is not confirmed yet. ${a.missing[0] ?? ''}`.trim());
      const other = this.bayTaken(a.reportingPoint, visit.id)[0];
      if (other) throw new GatehouseError('BAY_TAKEN', `${a.reportingPoint} is ${other.state === 'IN_USE' ? 'in use by' : 'allocated to'} ${other.visit.registration}. Wait for it to leave, or choose another bay.`, other.visit.id);
      a.sentAt = this.now();
      return `${visit.registration} sent to ${a.reportingPoint} to ${a.purpose === 'DELIVERING' ? 'unload' : 'collect'}`;
    });
  }
  private onJob(activityId: string, rowVersion: number, work: (s: State, visit: Visit, a: Activity) => string): VisitView {
    const visitId = this.change((s) => {
      const activity = s.activities.find((a) => a.id === activityId);
      if (!activity) throw new GatehouseError('NOT_FOUND', 'That entry no longer exists.');
      const visit = this.editable(s, activity.visitId, rowVersion);
      if (visit.status !== 'ON_SITE') throw new GatehouseError('INVALID', 'The vehicle has not gone in yet.');
      if (!isLive(activity)) throw new GatehouseError('INVALID', 'This entry is closed.');
      const before = structuredClone(activity);
      const summary = work(s, visit, activity);
      visit.rowVersion++;
      this.log(s, 'activity', activity.id, visit.id, 'JOB', summary, before, activity);
      return visit.id;
    });
    return this.visit(visitId)!;
  }
  private isNow(s: State, activity: Activity): boolean {
    return jobsLeft(s.activities.filter((a) => a.visitId === activity.visitId))[0]?.id === activity.id;
  }
  /** At the gate, only the first job's bay is given out. A job added there can change which one that is. */
  private settle(s: State, visit: Visit): void {
    if (visit.status !== 'AT_GATE') return;
    const [now, ...later] = jobsLeft(s.activities.filter((a) => a.visitId === visit.id));
    if (now) now.sentAt = now.reportingPoint ? (now.sentAt ?? this.now()) : null;
    for (const a of later) a.sentAt = null;
  }

  /** Records the person who authorised a restricted vehicle. The software never authorises anything itself. */
  authoriseEntry(visitId: string, rowVersion: number, by: string): VisitView {
    this.change((s) => {
      const visit = this.editable(s, visitId, rowVersion);
      if (!tidy(by)) throw new GatehouseError('INVALID', 'Enter who authorised the vehicle.');
      const before = structuredClone(visit);
      visit.authorisedBy = tidy(by);
      visit.rowVersion++;
      this.log(s, 'visit', visitId, visitId, 'AUTHORISED', `Entry for ${visit.registration} authorised by ${visit.authorisedBy}, as told to ${this.actor().name}`, before, visit);
    });
    return this.visit(visitId)!;
  }

  /**
   * Corrects what was recorded about the vehicle, while it is still here. The bay and the paperwork stay as they were
   * given: those belong to each load and are changed there. Once the vehicle has left, nothing can be changed.
   */
  editVehicle(visitId: string, rowVersion: number, next: VehicleDetails, reason: string): VisitView {
    this.change((s) => {
      const visit = this.editable(s, visitId, rowVersion);
      const clean = { registration: tidy(next.registration).toUpperCase(), company: tidy(next.company), vehicle: next.vehicle, trailer: tidy(next.trailer) };
      if (!registrationKey(clean.registration)) throw new GatehouseError('INVALID', 'Enter the registration.');
      if (!clean.company) throw new GatehouseError('INVALID', 'Enter the company.');
      if (clean.vehicle === 'ARTIC' && visit.trailer && !clean.trailer) throw new GatehouseError('INVALID', 'Enter the trailer number.');
      const before = structuredClone(visit);
      const named = { registration: 'Registration', company: 'Company', vehicle: 'Vehicle', trailer: 'Trailer' } as const;
      const changed = (Object.keys(named) as (keyof VehicleDetails)[]).filter((k) => clean[k] !== visit[k]);
      if (!changed.length) throw new GatehouseError('INVALID', 'Nothing has been changed yet.');
      if (!reason.trim()) throw new GatehouseError('INVALID', 'Say why it is being changed.');
      const twin = s.visits.find((v) => v.id !== visitId && isOpen(v) && v.registrationKey === registrationKey(clean.registration));
      if (twin && registrationKey(clean.registration) !== visit.registrationKey) throw new GatehouseError('DUPLICATE_OPEN', `${twin.registration} is already here on another visit.`, twin.id);
      Object.assign(visit, clean, { registrationKey: registrationKey(clean.registration) });
      if (clean.trailer !== before.trailer) {
        for (const a of s.activities.filter((x) => x.visitId === visitId && isLive(x))) {
          // A delivery is booked under its trailer number, so the reference follows it.
          if (before.trailer && a.reference === before.trailer) a.reference = clean.trailer;
          a.trailer = clean.trailer;
        }
      }
      visit.rowVersion++;
      const words = { VAN: 'van', RIGID: 'rigid', ARTIC: 'artic', OTHER: 'other' };
      const say = (k: keyof VehicleDetails, v: Visit) => (k === 'vehicle' ? words[v.vehicle] : v[k] || 'blank');
      this.log(s, 'visit', visitId, visitId, 'CORRECTION', `${changed.map((k) => `${named[k]} changed from ${say(k, before)} to ${say(k, visit)}`).join('. ')}: ${tidy(reason)}`, before, visit);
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
  recordDecision(activityId: string, decision: Decision['decision'], authorisedBy: string, reason: string, about: Decision['about'] = 'STAMP'): Decision {
    return this.change((s) => {
      const activity = s.activities.find((a) => a.id === activityId);
      if (!activity || !isLive(activity)) throw new GatehouseError('INVALID', 'This entry is closed.');
      if (!authorisedBy.trim() || !reason.trim()) throw new GatehouseError('INVALID', 'Record who decided and what they said.');
      const d: Decision = {
        id: this.id(s, 'D'), visitId: activity.visitId, activityId, about, decision, authorisedBy: tidy(authorisedBy), reason: tidy(reason),
        officer: this.actor().name, at: this.now(),
      };
      s.decisions.push(d);
      this.log(s, 'activity', activityId, activity.visitId, 'DECISION', `${about === 'PASS' ? 'Gate pass missing' : 'Paperwork missing'}. ${decision === 'AUTHORISED' ? 'Authorised to leave' : 'Told to wait'} by ${d.authorisedBy}: ${d.reason}`, null, d);
      return d;
    });
  }

  /** What stops this entry being closed, in words. Null means nothing does. */
  blocker(line: CheckoutLine): string | null {
    const activity = this.activity(line.activityId);
    if (!activity) return 'That entry no longer exists.';
    if (line.outcome === 'NOT_COMPLETED') {
      if (!line.reason.trim()) return 'Say why this was not completed.';
    } else {
      if (activity.status === 'AWAITING') return 'This entry was never confirmed. Complete its details, or mark it as not done.';
      if (!line.stamp) return activity.purpose === 'COLLECTING' ? 'Say whether you have seen the stamp.' : 'Say whether you have seen the paperwork.';
      if (line.stamp === 'MISSING' && !this.allowed(activity.id, 'STAMP')) return 'Record a decision that lets the vehicle leave.';
    }
    if (!this.passesDue(this.visit(activity.visitId)!).some((a) => a.id === activity.id)) return null;
    if (!line.pass) return 'Take the gate pass back, or say that it is missing.';
    return line.pass === 'RETURNED' || this.allowed(activity.id, 'PASS') ? null : 'The gate pass is missing. Record a decision that lets the vehicle leave.';
  }
  /** Whether the last decision about this lets the vehicle go. Permission for a missing stamp does not cover a missing pass. */
  private allowed(activityId: string, about: Decision['about']): boolean {
    return this.decisions(activityId).filter((d) => d.about === about).at(-1)?.decision === 'AUTHORISED';
  }

  checkout(visitId: string, rowVersion: number, registrationChecked: boolean, lines: CheckoutLine[], trailerOut = ''): VisitView {
    this.change((s) => {
      const visit = this.editable(s, visitId, rowVersion);
      if (visit.status !== 'ON_SITE') throw new GatehouseError('INVALID', 'Entry was never confirmed. Confirm entry first, or cancel the visit.');
      if (!registrationChecked) throw new GatehouseError('INVALID', 'Check the registration against the vehicle first.');
      const open = s.activities.filter((a) => a.visitId === visitId && isLive(a));
      const missed = open.filter((a) => !lines.some((l) => l.activityId === a.id));
      if (missed.length) throw new GatehouseError('INVALID', `${missed.length} open ${missed.length === 1 ? 'entry has' : 'entries have'} not been selected. Deal with each one before the vehicle leaves.`);
      const before = structuredClone(visit);
      const due = this.passesDue(this.visit(visitId)!).map((a) => a.id);
      const missing: string[] = [];
      for (const line of lines) {
        const activity = open.find((a) => a.id === line.activityId);
        if (!activity) throw new GatehouseError('INVALID', 'One of the selected entries is not open on this visit.');
        const problem = this.blocker(line);
        if (problem) throw new GatehouseError('INVALID', problem);
        Object.assign(activity, { status: line.outcome, stamp: line.stamp, passBack: due.includes(activity.id) ? line.pass : null, outcomeReason: tidy(line.reason), closedAt: this.now() });
        if (activity.passBack === 'MISSING') missing.push(activity.purpose === 'COLLECTING' ? 'collection' : 'delivery');
      }
      visit.departedAt = this.now();
      visit.status = 'DEPARTED';
      if (visit.vehicle === 'ARTIC') visit.trailerOut = tidy(trailerOut) || visit.trailer;
      const swapped = visit.trailerOut && visit.trailerOut !== visit.trailer ? `. Came with trailer ${visit.trailer || 'not recorded'}, left with ${visit.trailerOut}` : '';
      visit.rowVersion++;
      this.log(s, 'visit', visitId, visitId, 'DEPARTURE', `${visit.registration} signed out after ${elapsed(visit.arrivedAt, visit.departedAt)}${due.length ? `, ${due.length - missing.length} of ${due.length} gate ${due.length === 1 ? 'pass' : 'passes'} back` : ''}${missing.length ? `. Missing: ${missing.join(' and ')}` : ''}${swapped}`, before, { visit, lines });
    });
    return this.visit(visitId)!;
  }

  /** Lets a vehicle out during an emergency without holding it for paperwork. */
  emergencyExit(visitId: string, rowVersion: number): VisitView {
    this.change((s) => {
      const visit = this.editable(s, visitId, rowVersion);
      if (!s.incidents.some((i) => !i.clearedAt)) throw new GatehouseError('INVALID', 'There is no open emergency. Sign the vehicle out in the usual way.');
      const before = structuredClone(visit);
      for (const a of s.activities.filter((x) => x.visitId === visitId && isLive(x))) {
        Object.assign(a, { status: 'NOT_COMPLETED', closedAt: this.now(), outcomeReason: 'Left during an emergency. Paperwork and gate passes not checked.' });
      }
      visit.departedAt = this.now();
      visit.status = 'DEPARTED';
      visit.rowVersion++;
      this.log(s, 'visit', visitId, visitId, 'EMERGENCY_EXIT', `${visit.registration} left during an emergency. Paperwork and gate passes not checked`, before, visit);
    });
    return this.visit(visitId)!;
  }

  /* ---------- Radio calls ---------- */
  startCall(activityId: string): Call {
    return this.change((s) => {
      const activity = s.activities.find((a) => a.id === activityId);
      if (!activity || !isLive(activity)) throw new GatehouseError('INVALID', 'This entry is closed.');
      if (s.calls.some((c) => c.activityId === activityId && c.outcome === 'RINGING')) throw new GatehouseError('INVALID', 'Record how the last call ended first.');
      const call: Call = { id: this.id(s, 'C'), visitId: activity.visitId, activityId, at: this.now(), endedAt: null, outcome: 'RINGING', response: '', officer: this.actor().name };
      s.calls.push(call);
      const n = s.calls.filter((c) => c.activityId === activityId).length;
      this.log(s, 'activity', activityId, activity.visitId, 'CALL', `Radio call ${n} made to the ${this.content.calls.team}`, null, call);
      return call;
    });
  }
  endCall(callId: string, outcome: 'ANSWERED' | 'NO_ANSWER', response = ''): void {
    this.change((s) => {
      const call = s.calls.find((c) => c.id === callId);
      if (!call || call.outcome !== 'RINGING') throw new GatehouseError('INVALID', 'That call has already ended.');
      if (outcome === 'ANSWERED' && !response.trim()) throw new GatehouseError('INVALID', 'Write down what they said.');
      const waited = (Date.parse(this.now()) - Date.parse(call.at)) / 1000;
      if (outcome === 'NO_ANSWER' && waited < this.content.calls.waitSeconds) throw new GatehouseError('INVALID', 'Give them the full wait before recording no answer.');
      Object.assign(call, { outcome, response: tidy(response), endedAt: this.now() });
      this.log(s, 'activity', call.activityId, call.visitId, 'CALL', outcome === 'ANSWERED' ? `${this.content.calls.team} answered the radio: ${call.response}` : `No answer on the radio from the ${this.content.calls.team}`, null, call);
    });
  }
  /** The officer's own decision, offered only after every call has gone unanswered. */
  useFallback(activityId: string, rowVersion: number): VisitView {
    const a = this.activity(activityId);
    const point = a && this.content.calls.fallback[a.goods];
    if (!a || !point) throw new GatehouseError('INVALID', 'There is no fallback for this load.');
    if (!this.fallbackReady(activityId)) throw new GatehouseError('INVALID', 'Make all the calls and wait after each one first.');
    return this.updateActivity(activityId, rowVersion, {
      ...a, reportingPoint: point, adviceFrom: this.actor().name, adviceNote: `No answer from the ${this.content.calls.team} after ${this.content.calls.attempts} radio calls. Officer used the fallback.`,
    });
  }

  /* ---------- Emergencies and handover ---------- */
  startIncident(): Incident {
    return this.change((s) => {
      if (s.incidents.some((i) => !i.clearedAt)) throw new GatehouseError('INVALID', 'An emergency is already open.');
      const incident: Incident = { id: this.id(s, 'I'), startedAt: this.now(), stoppedAt: null, clearedAt: null, clearedBy: '', notes: [] };
      s.incidents.push(incident);
      this.log(s, 'incident', incident.id, null, 'EMERGENCY', 'Emergency started. Entry stopped', null, incident);
      return incident;
    });
  }
  private changeIncident(summary: string, work: (i: Incident) => void) {
    this.change((s) => {
      const incident = s.incidents.find((i) => !i.clearedAt);
      if (!incident) throw new GatehouseError('INVALID', 'There is no open emergency.');
      const before = structuredClone(incident);
      work(incident);
      this.log(s, 'incident', incident.id, null, 'EMERGENCY', summary, before, incident);
    });
  }
  noteIncident(text: string): void {
    if (!text.trim()) throw new GatehouseError('INVALID', 'Write what happened first.');
    this.changeIncident(`Emergency note: ${tidy(text)}`, (i) => i.notes.push({ at: this.now(), officer: this.actor().name, text: tidy(text) }));
  }
  /** The alarm going quiet is recorded on its own. It never reopens the gate. */
  stopIncident(): void {
    this.changeIncident('Alarm stopped. Entry still stopped', (i) => {
      if (i.stoppedAt) throw new GatehouseError('INVALID', 'The stop time is already recorded.');
      i.stoppedAt = this.now();
    });
  }
  clearIncident(by: string): void {
    if (!by.trim()) throw new GatehouseError('INVALID', 'Record who gave the all clear.');
    this.changeIncident(`All clear given by ${tidy(by)}. Entry open`, (i) => {
      if (!i.stoppedAt) throw new GatehouseError('INVALID', 'Record when the alarm stopped first.');
      Object.assign(i, { clearedAt: this.now(), clearedBy: tidy(by) });
    });
  }
  /** Adds one job for the next officer. It is saved at once, so a long shift can build the list as it goes. */
  addInstruction(draft: InstructionDraft): Instruction {
    return this.change((s) => {
      if (!tidy(draft.text)) throw new GatehouseError('INVALID', 'Write what the next officer should do.');
      const visit = draft.visitId ? s.visits.find((v) => v.id === draft.visitId && isOpen(v)) : undefined;
      if (draft.visitId && !visit) throw new GatehouseError('NOT_FOUND', 'That vehicle is no longer here.');
      const i: Instruction = {
        id: this.id(s, 'T'), text: tidy(draft.text), important: !!draft.important, visitId: visit?.id ?? '', registration: visit?.registration ?? '',
        from: this.actor().name, at: this.now(), handoverId: '', to: '', doneAt: null, doneBy: '',
      };
      s.instructions.push(i);
      this.log(s, 'instruction', i.id, visit?.id ?? null, 'INSTRUCTION', `Instruction for the next officer: ${i.text}`, null, i);
      return i;
    });
  }
  /** Takes back an instruction that has not been handed over yet. */
  removeInstruction(id: string): void {
    this.change((s) => {
      const i = s.instructions.find((x) => x.id === id);
      if (!i) throw new GatehouseError('NOT_FOUND', 'That instruction no longer exists.');
      if (i.handoverId) throw new GatehouseError('INVALID', 'This was already handed over. Mark it done instead.');
      s.instructions = s.instructions.filter((x) => x.id !== id);
      this.log(s, 'instruction', id, i.visitId || null, 'INSTRUCTION', `Instruction taken back: ${i.text}`, i, null);
    });
  }
  completeInstruction(id: string): void {
    this.change((s) => {
      const i = s.instructions.find((x) => x.id === id);
      if (!i) throw new GatehouseError('NOT_FOUND', 'That instruction no longer exists.');
      if (i.doneAt) throw new GatehouseError('INVALID', `${i.doneBy} already marked this done.`);
      const before = structuredClone(i);
      i.doneAt = this.now();
      i.doneBy = this.actor().name;
      this.log(s, 'instruction', id, i.visitId || null, 'INSTRUCTION', `Instruction done: ${i.text}`, before, i);
    });
  }
  handOver(to: string, notes: string, done: string[]): Handover {
    return this.change((s) => {
      if (!to.trim()) throw new GatehouseError('INVALID', 'Enter who is taking over.');
      const checks = this.content.handoverChecks;
      const h: Handover = {
        id: this.id(s, 'H'), at: this.now(), from: this.actor().name, to: tidy(to), notes: tidy(notes),
        done: checks.filter((c) => done.includes(c)), notDone: checks.filter((c) => !done.includes(c)), openVisits: s.visits.filter(isOpen).map((v) => v.registration), instructions: [],
      };
      // Anything still open goes on to the next officer with the new ones.
      const passed = s.instructions.filter((i) => !i.doneAt);
      for (const i of passed) {
        i.handoverId ||= h.id;
        i.to = h.to;
      }
      h.instructions = passed.map((i) => i.id);
      s.handovers.push(h);
      const count = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;
      this.log(s, 'handover', h.id, null, 'HANDOVER', `Shift handed to ${h.to} with ${count(h.openVisits.length, 'vehicle')} open and ${count(passed.length, 'instruction')}`, null, h);
      return h;
    });
  }

  /* ---------- Daily collection plans ---------- */
  /** Saves an uploaded plan. A haulier has one plan a day, so a new upload replaces the earlier one for that day. */
  postNotice(draft: NoticeDraft): Notice {
    return this.change((s) => {
      if (this.actor().role !== 'SUPERVISOR') throw new GatehouseError('FORBIDDEN', 'Only a supervisor can post a notice.');
      if (!tidy(draft.title) || !tidy(draft.text)) throw new GatehouseError('INVALID', 'Give the notice a heading and say what to do.');
      const registration = tidy(draft.registration ?? '').toUpperCase();
      if (registration && !tidy(draft.authorisers ?? '')) throw new GatehouseError('INVALID', 'Say who can authorise this vehicle.');
      if (registration && restrictionIn(s, registration)) throw new GatehouseError('INVALID', `${registration} already has a notice.`);
      const notice: Notice = {
        id: this.id(s, 'N'), title: tidy(draft.title), text: tidy(draft.text), icon: draft.icon ?? (registration ? 'shield-alert' : 'pin'), collections: !!draft.collections,
        registration, registrationKey: registrationKey(registration), authorisers: registration ? tidy(draft.authorisers!) : '', postedBy: this.actor().name, postedAt: this.now(),
      };
      s.notices.push(notice);
      this.log(s, 'notice', notice.id, null, 'NOTICE', `Notice posted: ${notice.title}`, null, notice);
      return notice;
    });
  }
  removeNotice(id: string): void {
    this.change((s) => {
      if (this.actor().role !== 'SUPERVISOR') throw new GatehouseError('FORBIDDEN', 'Only a supervisor can take a notice down.');
      const notice = s.notices.find((n) => n.id === id);
      if (!notice) throw new GatehouseError('NOT_FOUND', 'That notice has already been taken down.');
      s.notices = s.notices.filter((n) => n.id !== id);
      this.log(s, 'notice', id, null, 'NOTICE', `Notice taken down: ${notice.title}`, notice, null);
    });
  }
  /** The officer coming on duty has been shown the notices. */
  noticesShown(): void {
    this.change((s) => {
      if (s.notices.length) this.log(s, 'notice', 'all', null, 'NOTICE', `${this.actor().name} was shown the ${s.notices.length} notices at the start of the shift`, null, null);
    });
  }

  importPlan(up: PlanUpload): Plan[] {
    return this.change((s) => {
      const haulier = tidy(up.haulier);
      if (!haulier) throw new GatehouseError('INVALID', 'Choose the haulier this plan is for.');
      const usable = up.loads.filter((l) => l.drops.length);
      if (!usable.length) throw new GatehouseError('INVALID', 'No loads were found in that sheet.');
      const days = [...new Set(usable.map((l) => l.day || up.day))].sort();
      if (days.some((d) => !/^\d{4}-\d{2}-\d{2}$/.test(d))) throw new GatehouseError('INVALID', 'Choose the day this plan is for.');
      return days.map((day) => {
        const old = s.plans.filter((p) => p.day === day && nameKey(p.haulier) === nameKey(haulier));
        s.plans = s.plans.filter((p) => !old.includes(p));
        s.planLoads = s.planLoads.filter((l) => !old.some((p) => p.id === l.planId));
        const plan: Plan = { id: this.id(s, 'N'), haulier, day, layout: up.layout, source: tidy(up.source), uploadedAt: this.now(), uploadedBy: this.actor().name };
        s.plans.push(plan);
        const mine = usable.filter((l) => (l.day || up.day) === day);
        for (const l of mine) s.planLoads.push({ ...structuredClone(l), reference: tidy(l.reference), day, id: this.id(s, 'L'), planId: plan.id, haulier, key: referenceKey(l.reference) });
        this.log(s, 'plan', plan.id, null, 'PLAN', `Daily plan ${old.length ? 'replaced' : 'uploaded'} for ${haulier}, ${ukDate(`${day}T12:00:00Z`)}: ${mine.length} ${mine.length === 1 ? 'load' : 'loads'}`, old[0] ?? null, plan);
        return plan;
      });
    });
  }
  /** Adds one load typed in from a paper plan. */
  addPlanLoad(haulier: string, day: string, load: PlanLoadDraft): PlanLoad {
    return this.change((s) => {
      const name = tidy(haulier);
      if (!name) throw new GatehouseError('INVALID', 'Enter the haulier.');
      if (!referenceKey(load.reference)) throw new GatehouseError('INVALID', 'Enter the job reference.');
      if (s.planLoads.some((l) => l.day === day && l.key === referenceKey(load.reference))) throw new GatehouseError('INVALID', `Reference ${tidy(load.reference)} is already on the plan for that day.`);
      let plan = s.plans.find((p) => p.day === day && nameKey(p.haulier) === nameKey(name));
      if (!plan) s.plans.push((plan = { id: this.id(s, 'N'), haulier: name, day, layout: 'BY_HAND', source: 'Added by hand', uploadedAt: this.now(), uploadedBy: this.actor().name }));
      const saved: PlanLoad = { ...structuredClone(load), reference: tidy(load.reference), day, id: this.id(s, 'L'), planId: plan.id, haulier: plan.haulier, key: referenceKey(load.reference) };
      s.planLoads.push(saved);
      this.log(s, 'plan', plan.id, null, 'PLAN', `Load ${saved.reference} added by hand to the plan for ${plan.haulier}`, null, saved);
      return saved;
    });
  }
  removePlan(planId: string): void {
    this.supervisorOnly('remove a plan');
    this.change((s) => {
      const plan = s.plans.find((p) => p.id === planId);
      if (!plan) throw new GatehouseError('NOT_FOUND', 'That plan no longer exists.');
      s.plans = s.plans.filter((p) => p.id !== planId);
      s.planLoads = s.planLoads.filter((l) => l.planId !== planId);
      this.log(s, 'plan', planId, null, 'PLAN', `Daily plan removed for ${plan.haulier}, ${ukDate(`${plan.day}T12:00:00Z`)}`, plan, null);
    });
  }

  /* ---------- Passes and export ---------- */
  recordPass(activityId: string, result: Pass['result']): void {
    this.change((s) => {
      const activity = s.activities.find((a) => a.id === activityId);
      if (!activity) throw new GatehouseError('NOT_FOUND', 'That entry no longer exists.');
      const pass: Pass = { id: this.id(s, 'P'), activityId, visitId: activity.visitId, result, at: this.now(), officer: this.actor().name };
      s.passes.push(pass);
      this.log(s, 'activity', activityId, activity.visitId, 'PASS', result === 'PRINTED' ? 'Pass printed' : 'Printer unavailable, manual form used', null, pass);
    });
  }
  /** Notes in the audit trail that records left the app. */
  recordExport(summary: string): void {
    this.supervisorOnly('export records');
    this.change((s) => this.log(s, 'report', 'traffic', null, 'EXPORT', summary, null, null));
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
  /** Works out how far a planned load has got from the booking records. The plan itself is never changed by a booking. */
  private loadView(l: PlanLoad): PlanLoadView {
    const now = this.now();
    const today = ukDay(now);
    const near = (v: Visit) => Math.abs(Date.parse(`${l.day}T12:00:00Z`) - Date.parse(v.arrivedAt)) < 36 * 3_600_000;
    const hit = l.key
      ? this.state.activities
          .filter((a) => a.purpose === 'COLLECTING' && a.status !== 'CANCELLED' && referenceKey(a.reference) === l.key)
          .map((a) => ({ a, v: this.state.visits.find((v) => v.id === a.visitId)! }))
          .filter(({ v }) => near(v))
          .sort((x, y) => y.v.arrivedAt.localeCompare(x.v.arrivedAt))[0]
      : undefined;
    const progress: PlanLoadView['progress'] = !hit
      ? l.day < today ? 'NO_RECORD' : 'DUE'
      : hit.v.status === 'AT_GATE' ? 'AT_GATE' : hit.v.status === 'ON_SITE' ? 'ON_SITE' : hit.a.status === 'NOT_COMPLETED' ? 'LEFT_WITHOUT' : 'COLLECTED';
    const [h, m] = l.collect.split(':').map(Number);
    const [nh, nm] = ukTime(now).split(':').map(Number);
    const days = Math.round((Date.parse(`${l.day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
    return {
      ...l, progress, visit: hit?.v ?? null, pallets: l.drops.reduce((sum, d) => sum + (d.pallets ?? 0), 0),
      dueIn: l.collect ? days * 1440 + h * 60 + m - (nh * 60 + nm) : null,
    };
  }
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
    if (!isOpen(visit)) throw new GatehouseError('INVALID', 'This vehicle has left, so its record is locked.');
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
      ...assessed, id: this.id(s, 'A'), visitId: visit.id, sequence, bookedAt: assessed.missing.length ? null : this.now(), closedAt: null, outcomeReason: '', stamp: null, passBack: null,
      sentAt: null, doneAt: null,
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
