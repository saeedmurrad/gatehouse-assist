import { beforeEach, describe, expect, it } from 'vitest';
import { SAMPLE_SITE } from '../src/content/sample-site';
import { evaluate } from '../src/core/engine';
import { emptyDraft, Gatehouse, GatehouseError, NewVisit, Storage } from '../src/core/gatehouse';
import { seed } from '../src/core/seed';
import { csvCell, elapsed, ukDay, ukTime } from '../src/core/text';
import { Draft, Purpose, Role, State, VehicleType } from '../src/core/types';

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
const parcels: Draft = { ...emptyDraft('COLLECTING', 'PARCELS'), trailer: 'VAN', reference: 'PARCELS', depot: 'PARCEL DESK', reportingPoint: 'Parcel Desk, beside Door 9' };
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
  it('standard collection asks for the job number and waits for the office to name a door', () => {
    const e = ev('Northwell Haulage', 'ARTIC', 'COLLECTING', 'STANDARD', 'T1');
    expect(e.ruleId).toBe('S01');
    expect(e.fields.reference).toMatchObject({ kind: 'DRIVER', value: '' });
    expect(e.fields.reportingPoint).toMatchObject({ kind: 'ADVICE', value: '' });
  });
  it('unsettled values stay empty', () => {
    const e = ev('Tidewell Nurseries', 'ARTIC', 'DELIVERING', 'PLANTS', 'T1');
    expect(e.fields.depot).toMatchObject({ kind: 'PENDING', value: '' });
    expect(e.fields.reportingPoint).toMatchObject({ kind: 'PENDING', value: '' });
    expect(ev('Quickfern', 'VAN', 'DELIVERING', 'PARCELS').fields.reference.value).toBe('');
  });
  it('similar goods keep separate routes', () => {
    expect(ev('X', 'ARTIC', 'DELIVERING', 'PACKING', 'T1').ruleId).toBe('S05');
    expect(ev('X', 'ARTIC', 'DELIVERING', 'CRATES', 'T1').ruleId).toBe('S07');
  });
  it('a company alone never chooses the route', () => {
    expect(ev('Kestrel Lane', 'ARTIC', 'COLLECTING', 'STANDARD').ruleId).toBe('S01');
    expect(ev('Kestrel Lane', 'VAN', 'COLLECTING', 'STANDARD').ruleId).toBe('S12');
  });
  it('a fixed company route with the wrong load, purpose or vehicle goes to a person', () => {
    expect(ev('Bramble Couriers', 'VAN', 'COLLECTING', 'PARCELS').ruleId).toBe('S08');
    for (const e of [ev('Bramble Couriers', 'VAN', 'COLLECTING', 'STANDARD'), ev('Bramble Couriers', 'VAN', 'DELIVERING', 'PARCELS'), ev('Larkspur', 'ARTIC', 'COLLECTING', 'PLANTS')]) {
      expect(e.outcome).toBe('REVIEW');
      expect(e.candidates.length).toBeGreaterThan(0);
    }
  });
  it('unknown loads and pallet colours must be clarified', () => {
    expect(ev('Nobody', 'VAN', 'DELIVERING', 'UNKNOWN')).toMatchObject({ outcome: 'REVIEW', clarify: expect.any(String) });
    expect(ev('Pinder', 'ARTIC', 'COLLECTING', 'PALLETS_UNSURE').clarify).toContain('green or grey');
  });
  it('a delivery-only load cannot be collected', () => {
    expect(ev('X', 'ARTIC', 'COLLECTING', 'CRATES')).toMatchObject({ outcome: 'REVIEW', clarify: expect.any(String) });
  });
  it('a misspelt company is not matched to a fixed route', () => {
    expect(ev('Brambel Couriers', 'VAN', 'COLLECTING', 'PARCELS').ruleId).toBeNull();
  });
  it('a rigid has no trailer entry until someone says what it is', () => {
    expect(ev('Larkspur Plants', 'RIGID', 'COLLECTING', 'PLANTS').fields.trailer.kind).toBe('PENDING');
    expect(ev('X', 'RIGID', 'DELIVERING', 'PACKING', 'RIGID').fields.reference.kind).toBe('PENDING');
  });
  it('every rule field, note, point and question reference resolves', () => {
    for (const r of SAMPLE_SITE.rules) {
      expect(SAMPLE_SITE.notes[r.id], r.id).toBeDefined();
      for (const q of r.questionIds ?? []) expect(SAMPLE_SITE.questions.some((x) => x.id === q), q).toBe(true);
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
    const done = app.updateActivity(v.activities[0].id, v.rowVersion, { ...v.activities[0], reference: '0012A', depot: 'MAIN', reportingPoint: 'Door 7', adviceFrom: 'Transport Office' });
    expect(done.activities[0]).toMatchObject({ status: 'BOOKED', reference: '0012A' });
  });
  it('collecting and delivering makes two entries with unloading first', () => {
    const v = app.createVisit(van({ vehicle: 'ARTIC', company: 'Northwell', drafts: [
      { ...emptyDraft('COLLECTING', 'STANDARD'), trailer: 'T9' },
      { ...emptyDraft('DELIVERING', 'CRATES'), trailer: 'T9', reference: 'T9', depot: 'YARD', reportingPoint: 'Rear yard' },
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
  const line = (id: string, stamp: 'SEEN' | 'MISSING' | null) => [{ activityId: id, outcome: 'COMPLETED' as const, stamp, reason: '' }];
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
    app.recordDecision(a, 'WAIT', 'Transport Office', 'Checking');
    expect(code(go)).toBe('INVALID');
    app.recordDecision(a, 'AUTHORISED', 'Transport Office', 'Confirmed by phone');
    expect(code(go)).toBe('OK');
  });
  it('every open entry must be chosen', () => {
    let v = onSite();
    v = app.addActivity(v.id, v.rowVersion, { ...parcels }, 'r2');
    expect(code(() => app.checkout(v.id, v.rowVersion, true, line(v.activities[0].id, 'SEEN')))).toBe('INVALID');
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
    const newer = { ...SAMPLE_SITE, rulesVersion: 'sample 2.0', rules: SAMPLE_SITE.rules.filter((r) => r.id !== 'S08') };
    const later = new Gatehouse(newer, storage, () => ({ id: 'u', name: 'Test', role }), () => clock);
    expect(later.visit(v.id)!.activities[0].snapshot.evaluation).toMatchObject({ ruleId: 'S08', rulesVersion: 'sample 1.0' });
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
    expect(app.traffic()).toHaveLength(35);
    expect(app.summary()).toMatchObject({ onSite: 5, atGate: 2 });
    expect(app.traffic({ status: 'CLOSED' }).every((r) => r.activity.status === 'COMPLETED')).toBe(true);
  });
});
