export type Purpose = 'COLLECTING' | 'DELIVERING';
export type VehicleType = 'VAN' | 'RIGID' | 'ARTIC' | 'OTHER';
export type SourceStatus = 'CONFIRMED' | 'OBSERVED' | 'PENDING' | 'PROPOSED';
export type FieldName = 'trailer' | 'reference' | 'depot' | 'reportingPoint';
export const FIELD_NAMES: FieldName[] = ['trailer', 'reference', 'depot', 'reportingPoint'];
export type Role = 'OFFICER' | 'SUPERVISOR';
export interface Actor {
  id: string;
  name: string;
  role: Role;
}

/* ---------- Site content (everything specific to one site) ---------- */
export interface RuleField {
  value: string | null;
  status: SourceStatus;
}
export interface RuleAction {
  kind: string;
  text: string;
  channel?: number;
  attempts?: number;
  point?: string;
  note?: string;
}
export interface Rule {
  id: string;
  match: { goods?: string; purpose?: string; vehicleType?: string; companyAliases?: string[] };
  fields: Partial<Record<FieldName, RuleField>>;
  actions: RuleAction[];
  source: string;
  questionIds?: string[];
}
/** Presentation and safety notes that sit beside a rule. They never change the rule's own values. */
export interface RuleNote {
  title: string;
  why: string;
  /** Indexes into rule.actions that the officer must tick before the entry is complete. */
  acknowledge?: number[];
  /** Goods that fit a company's fixed route when the rule itself names no goods. */
  compatibleGoods?: string[];
  /** Who to ask when a value has to come from someone on site. */
  ask?: string;
  hints?: Partial<Record<FieldName, string>>;
}
export interface GoodsOption {
  code: string;
  label: string;
  icon: string;
  /** Set when this choice cannot be routed until the officer finds out more. */
  clarify?: string;
}
export interface Company {
  name: string;
  aliases: string[];
  verified: boolean;
  hint?: string;
}
export interface Question {
  id: string;
  text: string;
}
export interface GuideSection {
  id: string;
  title: string;
  lines: string[];
}
export interface DemoVisit {
  registration: string;
  vehicle: VehicleType;
  company: string;
  minutesAgo: number;
  entered?: boolean;
  departedMinutesAgo?: number;
  activities: (Partial<Draft> & { purpose: Purpose; goods: string })[];
}
/** Somewhere a vehicle can stop. x and y are where its rear sits, heading is where its front points. */
export interface Place {
  name: string;
  x: number;
  y: number;
  heading: 'N' | 'E' | 'S' | 'W';
  route: [number, number][];
}
export interface CallPolicy {
  team: string;
  attempts: number;
  waitSeconds: number;
  /** Load code to the reporting point an officer may choose once every call has gone unanswered. */
  fallback: Record<string, string>;
}
export interface SiteContent {
  places: Place[];
  calls: CallPolicy;
  handoverChecks: string[];
  longStayMinutes: number;
  rulesVersion: string;
  rulesDate: string;
  rules: Rule[];
  notes: Record<string, RuleNote>;
  goods: GoodsOption[];
  depots: string[];
  points: Record<string, string>;
  companies: Company[];
  unverifiedNames: string[];
  unverifiedNameNote: string;
  questions: Question[];
  siteName: string;
  guide: GuideSection[];
  /** The notices the demo starts with. */
  dutyNotices: NoticeDraft[];
  notices: { stampMissing: string; exemptDepot: string; exemption: string; deliveryPaperwork: string; emergencyExit: string };
  demo: DemoVisit[];
  plans: SamplePlan[];
  /** Minutes before the planned collection time at which an arrival counts as early. */
  earlyMinutes: number;
}

/* ---------- Rule evaluation ---------- */
export interface EvaluationInput {
  company: string;
  vehicle: VehicleType;
  purpose: Purpose;
  goods: string;
  trailer: string;
}
/**
 * SUGGESTED  the rule gives a value; changing it needs a reason
 * DRIVER     the officer reads or asks for it
 * ADVICE     the rule says someone on site decides each time
 * PENDING    the rule itself is unresolved; advice must be recorded
 */
export type FieldKind = 'SUGGESTED' | 'DRIVER' | 'ADVICE' | 'PENDING';
export interface FieldSuggestion {
  kind: FieldKind;
  value: string;
  options?: string[];
  note: string;
}
export interface Evaluation {
  outcome: 'MATCHED' | 'REVIEW';
  ruleId: string | null;
  rulesVersion: string;
  title: string;
  why: string;
  ask: string;
  /** Set when goods or colour must be established before the entry can be completed. */
  clarify: string | null;
  fields: Record<FieldName, FieldSuggestion>;
  acknowledge: { index: number; text: string }[];
  driver: string[];
  radio: { text: string; channel?: number }[];
  notes: string[];
  questionIds: string[];
  warnings: string[];
  candidates: { id: string; title: string }[];
}

/* ---------- Records ---------- */
export interface Draft {
  purpose: Purpose;
  goods: string;
  trailer: string;
  reference: string;
  depot: string;
  reportingPoint: string;
  adviceFrom: string;
  adviceNote: string;
  overrideReason: string;
  acks: number[];
}
export type VisitStatus = 'AT_GATE' | 'ON_SITE' | 'DEPARTED' | 'CANCELLED';
export type ActivityStatus = 'AWAITING' | 'BOOKED' | 'COMPLETED' | 'NOT_COMPLETED' | 'CANCELLED';
export interface Visit {
  id: string;
  registration: string;
  registrationKey: string;
  vehicle: VehicleType;
  company: string;
  trailer: string;
  arrivedAt: string;
  enteredAt: string | null;
  departedAt: string | null;
  status: VisitStatus;
  createdBy: string;
  /** Who authorised entry, when a notice says this vehicle needs authorisation. Empty otherwise, or until someone does. */
  authorisedBy: string;
  rowVersion: number;
}
export interface Activity extends Draft {
  id: string;
  visitId: string;
  sequence: number;
  status: ActivityStatus;
  missing: string[];
  bookedAt: string | null;
  closedAt: string | null;
  outcomeReason: string;
  stamp: StampState | null;
  ruleId: string | null;
  rulesVersion: string;
  /** What the officer entered and what the rules suggested at the time. Never rewritten by later rules. */
  snapshot: { input: EvaluationInput; evaluation: Evaluation; at: string };
}
export type StampState = 'SEEN' | 'MISSING';
export interface Decision {
  id: string;
  visitId: string;
  activityId: string;
  decision: 'AUTHORISED' | 'WAIT';
  authorisedBy: string;
  reason: string;
  officer: string;
  at: string;
}
export interface Pass {
  id: string;
  activityId: string;
  visitId: string;
  result: 'PRINTED' | 'MANUAL_FORM';
  at: string;
  officer: string;
}
export interface Call {
  id: string;
  visitId: string;
  activityId: string;
  at: string;
  endedAt: string | null;
  outcome: 'RINGING' | 'ANSWERED' | 'NO_ANSWER';
  response: string;
  officer: string;
}
export interface Incident {
  id: string;
  startedAt: string;
  stoppedAt: string | null;
  clearedAt: string | null;
  clearedBy: string;
  notes: { at: string; officer: string; text: string }[];
}
export interface Handover {
  id: string;
  at: string;
  from: string;
  to: string;
  notes: string;
  done: string[];
  notDone: string[];
  openVisits: string[];
}
/* ---------- Daily collection plans ---------- */
export type PlanLayout = 'LOAD_SHEET' | 'DEPOT_DAY' | 'BY_HAND';
export interface PlanDrop {
  to: string;
  pallets: number | null;
  shipment: string;
  booking: string;
  loading: string;
}
/** One lorry load. Several delivery points can ride on one reference. */
export interface PlanLoadDraft {
  reference: string;
  /** YYYY-MM-DD when the sheet gives a collection date, otherwise empty. */
  day: string;
  collect: string;
  depart: string;
  mode: string;
  customer: string;
  from: string;
  temperature: string;
  drops: PlanDrop[];
}
export interface Plan {
  id: string;
  haulier: string;
  day: string;
  layout: PlanLayout;
  source: string;
  uploadedAt: string;
  uploadedBy: string;
}
export interface PlanLoad extends PlanLoadDraft {
  id: string;
  planId: string;
  haulier: string;
  key: string;
}
export type PlanProgress = 'DUE' | 'AT_GATE' | 'ON_SITE' | 'COLLECTED' | 'LEFT_WITHOUT' | 'NO_RECORD';
export interface PlanLoadView extends PlanLoad {
  progress: PlanProgress;
  pallets: number;
  visit: Visit | null;
  /** Minutes from now until the planned collection time. Negative once it has passed. Null when the sheet gives no time. */
  dueIn: number | null;
}
export interface PlanCheck {
  state: 'ON_PLAN' | 'OTHER_DAY' | 'NOT_ON_PLAN' | 'NO_PLAN';
  load: PlanLoadView | null;
  /** The plan names a different haulier from the one being booked in. */
  otherHaulier: boolean;
  /** Another open or finished visit already used this reference. */
  usedBy: Visit | null;
  early: boolean;
  loadsToday: number;
}
export interface SamplePlan {
  haulier: string;
  layout: 'LOAD_SHEET' | 'DEPOT_DAY';
  /** collectIn is minutes from now, so the sample day always has loads behind and ahead of the clock. */
  loads: (Omit<Partial<PlanLoadDraft>, 'drops'> & { reference: string; drops: (Partial<PlanDrop> & { to: string })[]; dayOffset?: number; collectIn: number })[];
}
export interface AuditEvent {
  id: string;
  at: string;
  actor: string;
  role: Role;
  entity: string;
  entityId: string;
  visitId: string | null;
  action: string;
  summary: string;
  before: unknown;
  after: unknown;
}
/** A short reminder for whoever is on duty, as pinned up in a gatehouse. A supervisor posts and removes them. */
export interface NoticeDraft {
  title: string;
  text: string;
  icon?: string;
  /** Book in repeats the notice beside every collection. */
  collections?: boolean;
  /** Set when the notice is about one vehicle that must not enter without authorisation. */
  registration?: string;
  /** Who may authorise that vehicle, by role. */
  authorisers?: string;
}
export interface Notice extends Required<NoticeDraft> {
  id: string;
  registrationKey: string;
  postedBy: string;
  postedAt: string;
}
/** One line of the bay guide: where a kind of load reports, as the rules have it. */
export interface BayGuideRow {
  ruleId: string;
  title: string;
  icon: string;
  purpose: Purpose | null;
  /** Who the line is for when it is not everyone: a vehicle type, named companies, or both. */
  who: string;
  /** BAY: goes straight there. CALL: a person names the place each time. OPEN: not settled. */
  kind: 'BAY' | 'CALL' | 'OPEN';
  /** The reporting point for BAY, otherwise who to ask. */
  sendTo: string;
  /** The name of the place on the yard plan, when there is one. */
  place: string;
  note: string;
}
export interface State {
  schema: 5;
  seq: number;
  visits: Visit[];
  activities: Activity[];
  decisions: Decision[];
  passes: Pass[];
  calls: Call[];
  incidents: Incident[];
  handovers: Handover[];
  plans: Plan[];
  planLoads: PlanLoad[];
  notices: Notice[];
  audit: AuditEvent[];
  requests: Record<string, string>;
  answers: Record<string, string>;
}
export interface VisitView extends Visit {
  activities: Activity[];
}
export interface TrafficRow {
  visit: Visit;
  activity: Activity;
}
