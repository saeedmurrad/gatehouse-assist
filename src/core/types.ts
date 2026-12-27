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
  /** 'phone' and 'radio' are words to say to `to`; 'driver' is said to the driver. */
  kind: string;
  text: string;
  to?: string;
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
}
/** Presentation and safety notes that sit beside a rule. They never change the rule's own values. */
export interface RuleNote {
  /** The places it can be when a person chooses each time between a few. */
  either?: string[];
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
  /** When its delivery was finished and it was sent to its collection. */
  emptiedMinutesAgo?: number;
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
  /** True for a bay that takes one vehicle at a time. An area such as a yard takes several. */
  single?: boolean;
  /** The marked ground of the place on the plan, as x, y, width and height. It shows the state and can be selected. */
  pad?: [number, number, number, number];
}
/** The drawing of the site, as outlines. A real site supplies its own, and nothing else in the app changes. */
export interface YardPlan {
  width: number;
  height: number;
  /** Where the plan starts from the top, when it is not 0. */
  top?: number;
  /** Shapes drawn back to front. The kind picks the paint. */
  shapes: { kind: 'verge' | 'grass' | 'tree' | 'tarmac' | 'road' | 'fence' | 'kerb' | 'lane' | 'marking' | 'shadow' | 'roof' | 'ridge' | 'shutter'; d: string }[];
  /** Text on the plan. A short form is used on small plans. */
  labels: { kind: 'zone' | 'ground' | 'bay'; text: string; short?: string; x: number; y: number; shortX?: number }[];
  /** The road in, from the edge of the plan to the gate. Each place's own route carries on from it. */
  entrance: [number, number][];
  barrier: string;
  /** Where a vehicle that leaves drives off the plan. */
  exit: [number, number][];
  /** Other ways a vehicle can be driven: through roads, and the way out of an area. */
  lanes: [number, number][][];
  /** Where vehicles wait at the gate, and where a vehicle on site with no place is drawn. */
  gateQueue: { x: number; y: number; step: number; heading: Place['heading'] };
  unplaced: { x: number; y: number; step: number; heading: Place['heading'] };
}
/** A vehicle and the place it was last told to go to. ALLOCATED: told, still at the gate. IN_USE: sent in to it. */
export interface BayUse {
  visit: VisitView;
  activity: Activity;
  state: 'ALLOCATED' | 'IN_USE';
  since: string;
}
export interface BayState {
  place: Place;
  /** CLASH: more than one vehicle has been given a bay that takes one. */
  status: 'FREE' | 'ALLOCATED' | 'IN_USE' | 'CLASH';
  uses: BayUse[];
  /** Vehicles that come here for their next job, once they are empty. */
  next: VisitView[];
}
export interface CallPolicy {
  team: string;
  attempts: number;
  waitSeconds: number;
  /** Load code to the reporting point an officer may choose once every call has gone unanswered. */
  fallback: Record<string, string>;
}
export type TipPlace = 'VEHICLE' | 'LOAD' | 'DETAILS' | 'BAYS' | 'RADIO' | 'SIGN_OUT' | 'EMERGENCY' | 'SHIFT' | 'PRINTER';
export interface Tip {
  id: string;
  /** Where in the work it helps. */
  at: TipPlace[];
  icon: string;
  title: string;
  text: string;
}
export interface SiteContent {
  yard: YardPlan;
  places: Place[];
  /** The one team reached by radio. Everybody else is phoned from the gatehouse. */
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
  siteName: string;
  guide: GuideSection[];
  /** The notices the demo starts with. */
  dutyNotices: NoticeDraft[];
  notices: { stampMissing: string; passMissing: string; exemptDepot: string; exemption: string; deliveryPaperwork: string; emergencyExit: string };
  /** Short training tips, shown where the officer is working. */
  tips: Tip[];
  /** The handover the demo starts with. */
  demoHandover: { minutesAgo: number; from: string; to: string; notes: string; undone: string[]; instructions: { text: string; important?: boolean; done?: boolean }[] };
  /** Who usually gives a bay, offered as a quick choice. */
  bayGivers: string[];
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
  /** What to say to someone on site before or after the driver is sent, and how to reach them. */
  say: { by: 'PHONE' | 'RADIO'; to: string; text: string }[];
  notes: string[];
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
  /** The trailer it left with, which differs when one was dropped or swapped. Empty until an artic is signed out. */
  trailerOut: string;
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
  /** Whether the driver handed this entry's gate pass back on the way out. Null when it had none, or was let out in an emergency. */
  passBack: PassBack | null;
  /** When the vehicle was sent to this reporting point. Null while a later job waits for the first to be finished. */
  sentAt: string | null;
  /** When the vehicle finished this job on site: emptied for a delivery, loaded for a collection. */
  doneAt: string | null;
  ruleId: string | null;
  rulesVersion: string;
  /** What the officer entered and what the rules suggested at the time. Never rewritten by later rules. */
  snapshot: { input: EvaluationInput; evaluation: Evaluation; at: string };
}
export type StampState = 'SEEN' | 'MISSING';
export type PassBack = 'RETURNED' | 'MISSING';
export interface Decision {
  id: string;
  visitId: string;
  activityId: string;
  /** What was missing when they decided. */
  about: 'STAMP' | 'PASS';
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
export interface InstructionDraft {
  text: string;
  important?: boolean;
  /** The open visit it is about, if it is about one vehicle. */
  visitId?: string;
}
/** Something the officer on duty asks the next one to do. It stays in view until somebody marks it done. */
export interface Instruction {
  id: string;
  text: string;
  important: boolean;
  visitId: string;
  registration: string;
  from: string;
  at: string;
  /** Set when the shift is handed over. Until then it is still being written and can be removed. */
  handoverId: string;
  to: string;
  doneAt: string | null;
  doneBy: string;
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
  /** The instructions that were open when the shift changed. */
  instructions: string[];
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
  /** The plan names a different haulier from the one being signed in. */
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
  /** Sign in repeats the notice beside every collection. */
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
  /** The places to choose from, when the person called picks between a few. */
  either: string[];
  note: string;
}
export interface State {
  schema: 10;
  seq: number;
  visits: Visit[];
  activities: Activity[];
  decisions: Decision[];
  passes: Pass[];
  calls: Call[];
  incidents: Incident[];
  handovers: Handover[];
  instructions: Instruction[];
  plans: Plan[];
  planLoads: PlanLoad[];
  notices: Notice[];
  audit: AuditEvent[];
  requests: Record<string, string>;
}
export interface VisitView extends Visit {
  activities: Activity[];
}
export interface TrafficRow {
  visit: Visit;
  activity: Activity;
}
