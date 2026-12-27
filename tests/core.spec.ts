import { beforeEach, describe, expect, it } from 'vitest';
import { SAMPLE_SITE } from '../src/content/sample-site';
import { evaluate, reach } from '../src/core/engine';
import { emptyDraft, Gatehouse, GatehouseError, NewVisit, Storage } from '../src/core/gatehouse';
import { seed } from '../src/core/seed';
import { bayGuide, usualLoads } from '../src/core/guide';
import { driveTo, Pose, TURN } from '../src/core/drive';
import { driverWords, stageOf } from '../src/core/jobs';
import { placeFor, whereIs } from '../src/core/places';
import { depotDayRows, loadSheetRows, parseDelimited, parsePlan, referenceKey, toCsv, toDay, toTime } from '../src/core/plan';
import { USUAL, workbook } from '../src/core/register';
import { split } from '../src/core/suggest';
import { csvCell, elapsed, ukDay, ukTime } from '../src/core/text';
import { Draft, Place, PlanLoadDraft, Purpose, Role, State, VehicleType, VisitView } from '../src/core/types';

const ev = (company: string, vehicle: VehicleType, purpose: Purpose, goods: string, trailer = '') =>
  evaluate(SAMPLE_SITE, { company, vehicle, purpose, goods, trailer });

let saved: State | null;
let clock: string;
let role: Role;
let failWrites: boolean;
let app: Gatehouse;
const storage: Storage = {
  read: () => saved && structuredClone(saved),
  write: (s) => {
    if (failWrites) throw new Error('disk full');
    saved = structuredClone(s);
  },
};
const open = () => new Gatehouse(SAMPLE_SITE, storage, () => ({ id: 'u', name: 'Test', role }), () => clock);
const code = (work: () => unknown) => {
  try {
    work();
  } catch (e) {
    return (e as GatehouseError).code;
  }
  return 'OK';
};
const parcels: Draft = { ...emptyDraft('COLLECTING', 'PARCELS'), trailer: 'VAN', reference: 'PARCELS', depot: 'PARCEL DESK', reportingPoint: 'Parcel Desk, beside Bay 12' };
const van = (over: Partial<NewVisit> = {}): NewVisit => ({
  requestId: crypto.randomUUID(), registration: 'demo 1', registrationChecked: true, vehicle: 'VAN', company: 'Bramble Couriers', drafts: [parcels], ...over,
});
beforeEach(() => {
  saved = null;
  clock = '2026-12-27T10:00:00.000Z';
  role = 'SUPERVISOR';
  failWrites = false;
  app = open();
});

describe('rules', () => {
  it('standard collection asks for the job number and waits for the office to name a bay', () => {
    const e = ev('Northwell Haulage', 'ARTIC', 'COLLECTING', 'STANDARD', 'T1');
    expect(e.ruleId).toBe('S01');
    expect(e.fields.reference).toMatchObject({ kind: 'DRIVER', value: '' });
    expect(e.fields.reportingPoint).toMatchObject({ kind: 'ADVICE', value: '' });
  });
  it('a rule that is not settled leaves its value empty and never guesses', () => {
    const rules = SAMPLE_SITE.rules.map((r) => (r.id === 'S09' ? { ...r, fields: { ...r.fields, depot: { value: null, status: 'PENDING' as const }, reportingPoint: { value: null, status: 'PENDING' as const } } } : r));
    const site = { ...SAMPLE_SITE, rules };
    const e = evaluate(site, { company: 'X', vehicle: 'ARTIC', purpose: 'DELIVERING', goods: 'BUCKETS', trailer: 'T1' });
    expect(e.fields.depot).toMatchObject({ kind: 'PENDING', value: '' });
    expect(e.fields.reportingPoint).toMatchObject({ kind: 'PENDING', value: '' });
    expect(bayGuide(site).find((x) => x.ruleId === 'S09')).toMatchObject({ kind: 'OPEN', sendTo: 'the Yardman', place: '' });
  });
  it('sends each load to the bay on the sign', () => {
    const at = (goods: string) => ev('X', 'ARTIC', 'DELIVERING', goods, 'T1').fields.reportingPoint.value;
    for (const g of ['PACKAGING', 'PROCONAS_FERNLEIGH', 'DOLLIES']) expect(at(g), g).toBe('Bay 1');
    expect(at('PACKAGING_OTHER')).toBe('Bay 14');
    expect(at('TRAYS_COLDWATER')).toBe('Opposite Bay 14');
    for (const g of ['BUCKETS', 'PROCONAS_COLDWATER', 'TRAYS_MERROW', 'Q_BOXES']) expect(at(g), g).toBe('Bay 18');
    for (const g of ['STANDARD', 'FLOWERS']) expect(at(g), g).toBe('Bay 42, round the back');
    expect(placeFor(SAMPLE_SITE, at('FLOWERS'))?.name).toBe('Bay 42');
    const blue = ev('X', 'ARTIC', 'COLLECTING', 'BLUE_PALLETS', 'T1').fields.reportingPoint;
    expect(blue).toMatchObject({ kind: 'ADVICE', value: '' });
    expect(blue.note).toContain('Bay 24 or Bay 10');
  });
  it('a company alone never chooses the route', () => {
    expect(ev('Kestrel Lane', 'ARTIC', 'COLLECTING', 'STANDARD').ruleId).toBe('S01');
    expect(ev('Kestrel Lane', 'VAN', 'COLLECTING', 'STANDARD').ruleId).toBe('S21');
  });
  it('a fixed company route with the wrong load, purpose or vehicle goes to a person', () => {
    expect(ev('Bramble Couriers', 'VAN', 'COLLECTING', 'PARCELS').ruleId).toBe('S19');
    for (const e of [ev('Bramble Couriers', 'VAN', 'COLLECTING', 'STANDARD'), ev('Bramble Couriers', 'VAN', 'DELIVERING', 'PARCELS'), ev('Larkspur', 'ARTIC', 'COLLECTING', 'FLOWERS')]) {
      expect(e.outcome).toBe('REVIEW');
      expect(e.candidates.length).toBeGreaterThan(0);
    }
  });
  it('unknown loads and pallet colours must be clarified', () => {
    expect(ev('Nobody', 'VAN', 'DELIVERING', 'UNKNOWN')).toMatchObject({ outcome: 'REVIEW', clarify: expect.any(String) });
    expect(ev('Pinder', 'ARTIC', 'COLLECTING', 'PALLETS_UNSURE').clarify).toContain('blue or white');
  });
  it('a delivery-only load cannot be collected', () => {
    expect(ev('X', 'ARTIC', 'COLLECTING', 'BUCKETS')).toMatchObject({ outcome: 'REVIEW', clarify: expect.any(String) });
  });
  it('a misspelt company is not matched to a fixed route', () => {
    expect(ev('Brambel Couriers', 'VAN', 'COLLECTING', 'PARCELS').ruleId).toBeNull();
  });
  it('a rigid is entered as RIGID, and its delivery uses the delivery note number', () => {
    expect(ev('Larkspur Flowers', 'RIGID', 'COLLECTING', 'FLOWERS').fields.trailer).toMatchObject({ kind: 'SUGGESTED', value: 'RIGID' });
    expect(ev('X', 'RIGID', 'DELIVERING', 'PACKAGING', 'RIGID').fields.reference).toMatchObject({ kind: 'DRIVER', value: '' });
  });
  it('every rule field, note and point resolves', () => {
    for (const r of SAMPLE_SITE.rules) {
      expect(SAMPLE_SITE.notes[r.id], r.id).toBeDefined();
      const p = r.fields.reportingPoint;
      if (p?.value && p.status === 'CONFIRMED' && !p.value.endsWith('_DIRECTION')) expect(SAMPLE_SITE.points[p.value], p.value).toBeDefined();
    }
  });
});

describe('arrivals', () => {
  it('books a complete entry and keeps arrival separate from entry', () => {
    const v = app.createVisit(van());
    expect(v).toMatchObject({ status: 'AT_GATE', enteredAt: null, registration: 'DEMO 1' });
    expect(v.activities[0].status).toBe('BOOKED');
    expect(app.confirmEntry(v.id, v.rowVersion).status).toBe('ON_SITE');
  });
  it('an incomplete entry is saved as awaiting and cannot be sent in', () => {
    const v = app.createVisit(van({ vehicle: 'ARTIC', company: 'Northwell', drafts: [{ ...emptyDraft('COLLECTING', 'STANDARD'), trailer: 'T1' }] }));
    expect(v.activities[0].status).toBe('AWAITING');
    expect(code(() => app.confirmEntry(v.id, v.rowVersion))).toBe('INVALID');
    const done = app.updateActivity(v.activities[0].id, v.rowVersion, { ...v.activities[0], reference: '0012A', depot: 'MAIN', reportingPoint: 'Bay 7', adviceFrom: 'Dispatch' });
    expect(done.activities[0]).toMatchObject({ status: 'BOOKED', reference: '0012A' });
  });
  it('collecting and delivering makes two entries with unloading first', () => {
    const v = app.createVisit(van({ vehicle: 'ARTIC', company: 'Northwell', drafts: [
      { ...emptyDraft('COLLECTING', 'STANDARD'), trailer: 'T9' },
      { ...emptyDraft('DELIVERING', 'BUCKETS'), trailer: 'T9', reference: 'T9', depot: 'YARD', reportingPoint: 'Bay 18' },
    ] }));
    expect(v.activities.map((a) => [a.purpose, a.status])).toEqual([['DELIVERING', 'BOOKED'], ['COLLECTING', 'AWAITING']]);
    expect(app.confirmEntry(v.id, v.rowVersion).status).toBe('ON_SITE');
  });
  it('changing a suggested value needs a reason', () => {
    const v = app.createVisit(van({ drafts: [{ ...parcels, reference: 'OTHER' }] }));
    expect(v.activities[0].missing.join()).toContain('reason');
  });
  it('the same request twice makes one visit', () => {
    const req = van();
    expect(app.createVisit(req).id).toBe(app.createVisit(req).id);
    expect(saved!.visits).toHaveLength(1);
  });
  it('warns about a second open visit unless a reason is given', () => {
    app.createVisit(van());
    expect(code(() => app.createVisit(van({ registration: 'DEMO-1' })))).toBe('DUPLICATE_OPEN');
    expect(code(() => app.createVisit(van({ registration: 'DEMO-1', duplicateReason: 'Different vehicle' })))).toBe('OK');
  });
  it('refuses a stale edit from another tab', () => {
    const v = app.createVisit(van());
    open().confirmEntry(v.id, v.rowVersion);
    expect(code(() => app.cancelVisit(v.id, v.rowVersion, 'x'))).toBe('CONFLICT');
  });
  it('a failed write is reported and leaves nothing behind', () => {
    failWrites = true;
    expect(code(() => app.createVisit(van()))).toBe('NOT_SAVED');
    failWrites = false;
    expect(app.openVisits()).toHaveLength(0);
  });
});

describe('departures', () => {
  const onSite = () => {
    const v = app.createVisit(van());
    return app.confirmEntry(v.id, v.rowVersion);
  };
  const line = (id: string, stamp: 'SEEN' | 'MISSING' | null) => [{ activityId: id, outcome: 'COMPLETED' as const, stamp, pass: 'RETURNED' as const, reason: '' }];
  it('closes with a stamp, across midnight', () => {
    clock = '2026-12-27T23:55:00.000Z';
    const v = onSite();
    clock = '2026-12-28T00:20:00.000Z';
    const out = app.checkout(v.id, v.rowVersion, true, line(v.activities[0].id, 'SEEN'));
    expect(out.status).toBe('DEPARTED');
    expect(app.elapsed(out)).toBe('25 min');
    expect(app.findOpen('demo1')).toHaveLength(0);
  });
  it('a missing stamp needs an authorised decision, and waiting is not one', () => {
    const v = onSite();
    const a = v.activities[0].id;
    const go = () => app.checkout(v.id, v.rowVersion, true, line(a, 'MISSING'));
    expect(code(go)).toBe('INVALID');
    app.recordDecision(a, 'WAIT', 'Dispatch', 'Checking');
    expect(code(go)).toBe('INVALID');
    app.recordDecision(a, 'AUTHORISED', 'Dispatch', 'Confirmed by phone');
    expect(code(go)).toBe('OK');
  });
  it('every open entry must be chosen', () => {
    let v = onSite();
    v = app.addActivity(v.id, v.rowVersion, { ...parcels }, 'r2');
    expect(code(() => app.checkout(v.id, v.rowVersion, true, line(v.activities[0].id, 'SEEN')))).toBe('INVALID');
  });
});

describe('gate passes at sign out', () => {
  const both = () => {
    let v = app.createVisit(van());
    v = app.confirmEntry(v.id, v.rowVersion);
    return app.addActivity(v.id, v.rowVersion, { ...parcels }, 'second');
  };
  const lines = (v: VisitView, ...pass: ('RETURNED' | 'MISSING' | null)[]) => v.activities.map((a, i) => ({ activityId: a.id, outcome: 'COMPLETED' as const, stamp: 'SEEN' as const, pass: pass[i], reason: '' }));
  it('asks for one pass for one job and two once a second job is added', () => {
    const one = app.createVisit(van());
    expect(app.passesDue(one)).toHaveLength(1);
    expect(app.passesDue(app.addActivity(one.id, one.rowVersion, { ...parcels }, 'second'))).toHaveLength(2);
  });
  it('does not let the vehicle go until every pass is answered for', () => {
    const v = both();
    expect(code(() => app.checkout(v.id, v.rowVersion, true, lines(v, 'RETURNED', null)))).toBe('INVALID');
    const out = app.checkout(v.id, v.rowVersion, true, lines(v, 'RETURNED', 'RETURNED'));
    expect(out.activities.map((a) => a.passBack)).toEqual(['RETURNED', 'RETURNED']);
  });
  it('a missing pass needs its own decision, which a stamp decision does not give', () => {
    const v = both();
    const go = () => app.checkout(v.id, v.rowVersion, true, lines(v, 'RETURNED', 'MISSING'));
    app.recordDecision(v.activities[1].id, 'AUTHORISED', 'Dispatch', 'Stamp is fine');
    expect(code(go)).toBe('INVALID');
    app.recordDecision(v.activities[1].id, 'AUTHORISED', 'Dispatch', 'Let it go', 'PASS');
    expect(code(go)).toBe('OK');
  });
  it('a job left undone still has a pass to hand back', () => {
    const v = both();
    const undone = lines(v, 'RETURNED', null).map((l, i) => (i ? { ...l, outcome: 'NOT_COMPLETED' as const, stamp: null, reason: 'Load not ready' } : l));
    expect(code(() => app.checkout(v.id, v.rowVersion, true, undone))).toBe('INVALID');
  });
  it('an emergency never waits for passes', () => {
    const v = both();
    app.startIncident();
    expect(app.emergencyExit(v.id, v.rowVersion).status).toBe('DEPARTED');
  });
});

describe('one lorry, a delivery and then a collection', () => {
  const place = (visit: VisitView) => whereIs(SAMPLE_SITE, visit)?.place.name;
  const load = (reference = 'J1', bay = 'Bay 23') => ({ ...emptyDraft('COLLECTING', 'STANDARD'), reference, depot: 'MAIN', reportingPoint: bay, adviceFrom: 'Dispatch' });
  const boxes = { ...emptyDraft('DELIVERING', 'Q_BOXES'), trailer: 'T1', reference: 'T1', depot: 'YARD', reportingPoint: 'Bay 18' };
  const lorry = (reg = 'TWO 1', collection: Draft = load()) => {
    const v = app.createVisit(van({ requestId: reg, registration: reg, vehicle: 'ARTIC', company: 'Northwell', drafts: [collection, boxes] }));
    return app.confirmEntry(v.id, v.rowVersion);
  };
  it('is sent to unload first, whichever job was entered first, and the collection bay stays free', () => {
    const v = lorry();
    expect(place(v)).toBe('Bay 18');
    expect(stageOf(v)).toMatchObject({ stage: 'WORKING', now: { purpose: 'DELIVERING' }, next: { purpose: 'COLLECTING' } });
    expect(app.bayBoard().find((b) => b.place.name === 'Bay 23')).toMatchObject({ status: 'FREE', next: [{ registration: 'TWO 1' }] });
  });
  it('cannot be sent to collect until it is empty, and then moves', () => {
    let v = lorry();
    const [drop, pick] = v.activities.map((a) => a.id);
    expect(code(() => app.sendToJob(pick, v.rowVersion))).toBe('INVALID');
    v = app.finishJob(drop, v.rowVersion);
    expect(place(v)).toBe('Bay 18');
    v = app.sendToJob(pick, v.rowVersion);
    expect(place(v)).toBe('Bay 23');
    v = app.reopenJob(drop, v.rowVersion);
    expect(place(v)).toBe('Bay 18');
  });
  it('waits empty while its collection bay is in use', () => {
    const other = app.createVisit(van({ requestId: 'o', registration: 'OTHER 1', vehicle: 'RIGID', company: 'Kestrel', drafts: [{ ...load('J2'), trailer: 'RIGID' }] }));
    app.confirmEntry(other.id, other.rowVersion);
    let v = lorry();
    v = app.finishJob(v.activities[0].id, v.rowVersion);
    expect(code(() => app.sendToJob(v.activities[1].id, v.rowVersion))).toBe('BAY_TAKEN');
    v = app.allocateBay({ activityId: v.activities[1].id, rowVersion: v.rowVersion, place: 'Bay 25', toldBy: 'Dispatch', reason: 'Bay 23 in use' });
    expect(place(v)).toBe('Bay 25');
  });
  it('a bay given for the later job is only planned while it unloads', () => {
    let v = lorry('TWO 1', load('J1', ''));
    v = app.allocateBay({ activityId: v.activities[1].id, rowVersion: v.rowVersion, place: 'Bay 25', toldBy: 'Dispatch' });
    expect(place(v)).toBe('Bay 18');
    expect(v.activities[1].sentAt).toBeNull();
  });
  it('a delivery mentioned at the gate goes ahead of the collection already booked', () => {
    let v = app.createVisit(van({ vehicle: 'ARTIC', company: 'Northwell', drafts: [load()] }));
    v = app.addActivity(v.id, v.rowVersion, boxes, 'later');
    expect(place(v)).toBe('Bay 18');
    v = app.confirmEntry(v.id, v.rowVersion);
    expect(stageOf(v).now?.purpose).toBe('DELIVERING');
  });
  it('one sign out closes both, even when the collection was never made, and records a swapped trailer', () => {
    const v = lorry();
    const out = app.checkout(v.id, v.rowVersion, true, [
      { activityId: v.activities[0].id, outcome: 'COMPLETED', stamp: 'SEEN', pass: 'RETURNED', reason: '' },
      { activityId: v.activities[1].id, outcome: 'NOT_COMPLETED', stamp: null, pass: 'RETURNED', reason: 'Load not ready' },
    ], 'T9');
    expect(out).toMatchObject({ status: 'DEPARTED', trailer: 'T1', trailerOut: 'T9' });
    expect(out.activities.map((a) => a.status)).toEqual(['COMPLETED', 'NOT_COMPLETED']);
    expect(app.openVisits()).toEqual([]);
    expect(app.history(v.id)[0].summary).toContain('left with T9');
  });
  it('leaves at once in an emergency, whatever it was doing', () => {
    const v = lorry();
    app.startIncident();
    expect(app.emergencyExit(v.id, v.rowVersion).status).toBe('DEPARTED');
  });
  it('tells the driver about the delivery bay only', () => {
    const [q, s] = [{ purpose: 'DELIVERING' as const, load: 'Q boxes', place: 'Bay 18' }, { purpose: 'COLLECTING' as const, load: 'Standard load', place: 'Bay 23' }];
    expect(driverWords(q, s)).toContain('Go to Bay 18 and unload the Q boxes.');
    expect(driverWords(q, s)).not.toContain('Bay 23');
  });
  it('finds a plate that was typed wrongly at sign in, but does not offer one that is nothing like it', () => {
    lorry('QI24 HVP');
    expect(app.leaving('QI24 HVQ')).toEqual([]);
    expect(app.closeTo('QI24 HVQ').map((l) => l.visit.registration)).toEqual(['QI24 HVP']);
    expect(app.closeTo('0124 HVP')).toHaveLength(1);
    expect(app.closeTo('XX99 ABC')).toEqual([]);
  });
});

describe('who to phone and who to radio', () => {
  it('only the Yardman is reached by radio, and everybody else is phoned', () => {
    for (const rule of SAMPLE_SITE.rules) {
      for (const a of rule.actions.filter((x) => x.kind === 'phone' || x.kind === 'radio')) {
        expect(a.kind, rule.id).toBe(a.to === 'the Yardman' ? 'radio' : 'phone');
        expect(a.text.startsWith(a.kind === 'radio' ? 'Gatehouse to Yardman' : "Hello, it's the gatehouse."), rule.id).toBe(true);
      }
    }
    expect(reach(SAMPLE_SITE, 'Dispatch')).toBe('Phone Dispatch');
    expect(reach(SAMPLE_SITE, 'the office')).toBe('Phone the office');
    expect(reach(SAMPLE_SITE, 'the Yardman')).toBe('Radio the Yardman');
  });
});

describe('radio calls', () => {
  const pallets = () => app.createVisit(van({ vehicle: 'ARTIC', company: 'Pinder', drafts: [{ ...emptyDraft('COLLECTING', 'BLUE_PALLETS'), trailer: 'P1', reference: 'BLUE PALLET', depot: 'YARD', acks: [0] }] }));
  const wait = (s: number) => (clock = new Date(Date.parse(clock) + s * 1000).toISOString());
  it('offers the fallback only after three full unanswered calls', () => {
    const v = pallets();
    const a = v.activities[0].id;
    for (let i = 0; i < 3; i++) {
      expect(code(() => app.useFallback(a, v.rowVersion))).toBe('INVALID');
      const c = app.startCall(a);
      wait(5);
      expect(code(() => app.endCall(c.id, 'NO_ANSWER'))).toBe('INVALID');
      wait(20);
      app.endCall(c.id, 'NO_ANSWER');
    }
    expect(app.useFallback(a, v.rowVersion).activities[0]).toMatchObject({ status: 'BOOKED', reportingPoint: 'Holding area' });
  });
  it('an answer ends the count', () => {
    const a = pallets().activities[0].id;
    const c = app.startCall(a);
    app.endCall(c.id, 'ANSWERED', 'Send to the rear yard');
    expect(app.fallbackReady(a)).toBe(false);
  });
});

describe('emergency and handover', () => {
  it('stops entry until someone gives the all clear, and lets vehicles leave', () => {
    const waiting = app.createVisit(van());
    let inside = app.createVisit(van({ registration: 'demo 2' }));
    inside = app.confirmEntry(inside.id, inside.rowVersion);
    app.startIncident();
    expect(code(() => app.confirmEntry(waiting.id, waiting.rowVersion))).toBe('INVALID');
    expect(app.emergencyExit(inside.id, inside.rowVersion).status).toBe('DEPARTED');
    expect(code(() => app.clearIncident('Site manager'))).toBe('INVALID');
    app.stopIncident();
    expect(code(() => app.confirmEntry(waiting.id, waiting.rowVersion))).toBe('INVALID');
    expect(app.incidentLog(app.activeIncident()!)).not.toContain('All clear given');
    app.clearIncident('Site manager');
    expect(app.confirmEntry(waiting.id, waiting.rowVersion).status).toBe('ON_SITE');
  });
  it('hands over with what is still open', () => {
    app.createVisit(van());
    expect(app.handOver('Next officer', '', ['Printer has paper'])).toMatchObject({ openVisits: ['DEMO 1'], done: ['Printer has paper'] });
  });
});

describe('yard plan', () => {
  it('finds the right place from what an officer typed', () => {
    expect(placeFor(SAMPLE_SITE, 'Bay 14')?.name).toBe('Bay 14');
    expect(placeFor(SAMPLE_SITE, 'bay 3, chilled store')?.name).toBe('Bay 3');
    expect(placeFor(SAMPLE_SITE, 'opposite bay 14')?.name).toBe('Opposite Bay 14');
    expect(placeFor(SAMPLE_SITE, 'Parcel Desk, beside Bay 12')?.name).toBe('Parcel Desk');
    expect(placeFor(SAMPLE_SITE, 'Bay 43')).toBeUndefined();
    for (const p of SAMPLE_SITE.places) expect(p.route.at(-1)![0] <= SAMPLE_SITE.yard.width && p.route.at(-1)![1] <= SAMPLE_SITE.yard.height + SAMPLE_SITE.yard.top!, p.name).toBe(true);
  });
  it('can draw every route the rules suggest', () => {
    for (const p of [...Object.values(SAMPLE_SITE.points), ...Object.values(SAMPLE_SITE.calls.fallback)]) expect(placeFor(SAMPLE_SITE, p), p).toBeDefined();
  });
});

describe('records', () => {
  it('only a supervisor can export or read the audit trail', () => {
    app.createVisit(van());
    role = 'OFFICER';
    expect(code(() => app.trafficCsv({}))).toBe('FORBIDDEN');
    expect(code(() => app.audit())).toBe('FORBIDDEN');
    role = 'SUPERVISOR';
    expect(app.trafficCsv({})).toContain('"DEMO 1"');
    expect(app.audit()[0].action).toBe('EXPORT');
  });
  it('a rule change leaves old bookings as they were', () => {
    const v = app.createVisit(van());
    const newer = { ...SAMPLE_SITE, rulesVersion: 'sample 3.0', rules: SAMPLE_SITE.rules.filter((r) => r.id !== 'S19') };
    const later = new Gatehouse(newer, storage, () => ({ id: 'u', name: 'Test', role }), () => clock);
    expect(later.visit(v.id)!.activities[0].snapshot.evaluation).toMatchObject({ ruleId: 'S19', rulesVersion: 'sample 2.1' });
  });
  it('text is safe in spreadsheets and times are UK local', () => {
    expect(csvCell('=1+1')).toBe(`"'=1+1"`);
    expect(ukTime('2026-07-01T23:30:00Z')).toBe('00:30');
    expect(ukDay('2026-07-01T23:30:00Z')).toBe('2026-07-02');
    expect(elapsed('2026-10-25T00:30:00Z', '2026-10-25T02:30:00Z')).toBe('2 h 00 min');
  });
  it('the dummy data seeds cleanly', () => {
    seed(SAMPLE_SITE, storage, new Date(clock));
    app = open();
    expect(app.traffic()).toHaveLength(51);
    expect(app.summary()).toMatchObject({ onSite: 10, atGate: 3 });
    expect(app.onSiteSeries(12).at(-1)!.count).toBe(10);
    expect(app.turnaround().length).toBeGreaterThan(5);
    expect(app.traffic({ status: 'CLOSED' }).every((r) => r.activity.status === 'COMPLETED')).toBe(true);
  });
});

describe('daily plan', () => {
  const load = (reference: string, collect: string, to: string[], over: Partial<PlanLoadDraft> = {}): PlanLoadDraft => ({
    reference, day: '', collect, depart: '', mode: '', customer: 'Oakfield Fresh', from: 'Oakfield (Main)', temperature: '3',
    drops: to.map((t, i) => ({ to: t, pallets: 10 + i, shipment: i ? '' : '771201', booking: '', loading: '' })), ...over,
  });
  const collection = (reference: string, company = 'Northwell Haulage'): NewVisit => ({
    requestId: crypto.randomUUID(), registration: `QI20 ${reference.slice(-3)}`, registrationChecked: true, vehicle: 'ARTIC', company,
    drafts: [{ ...emptyDraft('COLLECTING', 'STANDARD'), trailer: 'T-1', reference, depot: 'MAIN', reportingPoint: 'Bay 7', adviceFrom: 'Dispatch' }],
  });

  it('reads a load sheet and keeps a multi-drop load together', () => {
    const rows = loadSheetRows([load('0045121', '14:30', ['Wexley RDC', 'Stanmoor RDC', 'Hollin Green RDC']), load('0045127', '15:30', ['Kirkby Vale RDC'])], '2026-12-27');
    const p = parsePlan(parseDelimited(toCsv(rows)));
    expect(p).toMatchObject({ layout: 'LOAD_SHEET', warnings: [] });
    expect(p.loads.map((l) => [l.reference, l.collect, l.drops.length])).toEqual([['0045121', '14:30', 3], ['0045127', '15:30', 1]]);
    expect(p.loads[0].drops[2]).toMatchObject({ to: 'Hollin Green RDC', pallets: 12 });
  });
  it('reads spreadsheet cells as well as text, and reports a row it cannot use', () => {
    const p = parsePlan([
      ['Printed 27/12/2026'],
      ['Customer', 'Collection Point', 'Delivery Point', 'Del Date', 'Pallets', 'Temperature', 'Collection Time', 'Shipment', 'Load ID'],
      ['Oakfield Fresh', 'Oakfield (Main)', 'Wexley RDC', new Date(Date.UTC(2026, 11, 27)), 5, 3, 0.25, 771202, 45121],
      ['Oakfield Fresh', 'Oakfield (Main)', 'Stanmoor RDC', new Date(Date.UTC(2026, 11, 27)), 8, 3, null, null, 45121],
      ['Oakfield Fresh', 'Oakfield (Main)', 'Penmarsh RDC', null, 20, 3, new Date(Date.UTC(1899, 11, 30, 16, 30)), 771208, null],
    ]);
    expect(p.loads).toHaveLength(1);
    expect(p.loads[0]).toMatchObject({ reference: '45121', collect: '06:00' });
    expect(p.warnings).toEqual(['Row 5 (Penmarsh RDC) has no Load ID, so it was left out.']);
    expect([toDay('27/12/26'), toDay(46383), toTime('9.05'), toTime('25:00')]).toEqual(['2026-12-27', '2026-12-27', '09:05', '']);
  });
  it('reads a depot day sheet with dated blocks, merged cells and ditto marks', () => {
    const hub = load('KL/26/4', '20:30', ['Thornwick', 'Wexley', 'Stanmoor'], { day: '2026-12-26', mode: 'Hub', depart: '21:00' });
    const split = load('4467', '15:00', ['Kirkby Vale', 'Kirkby Vale North'], { day: '2026-12-27', mode: 'Direct', depart: '16:00' });
    split.drops[0] = { ...split.drops[0], booking: '10:00', loading: 'Back Doors' };
    split.drops[1] = { ...split.drops[1], booking: '13:00', loading: 'Head Board' };
    const p = parsePlan(parseDelimited(toCsv(depotDayRows('Oakfield', [hub, split, load('4468', '16:00', ['Marlow Cross'], { day: '2026-12-27', mode: 'Direct' })], '2026-12-27'))));
    expect(p).toMatchObject({ layout: 'DEPOT_DAY', days: ['2026-12-26', '2026-12-27'], warnings: [] });
    expect(p.loads.map((l) => [l.reference, l.day, l.collect, l.mode, l.drops.length])).toEqual([
      ['KL/26/4', '2026-12-26', '20:30', 'Hub', 3], ['4467', '2026-12-27', '15:00', 'Direct', 2], ['4468', '2026-12-27', '16:00', 'Direct', 1],
    ]);
    expect(p.loads[1].drops.map((d) => [d.to, d.booking, d.loading])).toEqual([['Kirkby Vale', '10:00', 'Back Doors'], ['Kirkby Vale North', '13:00', 'Head Board']]);
  });
  it('accepts headings as the hauliers print them, split over two rows', () => {
    const p = parsePlan(parseDelimited([
      'Collect\t\t\t27/12/2026',
      'Depot\tDirect / Hub\tShipment\tFlowers (Pallets)\tTotal pallet space\tCollect Flowers\tDepart Flowers\tBooking\tLoading\tReference',
      'Thornwick\tDirect\t880413\t26\t26.00\t06:00\t07:00\t11:00\tN/A\t4466',
      'Marlow Cross\tDirect\t880416\t26\t26.00\t09:00\t10:00\t\tN/A\t',
      '\t\t\t52\t52.00',
    ].join('\n')));
    expect(p.loads.map((l) => [l.reference, l.day, l.drops[0].pallets])).toEqual([['4466', '2026-12-27', 26], ['', '2026-12-27', 26]]);
    expect(p.warnings[0]).toContain('Row 4 (Marlow Cross) has no reference yet');
    expect(parsePlan([['Name', 'Qty']]).layout).toBeNull();
  });
  it('matches references the way an officer reads them', () => {
    expect(referenceKey(' kl/26-4 ')).toBe('KL264');
    expect(referenceKey('0045121')).toBe(referenceKey('45121'));
    expect(referenceKey('0')).toBe('0');
  });
  it('a new upload replaces the plan for that haulier and day only', () => {
    app.importPlan({ haulier: 'Northwell Haulage', day: '2026-12-27', layout: 'LOAD_SHEET', source: 'a.csv', loads: [load('0045121', '14:30', ['Wexley RDC']), load('0045127', '15:30', ['Kirkby Vale RDC'])] });
    app.importPlan({ haulier: 'Kestrel Lane Logistics', day: '2026-12-27', layout: 'DEPOT_DAY', source: 'b.csv', loads: [load('4467', '15:00', ['Kirkby Vale'])] });
    app.importPlan({ haulier: 'northwell haulage', day: '2026-12-27', layout: 'LOAD_SHEET', source: 'c.csv', loads: [load('0045128', '16:30', ['Penmarsh RDC'])] });
    expect(app.plans('2026-12-27').map((p) => [p.plan.haulier, p.plan.source, p.loads.map((l) => l.reference)])).toEqual([
      ['Kestrel Lane Logistics', 'b.csv', ['4467']], ['northwell haulage', 'c.csv', ['0045128']],
    ]);
    expect(code(() => app.importPlan({ haulier: '', day: '2026-12-27', layout: 'LOAD_SHEET', source: '', loads: [load('1', '', ['X'])] }))).toBe('INVALID');
    expect(code(() => app.importPlan({ haulier: 'Northwell Haulage', day: '', layout: 'LOAD_SHEET', source: '', loads: [load('1', '', ['X'])] }))).toBe('INVALID');
    role = 'OFFICER';
    expect(code(() => app.removePlan(app.plans('2026-12-27')[0].plan.id))).toBe('FORBIDDEN');
  });
  it('checks a job reference against the plan and follows the load through the gate', () => {
    app.importPlan({ haulier: 'Northwell Haulage', day: '2026-12-27', layout: 'LOAD_SHEET', source: 'a.csv', loads: [load('0045121', '10:30', ['Wexley RDC', 'Stanmoor RDC']), load('0045127', '15:30', ['Kirkby Vale RDC'])] });
    app.importPlan({ haulier: 'Northwell Haulage', day: '2026-12-26', layout: 'LOAD_SHEET', source: 'y.csv', loads: [load('0045113', '09:30', ['Thornwick RDC'])] });
    expect(app.planCheck('', 'Northwell Haulage')).toBeNull();
    expect(app.planCheck('45121', 'Northwell Haulage')).toMatchObject({ state: 'ON_PLAN', otherHaulier: false, early: false, usedBy: null, load: { pallets: 21, dueIn: 30, progress: 'DUE' } });
    expect(app.planCheck('0045127', 'Kestrel Lane Logistics')).toMatchObject({ state: 'ON_PLAN', otherHaulier: true, early: true });
    expect(app.planCheck('0045113', 'Northwell Haulage')).toMatchObject({ state: 'OTHER_DAY', load: { progress: 'NO_RECORD' } });
    expect(app.planCheck('9999', 'Northwell Haulage')).toMatchObject({ state: 'NOT_ON_PLAN', loadsToday: 2 });
    expect(app.findReference('0045').map((l) => l.reference)).toEqual(['0045121', '0045127', '0045113']);

    let v = app.createVisit(collection('0045121'));
    expect(app.planCheck('0045121', 'Northwell Haulage')).toMatchObject({ usedBy: { id: v.id }, load: { progress: 'AT_GATE' } });
    expect(app.planCheck('0045121', 'Northwell Haulage', v.id)!.usedBy).toBeNull();
    v = app.confirmEntry(v.id, v.rowVersion);
    expect(app.planSummary('2026-12-27')).toMatchObject({ loads: 2, here: 1, due: 1, collected: 0, next: { reference: '0045127' } });
    app.checkout(v.id, v.rowVersion, true, [{ activityId: v.activities[0].id, outcome: 'COMPLETED', stamp: 'SEEN', pass: 'RETURNED', reason: '' }]);
    expect(app.plans('2026-12-27')[0].loads.map((l) => l.progress)).toEqual(['COLLECTED', 'DUE']);
    clock = '2026-12-27T17:00:00.000Z';
    expect(app.planSummary('2026-12-27').overdue.map((l) => l.reference)).toEqual(['0045127']);
  });
  it('takes a load typed in from a paper plan, once', () => {
    expect(app.planCheck('771', 'Pinder Pallets')!.state).toBe('NO_PLAN');
    app.addPlanLoad('Pinder Pallets', '2026-12-27', load('PP-771', '11:00', ['Yard']));
    expect(app.planCheck('pp771', 'Pinder Pallets')!.state).toBe('ON_PLAN');
    expect(code(() => app.addPlanLoad('Pinder Pallets', '2026-12-27', load('PP 771', '', ['Yard'])))).toBe('INVALID');
    expect(app.plans('2026-12-27')[0].plan.layout).toBe('BY_HAND');
  });
  it('the sample plans seed with loads collected, here and to come', () => {
    seed(SAMPLE_SITE, storage, new Date('2026-12-27T13:40:00Z'));
    clock = '2026-12-27T13:40:00.000Z';
    app = open();
    expect(app.planDays()).toEqual(['2026-12-27', '2026-12-26']);
    expect(app.planSummary('2026-12-27')).toMatchObject({ loads: 12, collected: 1, here: 2, due: 9 });
    expect(app.plans('2026-12-26').flatMap((p) => p.loads).find((l) => l.reference === 'KL/26/4')!.drops).toHaveLength(4);
  });
});

describe('notices', () => {
  const restricted = { title: 'QI19 RVX needs authorisation', text: 'Keep it at the gate.', registration: 'qi19 rvx', authorisers: 'the Site Manager' };

  it('only a supervisor posts or takes down a notice, and both are recorded', () => {
    role = 'OFFICER';
    expect(code(() => app.postNotice({ title: 'Fridges on', text: 'Ask at the gate.' }))).toBe('FORBIDDEN');
    role = 'SUPERVISOR';
    expect(code(() => app.postNotice({ title: ' ', text: 'Ask at the gate.' }))).toBe('INVALID');
    const n = app.postNotice({ title: 'Fridges on', text: 'Ask at the gate.', collections: true });
    expect(n).toMatchObject({ collections: true, registration: '', icon: 'pin', postedBy: 'Test' });
    role = 'OFFICER';
    expect(code(() => app.removeNotice(n.id))).toBe('FORBIDDEN');
    role = 'SUPERVISOR';
    app.removeNotice(n.id);
    expect(app.notices()).toEqual([]);
    expect(app.audit().map((a) => a.summary)).toEqual(['Notice taken down: Fridges on', 'Notice posted: Fridges on']);
  });
  it('a vehicle notice needs someone who can authorise it, and one notice per vehicle', () => {
    expect(code(() => app.postNotice({ ...restricted, authorisers: '' }))).toBe('INVALID');
    expect(app.postNotice(restricted)).toMatchObject({ registration: 'QI19 RVX', icon: 'shield-alert' });
    expect(code(() => app.postNotice({ ...restricted, registration: 'QI19RVX' }))).toBe('INVALID');
    expect(app.restriction('qi19  rvx')?.authorisers).toBe('the Site Manager');
    expect(app.restriction('QI19 RVA')).toBeUndefined();
    expect(app.restriction('')).toBeUndefined();
  });
  it('a restricted vehicle is booked in but cannot be sent in until a person is recorded as authorising it', () => {
    app.postNotice(restricted);
    role = 'OFFICER';
    let v = app.createVisit(van({ registration: 'QI19 RVX' }));
    expect(v).toMatchObject({ status: 'AT_GATE', authorisedBy: '' });
    expect(() => app.confirmEntry(v.id, v.rowVersion)).toThrow('QI19 RVX must not enter without authorisation from the Site Manager.');
    expect(code(() => app.authoriseEntry(v.id, v.rowVersion, '  '))).toBe('INVALID');
    v = app.authoriseEntry(v.id, v.rowVersion, 'Site Manager, by phone');
    expect(app.confirmEntry(v.id, v.rowVersion).status).toBe('ON_SITE');
    role = 'SUPERVISOR';
    expect(app.audit().map((e) => e.summary)).toContain('Entry for QI19 RVX authorised by Site Manager, by phone, as told to Test');
  });
  it('authorisation given at the gate is kept with the arrival, and other vehicles are not asked', () => {
    app.postNotice(restricted);
    const v = app.createVisit(van({ registration: 'QI19 RVX', authorisedBy: 'Dispatch Manager' }));
    expect(v.authorisedBy).toBe('Dispatch Manager');
    expect(app.audit().map((e) => e.summary)).toContain('Arrival recorded for QI19 RVX. Entry authorised by Dispatch Manager');
    expect(app.confirmEntry(v.id, v.rowVersion).status).toBe('ON_SITE');
    const other = app.createVisit(van({ registration: 'QI20 ABC', authorisedBy: 'Nobody asked' }));
    expect(other.authorisedBy).toBe('');
    expect(app.confirmEntry(other.id, other.rowVersion).status).toBe('ON_SITE');
  });
  it('the sample notices seed, and showing them to the officer coming on duty is recorded', () => {
    seed(SAMPLE_SITE, storage, new Date('2026-12-27T13:40:00Z'));
    app = open();
    expect(app.notices().map((n) => n.title)).toEqual(SAMPLE_SITE.dutyNotices.map((n) => n.title));
    expect(app.notices().filter((n) => n.collections)).toHaveLength(2);
    expect(app.restriction('QI19 RVX')?.authorisers).toBe('the Site Manager or the Dispatch Manager');
    app.noticesShown();
    expect(app.audit()[0].summary).toBe('Test was shown the 5 notices at the start of the shift');
  });
});

describe('bay guide', () => {
  const guide = bayGuide(SAMPLE_SITE);
  const line = (id: string) => guide.find((r) => r.ruleId === id)!;

  it('has one line for every rule, so it cannot disagree with Book in', () => {
    expect(guide.map((r) => r.ruleId)).toEqual(SAMPLE_SITE.rules.map((r) => r.id));
    for (const r of guide.filter((x) => x.kind === 'BAY' && !x.who)) {
      const rule = SAMPLE_SITE.rules.find((x) => x.id === r.ruleId)!;
      const e = ev('Any Haulier', 'ARTIC', rule.match.purpose as Purpose, rule.match.goods!, 'T1');
      expect(e.fields.reportingPoint.value, r.ruleId).toBe(r.sendTo);
    }
  });
  it('names the bay where the rule is settled, and finds it on the yard plan', () => {
    expect(line('S09')).toMatchObject({ kind: 'BAY', purpose: 'DELIVERING', sendTo: 'Bay 18', place: 'Bay 18', who: '' });
    expect(line('S19')).toMatchObject({ kind: 'BAY', sendTo: 'Parcel Desk, beside Bay 12', place: 'Parcel Desk', who: 'Vans, Bramble Couriers only' });
  });
  it('says what a bay is usually for', () => {
    expect(usualLoads(SAMPLE_SITE, 'Bay 18')).toBe('Buckets; Proconas, Coldwater; Trays, Merrow; Q boxes');
    expect(usualLoads(SAMPLE_SITE, 'Bay 10')).toBe('Blue pallets');
    expect(usualLoads(SAMPLE_SITE, 'Bay 9')).toBe('');
  });
  it('says who to call when a person names the place each time, with the fallback after unanswered calls', () => {
    expect(line('S01')).toMatchObject({ kind: 'CALL', sendTo: 'Dispatch', place: '' });
    expect(line('S13')).toMatchObject({ kind: 'CALL', sendTo: 'the Yardman', place: 'Holding area' });
    expect(line('S01').note).toBe('Phone Dispatch each time and they name the bay. Keep the driver at the gatehouse until they answer.');
    expect(line('S13').note).toBe('Hold the driver at the gatehouse and radio the Yardman first. It will be Bay 24 or Bay 10. If 3 radio calls go unanswered, the fallback is Holding area.');
  });
});

describe('bays', () => {
  const load = (over: Partial<Draft> = {}): Draft => ({ ...emptyDraft('COLLECTING', 'STANDARD'), trailer: 'T1', reference: '100', depot: 'MAIN', ...over });
  const arrive = (registration: string, drafts = [load()]) => app.createVisit(van({ registration, vehicle: 'ARTIC', company: 'Northwell Haulage', drafts }));
  const bay = (name: string) => app.bayBoard().find((b) => b.place.name === name)!;
  const give = (registration: string, place: string, over = {}) => {
    const v = app.openVisits().find((x) => x.registration === registration)!;
    return app.allocateBay({ activityId: v.activities[0].id, rowVersion: v.rowVersion, place, toldBy: 'Dispatch', ...over });
  };

  it('goes from free, to allocated at the gate, to in use once entry is confirmed', () => {
    arrive('AA1');
    expect(bay('Bay 5').status).toBe('FREE');
    expect(app.awaitingBay().map((v) => v.registration)).toEqual(['AA1']);
    clock = '2026-12-27T10:05:00.000Z';
    const v = give('AA1', 'Bay 5');
    expect(v.activities[0]).toMatchObject({ status: 'BOOKED', reportingPoint: 'Bay 5', adviceFrom: 'Dispatch' });
    expect(bay('Bay 5')).toMatchObject({ status: 'ALLOCATED', uses: [{ since: clock }] });
    clock = '2026-12-27T10:09:00.000Z';
    app.confirmEntry(v.id, v.rowVersion);
    expect(bay('Bay 5')).toMatchObject({ status: 'IN_USE', uses: [{ since: clock }] });
    expect(app.awaitingBay()).toEqual([]);
    expect(app.history(v.id).map((e) => e.summary)).toContain('Bay 5 allocated to AA1, as told by Dispatch');
  });
  it('never gives a bay without saying who gave it, or a move without a reason', () => {
    arrive('AA1');
    expect(code(() => give('AA1', 'Bay 5', { toldBy: ' ' }))).toBe('INVALID');
    expect(code(() => give('AA1', 'Bay 99'))).toBe('INVALID');
    give('AA1', 'Bay 5');
    expect(code(() => give('AA1', 'Bay 7'))).toBe('INVALID');
    const v = give('AA1', 'Bay 7', { reason: 'Bay 5 shutter stuck' });
    expect([bay('Bay 5').status, bay('Bay 7').status]).toEqual(['FREE', 'ALLOCATED']);
    expect(app.history(v.id).map((e) => e.summary)).toContain('AA1 moved from Bay 5 to Bay 7, as told by Dispatch: Bay 5 shutter stuck');
  });
  it('catches two vehicles given one bay, and shows it if a person decides to share', () => {
    arrive('AA1');
    arrive('BB2', [load({ reference: '200' })]);
    give('AA1', 'Bay 5');
    expect(code(() => give('BB2', 'Bay 5'))).toBe('BAY_TAKEN');
    expect(app.bayTaken('bay 5, chilled store', '').map((u) => u.visit.registration)).toEqual(['AA1']);
    give('BB2', 'Bay 5', { shareReason: 'Leaves in five minutes' });
    expect(bay('Bay 5')).toMatchObject({ status: 'CLASH' });
    give('BB2', 'Rear yard', { reason: 'Clear the bay' });
    give('AA1', 'Rear yard', { reason: 'Clear the bay' });
    expect(bay('Rear yard')).toMatchObject({ status: 'ALLOCATED', uses: [{}, {}] });
  });
  it('takes a bay back only before the vehicle has gone in', () => {
    arrive('AA1');
    let v = give('AA1', 'Bay 5');
    v = app.withdrawBay(v.activities[0].id, v.rowVersion, 'Dispatch changed the plan');
    expect(v.activities[0]).toMatchObject({ status: 'AWAITING', reportingPoint: '' });
    expect(bay('Bay 5').status).toBe('FREE');
    v = give('AA1', 'Bay 5');
    v = app.confirmEntry(v.id, v.rowVersion);
    expect(code(() => app.withdrawBay(v.activities[0].id, v.rowVersion, 'x'))).toBe('INVALID');
  });
  it('asks why when a load is sent somewhere other than the place in its rule', () => {
    const v = app.createVisit(van({ registration: 'CC3' }));
    expect(bay('Parcel Desk').status).toBe('ALLOCATED');
    expect(code(() => give('CC3', 'Bay 2'))).toBe('INVALID');
    expect(give('CC3', 'Bay 2', { reason: 'Desk closed' }).activities[0]).toMatchObject({ status: 'BOOKED', overrideReason: 'Desk closed' });
    expect(give('CC3', 'Parcel Desk', { reason: 'Open again' }).activities[0]).toMatchObject({ reportingPoint: 'Parcel Desk, beside Bay 12', overrideReason: '', status: 'BOOKED' });
    expect(app.visit(v.id)!.activities[0].sentAt).toBe(clock);
  });
  it('frees the bay when the vehicle leaves', () => {
    arrive('AA1');
    let v = give('AA1', 'Bay 5');
    v = app.confirmEntry(v.id, v.rowVersion);
    app.checkout(v.id, v.rowVersion, true, [{ activityId: v.activities[0].id, outcome: 'COMPLETED', stamp: 'SEEN', pass: 'RETURNED', reason: '' }]);
    expect(bay('Bay 5').status).toBe('FREE');
  });
  it('can draw a drive between any two places, ending exactly where the vehicle is parked', () => {
    const at = (p: Place): Pose => ({ x: p.x, y: p.y, turn: TURN[p.heading] });
    const { places, yard } = SAMPLE_SITE;
    const gate: Pose = { x: yard.gateQueue.x + 60, y: yard.gateQueue.y, turn: 180 };
    for (const to of places) {
      for (const [name, from] of [['gate', gate], ...places.filter((p) => p !== to).map((p) => [p.name, at(p)])] as [string, Pose][]) {
        const drive = driveTo(SAMPLE_SITE, from, 60, { place: to, end: at(to) });
        expect(drive, `${name} to ${to.name}`).toBeDefined();
        expect(drive!.at(0).x).toBeCloseTo(from.x);
        expect(drive!.at(0).y).toBeCloseTo(from.y);
        expect(drive!.at(1)).toEqual(at(to));
        // No jump between frames.
        for (let i = 1; i <= 200; i++) {
          const [a, b] = [drive!.at((i - 1) / 200), drive!.at(i / 200)];
          expect(Math.hypot(a.x - b.x, a.y - b.y), `${name} to ${to.name} at ${i}`).toBeLessThan(26);
        }
      }
      expect(driveTo(SAMPLE_SITE, at(to), 60, 'EXIT'), `${to.name} to exit`).toBeDefined();
    }
  }, 20_000);
});

describe('instructions for the next officer', () => {
  it('are saved as they are written, passed on at the handover and stay open until done', () => {
    const v = app.createVisit(van());
    const a = app.addInstruction({ text: 'Count the keys' });
    const b = app.addInstruction({ text: 'Chase the pass', visitId: v.id, important: true });
    const c = app.addInstruction({ text: 'Wrong one' });
    app.removeInstruction(c.id);
    expect(app.openInstructions()).toEqual([]);
    const h = app.handOver('Night officer', '', []);
    expect(h.instructions).toEqual([a.id, b.id]);
    expect(app.openInstructions().map((i) => [i.text, i.registration, i.to])).toEqual([['Chase the pass', 'DEMO 1', 'Night officer'], ['Count the keys', '', 'Night officer']]);
    expect(code(() => app.removeInstruction(a.id))).toBe('INVALID');
    app.completeInstruction(a.id);
    expect(code(() => app.completeInstruction(a.id))).toBe('INVALID');
    // What is still open goes on to the officer after.
    expect(app.handOver('Day officer', '', []).instructions).toEqual([b.id]);
    expect(app.openInstructions()).toMatchObject([{ to: 'Day officer' }]);
  });
  it('needs some words', () => expect(code(() => app.addInstruction({ text: ' ' }))).toBe('INVALID'));
});

describe('register for Excel and PDF', () => {
  it('uses the usual columns, oldest first, with an empty Time out until the vehicle leaves', () => {
    app.createVisit(van());
    clock = '2026-12-28T09:00:00.000Z';
    app.createVisit(van({ registration: 'demo 2' }));
    const [all, here] = workbook(SAMPLE_SITE, app.traffic(), { columns: USUAL, sheets: 'ONE' });
    expect(all.columns.map((c) => c.head)).toEqual(['Date', 'Haulier', 'Reference', 'Depot', 'Registration', 'Trailer number', 'Time in', 'Time out', 'Collecting or delivering']);
    expect(all.rows[0]).toEqual(['27/12/2026', 'Bramble Couriers', 'PARCELS', 'PARCEL DESK', 'DEMO 1', 'VAN', '10:00', '', 'Collecting']);
    expect([all.rows.length, here.rows.length]).toEqual([2, 2]);
    expect(workbook(SAMPLE_SITE, app.traffic(), { columns: ['registration'], sheets: 'DAILY' }).map((t) => [t.name, t.rows])).toEqual([
      ['Here now', [['DEMO 1'], ['DEMO 2']]], ['28-12-2026', [['DEMO 2']]], ['27-12-2026', [['DEMO 1']]],
    ]);
  });
});

describe('suggestions', () => {
  const plates = (typed?: string) => app.leaving(typed).map((l) => l.visit.registration);
  beforeEach(() => {
    seed(SAMPLE_SITE, storage, new Date('2026-12-27T13:40:00Z'));
    clock = '2026-12-27T13:40:00.000Z';
    app = open();
  });
  it('offers every vehicle on site at sign out, the longest here first, and none still at the gate', () => {
    expect(plates()[0]).toBe('QI72 GBR');
    expect(plates()).toHaveLength(10);
    expect(plates()).not.toContain('QI24 TDW');
  });
  it('finds one by plate, haulier, bay, trailer or reference', () => {
    expect(plates('qi74')).toEqual(['QI74 HVP']);
    expect(plates('klg')).toEqual(['QI21 KLG']);
    expect(plates('north')).toEqual(['QI23 NWH']);
    expect(plates('lane')).toEqual(['QI21 KLG']);
    expect(plates('bay 42')).toEqual(['QI26 TWG']);
    expect(plates('7')[0]).toBe('QI21 KLG');
    expect(plates('parcel')).toEqual(['QI22 BRM']);
    expect(plates('NW-2207')).toEqual(['QI23 NWH']);
    expect(plates('zzz')).toEqual([]);
  });
  it('offers loads still to come, and vehicles seen before that are not here now', () => {
    const { due, seen } = app.arriving();
    expect(due.length).toBeGreaterThan(3);
    expect(due.every((l) => l.progress === 'DUE')).toBe(true);
    expect(seen).toEqual([]);
    expect(app.arriving('4467').due.map((l) => l.reference)).toEqual(['4467']);
    const [nwb] = app.arriving('nwb').seen;
    expect(nwb).toMatchObject({ times: 4, visit: { registration: 'QI23 NWB', company: 'Northwell Haulage' } });
    expect(app.arriving('qi21 klg').seen).toEqual([]);
  });
  it('picks out the letters that were typed, whatever the spacing', () => {
    expect(split('QI23 NWH', '3n')).toEqual(['QI2', '3 N', 'WH']);
    expect(split('QI23 NWH', 'x')).toEqual(['QI23 NWH', '', '']);
  });
});

describe('editing', () => {
  const artic = () => app.createVisit(van({ registration: 'demo 9', vehicle: 'ARTIC', company: 'Northwel', drafts: [{ ...emptyDraft('DELIVERING', 'BUCKETS'), trailer: 'T1', reference: 'T1', depot: 'YARD', reportingPoint: 'Bay 18' }] }));
  it('corrects the vehicle while it is here, says what changed, and the reference follows the trailer', () => {
    let v = artic();
    const next = { registration: 'demo 8', company: 'Northwell Haulage', vehicle: 'ARTIC' as const, trailer: 'T2' };
    expect(code(() => app.editVehicle(v.id, v.rowVersion, next, ' '))).toBe('INVALID');
    v = app.editVehicle(v.id, v.rowVersion, next, 'Typed wrong');
    expect(v).toMatchObject({ ...next, registration: 'DEMO 8', registrationKey: 'DEMO8' });
    expect(v.activities[0]).toMatchObject({ trailer: 'T2', reference: 'T2', reportingPoint: 'Bay 18' });
    expect(app.history(v.id)[0].summary).toBe('Registration changed from DEMO 9 to DEMO 8. Company changed from Northwel to Northwell Haulage. Trailer changed from T1 to T2: Typed wrong');
    expect(code(() => app.editVehicle(v.id, v.rowVersion, { ...next, registration: 'DEMO 8' }, 'x'))).toBe('INVALID');
    expect(code(() => app.editVehicle(v.id, v.rowVersion, { ...next, trailer: '' }, 'x'))).toBe('INVALID');
  });
  it('will not take the plate of another vehicle that is here', () => {
    app.createVisit(van());
    const v = artic();
    expect(code(() => app.editVehicle(v.id, v.rowVersion, { registration: 'DEMO1', company: 'X', vehicle: 'ARTIC', trailer: 'T1' }, 'x'))).toBe('DUPLICATE_OPEN');
  });
  it('is locked once the vehicle has left', () => {
    let v = app.createVisit(van());
    v = app.confirmEntry(v.id, v.rowVersion);
    v = app.checkout(v.id, v.rowVersion, true, [{ activityId: v.activities[0].id, outcome: 'COMPLETED', stamp: 'SEEN', pass: 'RETURNED', reason: '' }]);
    const before = structuredClone(saved);
    expect(code(() => app.editVehicle(v.id, v.rowVersion, { registration: 'NEW 1', company: 'X', vehicle: 'VAN', trailer: 'VAN' }, 'x'))).toBe('INVALID');
    expect(code(() => app.updateActivity(v.activities[0].id, v.rowVersion, parcels, 'x'))).toBe('INVALID');
    expect(code(() => app.addActivity(v.id, v.rowVersion, parcels, 'r9'))).toBe('INVALID');
    expect(saved).toEqual(before);
  });
});
