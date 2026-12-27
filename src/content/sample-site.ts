import { DemoVisit, NoticeDraft, Place, Rule, RuleNote, SamplePlan, SiteContent, Tip, YardPlan, VehicleType } from '../core/types';

/**
 * An example site, called Flower Company. The hauliers, customers, vehicles, people, references and records are made up.
 * A real site would supply its own approved version of this file, kept out of public repositories.
 */
const FLOWER_VANS = ['LARKSPUR FLOWERS', 'WILLOWMERE FLORISTS'];

type Value = { value: string; status: 'CONFIRMED' };
const set = (value: string): Value => ({ value, status: 'CONFIRMED' });

/** A load that always goes to the same place: booked under the trailer number, sent straight there. */
const straightTo = (id: string, goods: string, depot: string, point: string, say: string): Rule => ({
  id,
  match: { goods, purpose: 'DELIVERING' },
  fields: { reference: set('TRAILER_NUMBER'), depot: set(depot), reportingPoint: set(point) },
  actions: [{ kind: 'driver', text: say }],
  source: 'Sample rule',
});
const pallets = (id: string, colour: 'blue' | 'white', purpose: 'COLLECTING' | 'DELIVERING', ask: string): Rule => ({
  id,
  match: { goods: `${colour.toUpperCase()}_PALLETS`, purpose },
  fields: { reference: set(`${colour.toUpperCase()} PALLET`), depot: set('YARD'), reportingPoint: set('YARD_DIRECTION') },
  actions: [
    { kind: 'require', text: `Check the pallets are ${colour}, and whether the driver is collecting or delivering.` },
    { kind: 'radio', to: 'the Yardman', text: `Gatehouse to Yardman, I have a lorry here with ${colour} pallets. ${ask}` },
    { kind: 'driver', text: 'Please wait here while I radio the Yardman to ask where to send you.' },
  ],
  source: 'Sample rule',
});

const rules: Rule[] = [
  {
    id: 'S01',
    match: { goods: 'STANDARD', purpose: 'COLLECTING' },
    fields: { reference: set('JOB_NUMBER'), depot: set('PLANNED_DEPOT'), reportingPoint: set('OFFICE_DIRECTION') },
    actions: [
      { kind: 'phone', to: 'Dispatch', text: 'Hello, it\'s the gatehouse. I have a collection for {company}, job number {reference}. Which bay, please?' },
      { kind: 'driver', text: 'Please wait while I phone Dispatch for your bay number.' },
    ],
    source: 'Sample rule',
  },
  {
    id: 'S02',
    match: { goods: 'STANDARD', purpose: 'DELIVERING' },
    fields: { reference: set('TRAILER_NUMBER'), depot: set('GOODS IN'), reportingPoint: set('BAY_42') },
    actions: [
      { kind: 'require', text: 'Confirm with the driver what is being delivered.' },
      { kind: 'driver', text: 'Please go right round the back to Bay 42 with your delivery.' },
      { kind: 'phone', to: 'Goods In', text: 'Hello, it\'s the gatehouse. I have a delivery from {company} coming round the back to Bay 42.' },
    ],
    source: 'Sample rule',
  },
  {
    id: 'S03',
    match: { goods: 'FLOWERS', purpose: 'DELIVERING' },
    fields: { reference: set('TRAILER_NUMBER'), depot: set('GOODS IN'), reportingPoint: set('BAY_42') },
    actions: [
      { kind: 'driver', text: 'Please keep your fridge on and go right round the back to Bay 42.' },
      { kind: 'phone', to: 'Goods In', text: 'Hello, it\'s the gatehouse. I have fresh flowers from {company} coming round the back to Bay 42.' },
    ],
    source: 'Sample rule',
  },
  straightTo('S04', 'PACKAGING', 'PACKAGING', 'BAY_1', 'Please report to Bay 1 with the flower packaging.'),
  straightTo('S05', 'PROCONAS_FERNLEIGH', 'YARD', 'BAY_1', 'Please report to Bay 1 with the Fernleigh Proconas.'),
  straightTo('S06', 'DOLLIES', 'YARD', 'BAY_1', 'Please report to Bay 1 with the dollies.'),
  straightTo('S07', 'PACKAGING_OTHER', 'PACKAGING', 'BAY_14', 'Please report to Bay 14 with the packaging.'),
  straightTo('S08', 'TRAYS_COLDWATER', 'YARD', 'OPPOSITE_14', 'Please park opposite Bay 14 with the Coldwater trays.'),
  straightTo('S09', 'BUCKETS', 'YARD', 'BAY_18', 'Please report to Bay 18 with the buckets.'),
  straightTo('S10', 'PROCONAS_COLDWATER', 'YARD', 'BAY_18', 'Please report to Bay 18 with the Coldwater Proconas.'),
  straightTo('S11', 'TRAYS_MERROW', 'YARD', 'BAY_18', 'Please report to Bay 18 with the Merrow trays.'),
  straightTo('S12', 'Q_BOXES', 'YARD', 'BAY_18', 'Please report to Bay 18 with the Q boxes.'),
  pallets('S13', 'blue', 'COLLECTING', 'Is it Bay 24 or Bay 10, please?'),
  pallets('S14', 'blue', 'DELIVERING', 'Is it Bay 24 or Bay 10, please?'),
  pallets('S15', 'white', 'COLLECTING', 'Where should I send the driver, please?'),
  pallets('S16', 'white', 'DELIVERING', 'Where should I send the driver, please?'),
  ...(['VAN', 'RIGID'] as VehicleType[]).map((vehicleType, i): Rule => ({
    id: `S${17 + i}`,
    match: { purpose: 'COLLECTING', vehicleType, companyAliases: FLOWER_VANS },
    fields: { trailer: set(vehicleType), reference: set('DEPOT_OR_COMPANY'), depot: set('FLOWERS'), reportingPoint: set('BAY_12') },
    actions: [
      { kind: 'require', text: 'Check the company is on the approved flower collection list.' },
      { kind: 'driver', text: 'Please report to Bay 12 for your flower collection.' },
    ],
    source: 'Sample rule',
  })),
  ...([['S19', 'COLLECTING', 'BRAMBLE COURIERS'], ['S20', 'DELIVERING', 'QUICKFERN COURIERS']] as const).map(([id, purpose, company]): Rule => ({
    id,
    match: { purpose, vehicleType: 'VAN', companyAliases: [company] },
    fields: { trailer: set('VAN'), reference: set('PARCELS'), depot: set('PARCEL DESK'), reportingPoint: set('PARCEL_DESK') },
    actions: [{ kind: 'driver', text: 'Please go straight to the Parcel Desk beside Bay 12.' }],
    source: 'Sample rule',
  })),
  {
    id: 'S21',
    match: { vehicleType: 'VAN' },
    fields: { trailer: set('VAN'), reference: set('DEPOT_OR_COMPANY'), depot: set('PACKAGING'), reportingPoint: set('BAY_1') },
    actions: [
      { kind: 'require', text: 'Confirm this is an ordinary van with no special route.' },
      { kind: 'driver', text: 'Please report to Bay 1.' },
    ],
    source: 'Sample rule',
  },
  {
    id: 'S22',
    match: { goods: 'WASTE', purpose: 'COLLECTING', companyAliases: ['GREENBARROW RECYCLING'] },
    fields: { reference: set('WASTE'), depot: set('YARD'), reportingPoint: set('RECYCLING_AREA') },
    actions: [
      { kind: 'driver', text: 'Please go to the recycling area in the yard.' },
      { kind: 'note', text: 'Sign out only when the vehicle has actually left. Nothing closes on a timer.' },
    ],
    source: 'Sample rule',
  },
];

const notes: Record<string, RuleNote> = {
  S01: { title: 'Standard collection', why: 'Standard collections use the job number, and Dispatch names the bay each time, over the phone.', ask: 'Dispatch' },
  S02: { title: 'Standard delivery', why: 'Ordinary deliveries go to Bay 42, right round the back. If it is in use, hold the lorry and phone Goods In.', ask: 'Goods In', acknowledge: [0] },
  S03: { title: 'Fresh flower delivery', why: 'Fresh flowers go to Bay 42, right round the back. If it is in use, hold the lorry and phone Goods In.', ask: 'Goods In' },
  S04: { title: 'Flower packaging', why: 'Sleeves, boxes, card and other flower packaging go to Bay 1.', ask: 'Goods In' },
  S05: { title: 'Fernleigh Proconas', why: 'Proconas for Fernleigh go to Bay 1. Coldwater Proconas go to Bay 18, so ask which customer they are for.', ask: 'the Yardman' },
  S06: { title: 'Dollies', why: 'Dollies go to Bay 1.', ask: 'the Yardman' },
  S07: { title: 'Other packaging', why: 'Packaging that is not for flowers goes to Bay 14.', ask: 'Goods In' },
  S08: { title: 'Coldwater trays', why: 'Coldwater trays are unloaded opposite Bay 14, not on the bay itself. Merrow trays go to Bay 18.', ask: 'the Yardman' },
  S09: { title: 'Buckets', why: 'Buckets go to Bay 18.', ask: 'the Yardman' },
  S10: { title: 'Coldwater Proconas', why: 'Proconas for Coldwater go to Bay 18. Fernleigh Proconas go to Bay 1, so ask which customer they are for.', ask: 'the Yardman' },
  S11: { title: 'Merrow trays', why: 'Merrow trays go to Bay 18. Coldwater trays go opposite Bay 14.', ask: 'the Yardman' },
  S12: { title: 'Q boxes', why: 'Q boxes go to Bay 18.', ask: 'the Yardman' },
  S13: { title: 'Blue pallet collection', why: 'Blue pallets go to Bay 24 or Bay 10. Radio the Yardman first to check which.', acknowledge: [0], ask: 'the Yardman', either: ['Bay 24', 'Bay 10'] },
  S14: { title: 'Blue pallet delivery', why: 'Blue pallets go to Bay 24 or Bay 10. Radio the Yardman first to check which.', acknowledge: [0], ask: 'the Yardman', either: ['Bay 24', 'Bay 10'] },
  S15: { title: 'White pallet collection', why: 'The Yardman decides where each white pallet lorry goes. Radio them first.', acknowledge: [0], ask: 'the Yardman' },
  S16: { title: 'White pallet delivery', why: 'The Yardman decides where each white pallet lorry goes. Radio them first.', acknowledge: [0], ask: 'the Yardman' },
  S17: { title: 'Flower collection by van', why: 'Approved flower companies collect from Bay 12.', acknowledge: [0], compatibleGoods: ['FLOWERS'] },
  S18: { title: 'Flower collection by rigid', why: 'Approved flower companies collect from Bay 12.', acknowledge: [0], compatibleGoods: ['FLOWERS'], ask: 'Dispatch' },
  S19: { title: 'Bramble Couriers collection', why: 'Bramble Couriers vans collect from the Parcel Desk.', compatibleGoods: ['PARCELS'] },
  S20: { title: 'Quickfern Couriers delivery', why: 'Quickfern Couriers vans deliver to the Parcel Desk.', compatibleGoods: ['PARCELS'] },
  S21: { title: 'Ordinary van', why: 'Vans with no special route report to Bay 1.', acknowledge: [0], ask: 'Dispatch' },
  S22: { title: 'Recycling collection', why: 'Greenbarrow Recycling collects waste from the yard.', ask: 'the Yardman' },
};

/* ---------- Dummy records ----------
 * UK plates in the current style never use the letters I or Q, so none of these can belong to a real vehicle. */
const live: DemoVisit[] = [
  { registration: 'QI24 TDW', vehicle: 'RIGID', company: 'Stonebeck Transport', minutesAgo: 4, activities: [{ purpose: 'COLLECTING', goods: 'STANDARD', reference: 'SB-614', depot: 'MAIN' }] },
  { registration: 'QI73 PND', vehicle: 'ARTIC', company: 'Pinder Pallets', minutesAgo: 9, activities: [{ purpose: 'COLLECTING', goods: 'BLUE_PALLETS', trailer: 'PP-018', acks: [0] }] },
  { registration: 'QI25 KSL', vehicle: 'ARTIC', company: 'Kestrel Lane Logistics', minutesAgo: 13, activities: [{ purpose: 'DELIVERING', goods: 'PACKAGING', trailer: 'KL-352' }] },
  { registration: 'QI22 BRM', vehicle: 'VAN', company: 'Bramble Couriers', minutesAgo: 21, entered: true, activities: [{ purpose: 'COLLECTING', goods: 'PARCELS' }] },
  { registration: 'QI26 TWG', vehicle: 'ARTIC', company: 'Tidewell Growers', minutesAgo: 27, entered: true, activities: [{ purpose: 'DELIVERING', goods: 'FLOWERS', trailer: 'TG-58' }] },
  { registration: 'QI71 LRK', vehicle: 'VAN', company: 'Larkspur Flowers', minutesAgo: 34, entered: true, activities: [{ purpose: 'COLLECTING', goods: 'FLOWERS', acks: [0] }] },
  { registration: 'QI25 WRN', vehicle: 'RIGID', company: 'Wrenfield Nurseries', minutesAgo: 41, entered: true, activities: [{ purpose: 'DELIVERING', goods: 'STANDARD', reference: 'WN-306', reportingPoint: 'Bay 41', adviceFrom: 'Goods In', overrideReason: 'Bay 42 in use', acks: [0] }] },
  { registration: 'QI23 NWH', vehicle: 'ARTIC', company: 'Northwell Haulage', minutesAgo: 47, entered: true, activities: [
    { purpose: 'DELIVERING', goods: 'Q_BOXES', trailer: 'NW-2207' },
    { purpose: 'COLLECTING', goods: 'STANDARD', reference: '0045126', depot: 'MAIN', reportingPoint: 'Bay 23', adviceFrom: 'Dispatch' },
  ] },
  { registration: 'QI70 STB', vehicle: 'RIGID', company: 'Stonebeck Transport', minutesAgo: 53, entered: true, activities: [{ purpose: 'COLLECTING', goods: 'STANDARD', reference: 'SB-611', depot: 'MAIN', reportingPoint: 'Bay 21', adviceFrom: 'Dispatch' }] },
  { registration: 'QI74 HVP', vehicle: 'RIGID', company: 'Harrow Vale Packaging', minutesAgo: 62, entered: true, activities: [{ purpose: 'DELIVERING', goods: 'PACKAGING_OTHER', reference: 'HV-0093' }] },
  { registration: 'QI21 KLG', vehicle: 'ARTIC', company: 'Kestrel Lane Logistics', minutesAgo: 71, entered: true, activities: [{ purpose: 'COLLECTING', goods: 'STANDARD', trailer: 'KL-340', reference: '4466', depot: 'MAIN', reportingPoint: 'Bay 7', adviceFrom: 'Dispatch' }] },
  { registration: 'QI26 STC', vehicle: 'ARTIC', company: 'Stonebeck Transport', minutesAgo: 86, entered: true, emptiedMinutesAgo: 38, activities: [
    { purpose: 'DELIVERING', goods: 'STANDARD', trailer: 'SB-27', reportingPoint: 'Bay 40', adviceFrom: 'Goods In', overrideReason: 'Bay 42 in use', acks: [0] },
    { purpose: 'COLLECTING', goods: 'STANDARD', reference: 'SB-609', depot: 'MAIN', reportingPoint: 'Bay 22', adviceFrom: 'Dispatch' },
  ] },
  { registration: 'QI72 GBR', vehicle: 'RIGID', company: 'Greenbarrow Recycling', minutesAgo: 104, entered: true, activities: [{ purpose: 'COLLECTING', goods: 'WASTE' }] },
];

const closed: [string, VehicleType, string, number, DemoVisit['activities'][number]][] = [
  ['QI24 KSA', 'ARTIC', 'Kestrel Lane Logistics', 41, { purpose: 'DELIVERING', goods: 'STANDARD', trailer: 'KL-330', acks: [0] }],
  ['QI22 BRA', 'VAN', 'Bramble Couriers', 12, { purpose: 'COLLECTING', goods: 'PARCELS' }],
  ['QI23 NWB', 'ARTIC', 'Northwell Haulage', 68, { purpose: 'COLLECTING', goods: 'STANDARD', trailer: 'NW-2188', reference: '0045120', depot: 'MAIN', reportingPoint: 'Bay 7', adviceFrom: 'Dispatch' }],
  ['QI70 HVC', 'RIGID', 'Harrow Vale Packaging', 47, { purpose: 'DELIVERING', goods: 'PACKAGING', reference: 'HV-0088' }],
  ['QI25 QFN', 'VAN', 'Quickfern Couriers', 9, { purpose: 'DELIVERING', goods: 'PARCELS' }],
  ['QI21 KSD', 'ARTIC', 'Kestrel Lane Logistics', 55, { purpose: 'DELIVERING', goods: 'Q_BOXES', trailer: 'KL-314' }],
  ['QI72 WLW', 'VAN', 'Willowmere Florists', 23, { purpose: 'COLLECTING', goods: 'FLOWERS', acks: [0] }],
  ['QI73 PNE', 'ARTIC', 'Pinder Pallets', 36, { purpose: 'COLLECTING', goods: 'BLUE_PALLETS', trailer: 'PP-022', reportingPoint: 'Bay 24', adviceFrom: 'Yardman', acks: [0] }],
  ['QI71 TDC', 'RIGID', 'Tidewell Growers', 31, { purpose: 'DELIVERING', goods: 'FLOWERS', reference: 'TG-2033' }],
];
/** Closed visits through today and the three days before, with gaps and stays that vary. */
const history: DemoVisit[] = [0, 1, 2, 3].flatMap((day) =>
  closed.map(([registration, vehicle, company, stay, activity], i) => {
    const minutesAgo = day * 1440 + 118 + i * 54 + ((i * 29 + day * 17) % 31);
    // A job number is used once, so each day's collection carries its own.
    const own = /^\d{7}$/.test(activity.reference ?? '') ? { ...activity, reference: String(Number(activity.reference) - day * 7).padStart(7, '0') } : activity;
    return { registration, vehicle, company, minutesAgo, entered: true, departedMinutesAgo: minutesAgo - stay - ((i * 7 + day * 5) % 13), activities: [own] };
  }),
);

/* ---------- Daily collection plans ----------
 * Two hauliers send a plan each day, each in its own layout. Times are minutes from now, so the demo always has
 * loads that are collected, here and still to come. Every reference, depot and shipment number is invented. */
const sheet = { customer: 'Flower Company', from: 'Main site', temperature: '3' };
const plans: SamplePlan[] = [
  {
    haulier: 'Northwell Haulage',
    layout: 'LOAD_SHEET',
    loads: [
      { ...sheet, reference: '0045120', collectIn: -260, drops: [{ to: 'Thornwick RDC', pallets: 26, shipment: '771201' }] },
      { ...sheet, reference: '0045119', collectIn: -95, drops: [{ to: 'Calder Rise RDC', pallets: 14, shipment: '771200' }] },
      { ...sheet, reference: '0045126', collectIn: -40, drops: [{ to: 'Marlow Cross RDC', pallets: 23, shipment: '771206' }] },
      { ...sheet, reference: '0045121', collectIn: 50, drops: [{ to: 'Wexley RDC', pallets: 5, shipment: '771202' }, { to: 'Stanmoor RDC', pallets: 8, shipment: '771203' }, { to: 'Hollin Green RDC', pallets: 11, shipment: '771204' }] },
      { ...sheet, reference: '0045127', collectIn: 110, drops: [{ to: 'Kirkby Vale RDC', pallets: 26, shipment: '771207' }] },
      { ...sheet, reference: '0045128', collectIn: 170, drops: [{ to: 'Penmarsh RDC', pallets: 20, shipment: '771208' }] },
      { ...sheet, reference: '0045131', collectIn: 290, drops: [{ to: 'Eastbrook RDC', pallets: 16, shipment: '771211' }, { to: 'Ashcombe Vale RDC', pallets: 9, shipment: '771212' }] },
      { ...sheet, reference: '0045113', dayOffset: -1, collectIn: -240, drops: [{ to: 'Thornwick RDC', pallets: 24, shipment: '771188' }] },
      { ...sheet, reference: '0045114', dayOffset: -1, collectIn: 60, drops: [{ to: 'Penmarsh RDC', pallets: 26, shipment: '771189' }] },
    ],
  },
  {
    haulier: 'Kestrel Lane Logistics',
    layout: 'DEPOT_DAY',
    loads: [
      { reference: 'KL/26/4', dayOffset: -1, mode: 'Hub', collectIn: 420, depart: '21:00',
        drops: [{ to: 'Thornwick', pallets: 9, shipment: '880412', booking: 'Consol' }, { to: 'Wexley', pallets: 12 }, { to: 'Stanmoor', pallets: 2 }, { to: 'Eastbrook', pallets: 1 }] },
      { reference: '4466', mode: 'Direct', collectIn: -70, drops: [{ to: 'Thornwick', pallets: 26, shipment: '880413', booking: '11:00' }] },
      { reference: '4467', mode: 'Direct', collectIn: 80, drops: [{ to: 'Kirkby Vale', pallets: 4, shipment: '880414', booking: '10:00', loading: 'Back Doors' }, { to: 'Kirkby Vale North', pallets: 22, shipment: '880415', booking: '13:00', loading: 'Head Board' }] },
      { reference: '4468', mode: 'Direct', collectIn: 140, drops: [{ to: 'Marlow Cross', pallets: 26, shipment: '880416', booking: '16:00' }] },
      { reference: '4470', mode: 'Direct', collectIn: 230, drops: [{ to: 'Penmarsh', pallets: 14, shipment: '880417', booking: '14:00', loading: 'Back Doors' }, { to: 'Hollin Green', pallets: 12, shipment: '880418', booking: '17:00', loading: 'Head Board' }] },
      { reference: '4472', mode: 'Direct', collectIn: 320, drops: [{ to: 'Calder Rise', pallets: 26, shipment: '880419', booking: '18:00' }] },
    ],
  },
];

/* ---------- The yard, drawn on a 970 by 762 plan ----------
 * Everything the plan shows is data: the outlines, the labels, the way in, and each place with its marked ground.
 * A real site swaps this block for its own drawing and the rest of the app is unchanged. The buildings are invented. */
const box = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h${-w}z`;
const GATE: [number, number] = [96, 534];
const IN: [number, number][] = [GATE, [96, 450]];
/**
 * Bays 1 to 12 run left to right along the front, with the Parcel Desk beside Bay 12.
 * Bays 13 to 27 carry on round the back, right to left.
 * Bays 28 to 42 are across the rear yard, left to right, so Bay 42 is the furthest round.
 */
const bays: Place[] = Array.from({ length: 42 }, (_, i): Place => {
  const n = i + 1;
  const bay = (slot: number, wall: number, heading: 'N' | 'S', way: [number, number][], lane: number): Place => {
    const x = 153 + slot * 50;
    const out = heading === 'S' ? 1 : -1;
    return { name: `Bay ${n}`, x, y: wall, heading, route: [...way, [x, lane], [x, wall + out * 70]], single: true, pad: [x - 25, out > 0 ? wall : wall - 66, 50, 66] };
  };
  if (n <= 12) return bay(n - 1, 346, 'S', IN, 450);
  if (n <= 27) return bay(27 - n, 184, 'N', [GATE, [96, 78]], 78);
  return bay(n - 28, -96, 'S', [GATE, [96, 10]], 10);
});
const places: Place[] = [
  ...bays,
  { name: 'Opposite Bay 14', x: 742, y: 46, heading: 'E', route: [GATE, [96, 78], [714, 78], [714, 46], [734, 46]], pad: [728, 30, 150, 32] },
  { name: 'Parcel Desk', x: 746, y: 378, heading: 'E', route: [...IN, [728, 450], [728, 378], [738, 378]], pad: [738, 358, 130, 40] },
  { name: 'Rear yard', x: 338, y: 46, heading: 'E', route: [GATE, [96, 78], [306, 78], [306, 46], [330, 46]], pad: [320, 30, 220, 32] },
  { name: 'Recycling area', x: 140, y: 46, heading: 'E', route: [GATE, [96, 78], [112, 78], [112, 46], [132, 46]], pad: [128, 30, 100, 32] },
  { name: 'Holding area', x: 140, y: 492, heading: 'E', route: [...IN, [114, 450], [114, 492], [132, 492]], pad: [130, 478, 230, 28] },
];
const FENCE = 'V-142a10 10 0 0 1 10-10h910a10 10 0 0 1 10 10v658a10 10 0 0 1-10 10';
const yard: YardPlan = {
  width: 970,
  height: 762,
  top: -162,
  shapes: [
    { kind: 'verge', d: box(0, -162, 970, 762) },
    { kind: 'tarmac', d: `M20 516${FENCE}H30a10 10 0 0 1-10-10z` },
    { kind: 'road', d: box(0, 544, 970, 48) },
    { kind: 'tarmac', d: box(74, 524, 44, 22) },
    { kind: 'fence', d: `M74 526H30a10 10 0 0 1-10-10${FENCE}H118` },
    { kind: 'grass', d: `${box(596, 474, 296, 34)}M30 60h36v380h-36zM932 30h16v440h-16z` },
    ...[[48, 90], [48, 150], [48, 214], [48, 280], [48, 344], [48, 408], [640, 491], [700, 491], [760, 491], [820, 491], [868, 491]].map(([x, y]) => ({ kind: 'tree' as const, d: `M${x - 11} ${y}a11 11 0 1 0 22 0a11 11 0 1 0-22 0z` })),
    { kind: 'kerb', d: 'M0 544H74M118 544H970M0 592H970' },
    { kind: 'lane', d: 'M96 524V10H918V450H96M96 78H918' },
    { kind: 'marking', d: box(392, 478, 136, 28) },
    { kind: 'shadow', d: box(136, 194, 750, 158) },
    { kind: 'roof', d: box(128, 186, 750, 158) },
    { kind: 'shadow', d: box(136, -138, 750, 48) },
    { kind: 'roof', d: box(128, -146, 750, 48) },
    { kind: 'ridge', d: 'M128 265H878M228 265V344M628 265V344M728 265V344M478 186V265M678 186V265' },
    ...bays.map((b) => ({ kind: 'shutter' as const, d: box(b.x - 15, b.heading === 'S' ? b.y - 9 : b.y + 2, 30, 7) })),
    { kind: 'shutter', d: box(788, 337, 30, 7) },
    { kind: 'shadow', d: box(39, 503, 34, 20) },
    { kind: 'roof', d: box(34, 498, 34, 20) },
  ],
  labels: [
    ...bays.map((b) => ({ kind: 'bay' as const, text: b.name, short: b.name.slice(4), x: b.x, y: b.heading === 'S' ? b.y - 17 : b.y + 26 })),
    { kind: 'zone', text: 'Goods In', x: 503, y: -130 },
    { kind: 'zone', text: 'Packaging', x: 178, y: 300 },
    { kind: 'zone', text: 'Main', x: 428, y: 300 },
    { kind: 'zone', text: 'Flowers', x: 678, y: 300 },
    { kind: 'zone', text: 'Parcels', x: 803, y: 300 },
    { kind: 'zone', text: 'Dispatch', x: 303, y: 240 },
    { kind: 'zone', text: 'Empties', x: 578, y: 240 },
    { kind: 'zone', text: 'Packaging', x: 778, y: 240 },
    { kind: 'ground', text: 'Gatehouse', x: 51, y: 490 },
    { kind: 'ground', text: 'Rear yard', x: 574, y: 50 },
    { kind: 'ground', text: 'Recycling', x: 262, y: 50 },
    { kind: 'ground', text: 'Opposite Bay 14', x: 670, y: 50 },
    { kind: 'ground', text: 'Holding area', x: 245, y: 519 },
    { kind: 'ground', text: 'No bay yet', x: 460, y: 519 },
  ],
  entrance: [[970, 568], [96, 568]],
  barrier: 'M76 534h40',
  exit: [[96, 568], [-80, 568]],
  lanes: [
    [[96, 450], [96, 78], [918, 78], [918, 450], [96, 450]],
    [[96, 78], [96, 10], [918, 10], [918, 78]],
    [[132, 46], [240, 46], [240, 78]],
    [[330, 46], [556, 46], [556, 78]],
    [[734, 46], [892, 46], [892, 78]],
    [[738, 378], [884, 378], [884, 450]],
    [[132, 492], [376, 492], [376, 450]],
    [[376, 492], [540, 492], [540, 450]],
  ],
  gateQueue: { x: 140, y: 568, step: 100, heading: 'W' },
  unplaced: { x: 398, y: 492, step: 66, heading: 'E' },
};

/* ---------- Notices for whoever is on duty ----------
 * The vehicle and the people who can authorise it are invented. Authorisers are named by role, never by name. */
const dutyNotices: NoticeDraft[] = [
  { icon: 'log-in', title: 'Sign in every vehicle', text: 'Every vehicle that comes on site is signed in, courier vans included. No exceptions.' },
  { icon: 'signpost', title: 'Drivers use the gatehouse toilet', text: 'Send drivers to the toilet at the gatehouse. They do not use the ones inside the warehouse.' },
  { title: 'QI19 RVX needs authorisation', text: 'This vehicle must not enter the site without prior authorisation. Keep it at the gate and phone for a decision.', registration: 'QI19 RVX', authorisers: 'the Site Manager or the Dispatch Manager' },
  { icon: 'thermometer-snowflake', title: 'Fridges on before entry', text: 'Collection drivers switch their fridge on before they enter the site. Ask at the gate.', collections: true },
  { icon: 'clock', title: 'Do not send early lorries away', text: 'If a lorry is early, keep it here and phone Dispatch first. They decide whether it can load.', collections: true },
];

/* ---------- Quick tips ----------
 * Good practice for any gatehouse, in the words an officer would use. Nothing here is a site rule. */
const tips: Tip[] = [
  { id: 'plate', at: ['VEHICLE', 'SIGN_OUT'], icon: 'search', title: 'Read the plate yourself', text: 'Look at the vehicle. Do not take the registration from the driver or the paperwork.' },
  { id: 'every', at: ['VEHICLE'], icon: 'log-in', title: 'Everything gets a record', text: 'Vans and quick drop-offs count too. If it came through the gate, sign it in.' },
  { id: 'trailer', at: ['VEHICLE', 'DETAILS'], icon: 'truck', title: 'Get the trailer number', text: 'Ask "Can I have your trailer number, please?" On a delivery it is usually the reference too.' },
  { id: 'four', at: ['LOAD', 'VEHICLE'], icon: 'list-checks', title: 'Ask four things', text: 'Which company, what vehicle, collecting or delivering, and what the load is.' },
  { id: 'assume', at: ['LOAD'], icon: 'circle-help', title: 'The company does not tell you the load', text: 'The same haulier can bring pallets one day and collect the next. Always ask.' },
  { id: 'both', at: ['LOAD'], icon: 'layers', title: 'Delivering and collecting?', text: 'Choose Both. Give the driver the delivery bay only, and send them on once they are empty.' },
  { id: 'job', at: ['DETAILS', 'LOAD'], icon: 'clipboard-list', title: 'No job number? Phone first', text: 'Phone Dispatch and enter what they say. Never make a number up to get past the box.' },
  { id: 'depot', at: ['DETAILS'], icon: 'signpost', title: 'The depot is not the bay', text: 'The depot is the booking code. The reporting point is where the driver goes.' },
  { id: 'repeat', at: ['DETAILS', 'BAYS'], icon: 'megaphone', title: 'Say it, then check it', text: 'Tell the driver the bay and what to do there. Ask them to say it back before they pull away.' },
  { id: 'hold', at: ['BAYS', 'DETAILS'], icon: 'traffic-cone', title: 'No bay yet? Hold them here', text: 'Keep the driver at the gatehouse until someone gives you a bay. "Please wait while I confirm your bay number."' },
  { id: 'busy', at: ['BAYS'], icon: 'triangle-alert', title: 'Check the bay is free', text: 'Look at the live bays before you send anyone. Two lorries for one bay blocks the lane.' },
  { id: 'move', at: ['BAYS'], icon: 'route', title: 'Record every move', text: 'If the Yardman moves a lorry, change it here too, or the next officer sends another one to the same bay.' },
  { id: 'which', at: ['RADIO', 'BAYS'], icon: 'phone', title: 'Phone the office, radio the yard', text: 'Phone Dispatch or Goods In from the gatehouse. Use the radio only for the Yardman.' },
  { id: 'call', at: ['RADIO'], icon: 'radio', title: 'Who you want, who you are, what you need', text: 'Keep it to one thing at a time, and listen before you speak.' },
  { id: 'answer', at: ['RADIO'], icon: 'clock', title: 'No answer is not a yes', text: 'Keep the driver here and try again. For pallets, radio the Yardman three times before you use the fallback.' },
  { id: 'words', at: ['RADIO'], icon: 'message-square', title: 'Three phrases that always work', text: '"Received, thank you." "Stand by, please." "Say again, please."' },
  { id: 'stamp', at: ['SIGN_OUT'], icon: 'stamp', title: 'See the stamp before they go', text: '"Can I see your paperwork and collection stamp, please?" If it is missing, phone Dispatch and record who decided.' },
  { id: 'passes', at: ['SIGN_OUT'], icon: 'ticket', title: 'Two jobs, two passes', text: 'A lorry that delivered and then collected hands back a pass for each. Sign out tells you how many.' },
  { id: 'gone', at: ['SIGN_OUT'], icon: 'log-out', title: 'Sign out when it has gone', text: 'Not when the driver says they are nearly done. The site count is only right if this is.' },
  { id: 'gate', at: ['SIGN_OUT'], icon: 'check', title: 'Watch the gate close', text: 'Wait until it is fully shut before you turn to the next job.' },
  { id: 'time', at: ['EMERGENCY'], icon: 'clock', title: 'Write the start time first', text: 'If it is safe, note the time the alarm started before anything else.' },
  { id: 'out', at: ['EMERGENCY'], icon: 'log-out', title: 'Stop them coming in, let them go out', text: 'Tell arriving drivers there is no entry. Never hold a leaving vehicle for paperwork.' },
  { id: 'quiet', at: ['EMERGENCY'], icon: 'siren', title: 'Quiet is not all clear', text: 'The alarm stopping, or people walking back in, does not open the site. A named person does.' },
  { id: 'facts', at: ['EMERGENCY'], icon: 'pencil', title: 'Only write what you were told', text: 'If nobody answered, write that nobody answered.' },
  { id: 'open', at: ['SHIFT'], icon: 'truck', title: 'Hand over what is unfinished', text: 'Vehicles with no bay, calls nobody answered, and anything you promised a driver.' },
  { id: 'clear', at: ['SHIFT'], icon: 'message-square', title: 'One instruction, one job', text: 'Write each one so that someone who was not here can do it and tick it off.' },
  { id: 'floor', at: ['SHIFT'], icon: 'sprout', title: 'Leave it dry and tidy', text: 'Mop up rainwater by the door. A wet floor is the easiest accident to prevent.' },
  { id: 'print', at: ['PRINTER'], icon: 'printer', title: 'Printer down?', text: 'The booking is still saved. Use the spare printer or a pre-printed form, and write the registration, bay and reference clearly.' },
];

export const SAMPLE_SITE: SiteContent = {
  siteName: 'Flower Company',
  yard,
  places,
  calls: { team: 'Yardman', attempts: 3, waitSeconds: 20, fallback: { BLUE_PALLETS: 'Holding area', WHITE_PALLETS: 'Rear yard' } },
  handoverChecks: ['Radios charged and on their stands', 'Printer has paper', 'Pre-printed forms topped up', 'Gate keys counted', 'Floor clean and dry'],
  longStayMinutes: 90,
  rulesVersion: 'sample 2.1',
  rulesDate: '2026-12-27',
  rules,
  notes,
  goods: [
    { code: 'STANDARD', icon: 'box', label: 'Standard load' },
    { code: 'FLOWERS', icon: 'sprout', label: 'Fresh flowers' },
    { code: 'PACKAGING', icon: 'boxes', label: 'Flower packaging' },
    { code: 'PACKAGING_OTHER', icon: 'boxes', label: 'Other packaging' },
    { code: 'BUCKETS', icon: 'warehouse', label: 'Buckets' },
    { code: 'PROCONAS_FERNLEIGH', icon: 'warehouse', label: 'Proconas, Fernleigh' },
    { code: 'PROCONAS_COLDWATER', icon: 'warehouse', label: 'Proconas, Coldwater' },
    { code: 'TRAYS_COLDWATER', icon: 'layers', label: 'Trays, Coldwater' },
    { code: 'TRAYS_MERROW', icon: 'layers', label: 'Trays, Merrow' },
    { code: 'DOLLIES', icon: 'truck', label: 'Dollies' },
    { code: 'Q_BOXES', icon: 'box', label: 'Q boxes' },
    { code: 'BLUE_PALLETS', icon: 'layers', label: 'Blue pallets' },
    { code: 'WHITE_PALLETS', icon: 'layers', label: 'White pallets' },
    { code: 'PALLETS_UNSURE', icon: 'circle-help', label: 'Pallets, colour not known', clarify: 'Ask the driver whether the pallets are blue or white.' },
    { code: 'PARCELS', icon: 'package', label: 'Parcels' },
    { code: 'WASTE', icon: 'recycle', label: 'Waste and recycling' },
    { code: 'UNKNOWN', icon: 'circle-help', label: 'Not known yet', clarify: 'Ask the driver what the load is.' },
  ],
  depots: ['MAIN', 'GOODS IN', 'PACKAGING', 'PARCEL DESK', 'FLOWERS', 'YARD'],
  points: {
    BAY_1: 'Bay 1',
    BAY_12: 'Bay 12',
    BAY_14: 'Bay 14',
    OPPOSITE_14: 'Opposite Bay 14',
    BAY_18: 'Bay 18',
    BAY_42: 'Bay 42, round the back',
    PARCEL_DESK: 'Parcel Desk, beside Bay 12',
    RECYCLING_AREA: 'Recycling area, yard',
  },
  companies: [
    { name: 'NORTHWELL HAULAGE', aliases: ['NORTHWELL'], verified: true },
    { name: 'KESTREL LANE LOGISTICS', aliases: ['KESTREL LANE', 'KLL'], verified: true },
    { name: 'HARROW VALE PACKAGING', aliases: ['HARROW VALE'], verified: true },
    { name: 'BRAMBLE COURIERS', aliases: ['BRAMBLE'], verified: true },
    { name: 'QUICKFERN COURIERS', aliases: ['QUICKFERN'], verified: true },
    { name: 'LARKSPUR FLOWERS', aliases: ['LARKSPUR'], verified: true },
    { name: 'WILLOWMERE FLORISTS', aliases: ['WILLOWMERE'], verified: true },
    { name: 'TIDEWELL GROWERS', aliases: [], verified: true },
    { name: 'PINDER PALLETS', aliases: ['PINDER'], verified: true, hint: 'Pinder Pallets often carries blue pallets, but always ask the colour and whether it is a collection or a delivery.' },
    { name: 'STONEBECK TRANSPORT', aliases: ['STONEBECK'], verified: true },
    { name: 'GREENBARROW RECYCLING', aliases: ['GREENBARROW'], verified: true },
  ],
  unverifiedNames: ['FOXGLOVE BOUQUETS'],
  unverifiedNameNote: 'This name has been mentioned for flower collections but is not on the approved list. Check with Dispatch.',
  notices: {
    passMissing: 'Gate pass missing: phone Dispatch and record their decision before the vehicle leaves.',
    stampMissing: 'No stamp: phone Dispatch and record their decision before the vehicle leaves.',
    exemptDepot: 'FLOWERS',
    exemption: 'No stamp on a flower collection: check the paperwork with Dispatch and record what they say.',
    deliveryPaperwork: 'Check the delivery note is signed, and record what you saw.',
    emergencyExit: 'In an emergency, evacuation comes first. Let vehicles out and complete the record afterwards.',
  },
  guide: [
    { id: 'arrivals', title: 'Arrivals', lines: [
      'Sign in every vehicle. Check the registration yourself rather than relying on what the driver says.',
      'Ask which company, what vehicle, whether they are collecting or delivering, and what the load is.',
      'If the vehicle is delivering and also collecting, make two entries. It unloads first, then reports for the collection.',
      'The depot is the booking code. The reporting point is where the driver goes. They are often different.',
      'Do not send a vehicle in until its route is confirmed.',
    ] },
    { id: 'collections', title: 'Collections', lines: [
      'Ask for the job number. If the driver has none, phone Dispatch and do not make one up.',
      'Check the job number against the daily plan. If it is not on the plan, phone Dispatch before the lorry goes in.',
      'Phone Dispatch for the bay on each standard collection.',
      'If the lorry is early, phone Dispatch before turning it away.',
    ] },
    { id: 'deliveries', title: 'Deliveries', lines: [
      'Ordinary deliveries and fresh flowers go to Bay 42, right round the back.',
      'Deliveries use the trailer number as the reference. There is no separate job number.',
      'A van or rigid has no trailer number. Use the number on the delivery note.',
      'Packaging and empties go straight to their bay: Bay 1, Bay 14 or Bay 18. The Bay guide has the full list.',
      'For Proconas and trays, ask which customer they are for. The bay depends on it.',
    ] },
    { id: 'pallets', title: 'Pallets', lines: [
      'Blue pallets go to Bay 24 or Bay 10. Always radio the Yardman first to check which.',
      'Always ask the colour and whether the driver is collecting or delivering. The company name alone does not tell you.',
      'Hold the driver at the gatehouse until the Yardman answers, then record what they said.',
      'Radio up to three times and give each call the full wait. After that, the officer can choose the fallback point.',
    ] },
    { id: 'departures', title: 'Departures and stamps', lines: [
      'Search for the registration, check it against the vehicle, and tick each entry that is finished.',
      'Take back one gate pass for each job. A lorry that delivered and then collected has two, and Sign out says so.',
      'Collections need a stamp. If it is missing, phone Dispatch and record who decided and why.',
      'Waiting does not count as permission. Nothing is signed out on a timer.',
    ] },
    { id: 'printer', title: 'Printer or system failure', lines: [
      'If the pass does not print, the booking is still saved. Use a pre-printed form and record that you did.',
      'If the screen says Not saved, the record does not exist yet. Use the paper procedure and enter it later.',
    ] },
    { id: 'emergency', title: 'Emergency', lines: [
      'Follow your official site emergency procedure. This demo does not monitor alarms.',
      'Start the emergency here to stop vehicles entering. Let vehicles out without waiting for paperwork.',
      'An alarm that stops is not an all clear. Record who gave the all clear before entry opens again.',
      'Afterwards, copy the log into the Daily Occurrence Book (DOB).',
    ] },
    { id: 'phrases', title: 'Useful phrases', lines: [
      '"Which company are you from?"',
      '"Are you collecting or delivering?"',
      '"Can I have your trailer number, please?"',
      '"Please wait while I confirm your bay number."',
      '"Can I see your paperwork and collection stamp, please?"',
      '"That\'s all done. Thank you. Have a safe journey."',
    ] },
  ],
  tips,
  bayGivers: ['Dispatch', 'Yardman', 'Goods In'],
  demoHandover: {
    minutesAgo: 445, from: 'Night officer', to: 'Yusuf', notes: 'Quiet night. The spare radio is on the charger by the window.', undone: ['Gate keys counted'],
    instructions: [
      { text: 'Count the gate keys. I ran out of time, and the spare set should be in the drawer.', important: true },
      { text: 'Phone Dispatch about the Kestrel Lane loads. They may swap two of them this afternoon.' },
      { text: 'Top up the pre-printed forms before the afternoon.', done: true },
    ],
  },
  demo: [...history, ...live],
  plans,
  dutyNotices,
  earlyMinutes: 60,
};
