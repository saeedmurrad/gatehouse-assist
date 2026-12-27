import { DemoVisit, NoticeDraft, Place, Rule, RuleNote, SamplePlan, SiteContent, Tip, YardPlan, VehicleType } from '../core/types';

/**
 * An invented site. Every company, bay, code, script and record here is made up for the demo.
 * A real site would supply its own approved version of this file, kept out of public repositories.
 */
const LARKSPUR = ['LARKSPUR PLANTS', 'WILLOWMERE NURSERY'];

const rules: Rule[] = [
  {
    id: 'S01',
    match: { goods: 'STANDARD', purpose: 'COLLECTING' },
    fields: {
      reference: { value: 'JOB_NUMBER', status: 'CONFIRMED' },
      depot: { value: 'PLANNED_DEPOT', status: 'CONFIRMED' },
      reportingPoint: { value: 'OFFICE_DIRECTION', status: 'CONFIRMED' },
    },
    actions: [
      { kind: 'radio', text: 'Gatehouse to Dispatch, I have a collection for {company}, job number {reference}. Which bay, please?' },
      { kind: 'driver', text: 'Please wait while I confirm your bay number.' },
    ],
    source: 'Sample rule',
    questionIds: ['P1'],
  },
  {
    id: 'S02',
    match: { goods: 'STANDARD', purpose: 'DELIVERING' },
    fields: {
      reference: { value: 'TRAILER_NUMBER', status: 'CONFIRMED' },
      depot: { value: 'GOODS IN', status: 'CONFIRMED' },
      reportingPoint: { value: 'GOODS_IN_BAY', status: 'PENDING' },
    },
    actions: [{ kind: 'require', text: 'Confirm with the driver what is being delivered.' }],
    source: 'Sample rule',
    questionIds: ['P2', 'P3'],
  },
  {
    id: 'S03',
    match: { goods: 'CHILLED', purpose: 'DELIVERING' },
    fields: {
      reference: { value: 'TRAILER_NUMBER', status: 'CONFIRMED' },
      depot: { value: 'CHILLED', status: 'CONFIRMED' },
      reportingPoint: { value: 'BAY_3', status: 'CONFIRMED' },
    },
    actions: [{ kind: 'driver', text: 'Please report to Bay 3 for the chilled store.' }],
    source: 'Sample rule',
    questionIds: ['P2'],
  },
  {
    id: 'S04',
    match: { goods: 'PLANTS', purpose: 'DELIVERING' },
    fields: {
      reference: { value: 'TRAILER_NUMBER', status: 'CONFIRMED' },
      depot: { value: null, status: 'PENDING' },
      reportingPoint: { value: null, status: 'PENDING' },
    },
    actions: [{ kind: 'radio', text: 'Gatehouse to Goods In, I have a delivery of garden plants. Which depot and bay, please?' }],
    source: 'Sample rule',
    questionIds: ['P4'],
  },
  {
    id: 'S05',
    match: { goods: 'PACKING', purpose: 'DELIVERING' },
    fields: {
      reference: { value: 'TRAILER_NUMBER', status: 'CONFIRMED' },
      depot: { value: 'PACKING', status: 'CONFIRMED' },
      reportingPoint: { value: 'BAY_5', status: 'CONFIRMED' },
    },
    actions: [{ kind: 'driver', text: 'Please report to Bay 5 with the packing materials.' }],
    source: 'Sample rule',
    questionIds: ['P2'],
  },
  {
    id: 'S06',
    match: { goods: 'EVENT', purpose: 'DELIVERING' },
    fields: {
      reference: { value: null, status: 'PENDING' },
      depot: { value: null, status: 'PENDING' },
      reportingPoint: { value: 'FRONT_BAY_8', status: 'CONFIRMED' },
    },
    actions: [
      { kind: 'driver', text: 'Please park in front of Bay 8 and wait for the forklift driver.' },
      { kind: 'radio', text: 'Gatehouse to Yardman, event equipment is on its way to Bay 8. The driver will wait there for a forklift.' },
    ],
    source: 'Sample rule',
    questionIds: ['P5'],
  },
  {
    id: 'S07',
    match: { goods: 'CRATES', purpose: 'DELIVERING' },
    fields: {
      reference: { value: 'TRAILER_NUMBER', status: 'CONFIRMED' },
      depot: { value: 'YARD', status: 'CONFIRMED' },
      reportingPoint: { value: 'REAR_YARD', status: 'CONFIRMED' },
    },
    actions: [
      { kind: 'radio', text: 'Gatehouse to Yardman, returned crates are coming round to the rear yard.', channel: 3 },
      { kind: 'driver', text: 'Please drive round to the rear yard to unload.' },
    ],
    source: 'Sample rule',
    questionIds: ['P2'],
  },
  {
    id: 'S08',
    match: { purpose: 'COLLECTING', vehicleType: 'VAN', companyAliases: ['BRAMBLE COURIERS'] },
    fields: {
      trailer: { value: 'VAN', status: 'CONFIRMED' },
      reference: { value: 'PARCELS', status: 'CONFIRMED' },
      depot: { value: 'PARCEL DESK', status: 'CONFIRMED' },
      reportingPoint: { value: 'PARCEL_DESK', status: 'CONFIRMED' },
    },
    actions: [{ kind: 'driver', text: 'Please go straight to the Parcel Desk beside Bay 9.' }],
    source: 'Sample rule',
  },
  {
    id: 'S09',
    match: { purpose: 'DELIVERING', vehicleType: 'VAN', companyAliases: ['QUICKFERN COURIERS'] },
    fields: {
      trailer: { value: 'VAN', status: 'CONFIRMED' },
      reference: { value: null, status: 'PENDING' },
      depot: { value: null, status: 'PENDING' },
      reportingPoint: { value: 'PARCEL_DESK', status: 'CONFIRMED' },
    },
    actions: [{ kind: 'driver', text: 'Please go straight to the Parcel Desk beside Bay 9.' }],
    source: 'Sample rule',
    questionIds: ['P6'],
  },
  ...(['VAN', 'RIGID'] as VehicleType[]).map((vehicleType, i): Rule => ({
    id: `S1${i}`,
    match: { purpose: 'COLLECTING', vehicleType, companyAliases: LARKSPUR },
    fields: {
      ...(vehicleType === 'VAN' ? { trailer: { value: 'VAN', status: 'CONFIRMED' as const } } : {}),
      reference: { value: 'DEPOT_OR_COMPANY', status: 'CONFIRMED' },
      depot: { value: 'GARDEN', status: 'CONFIRMED' },
      reportingPoint: { value: 'BAY_12', status: 'CONFIRMED' },
    },
    actions: [
      { kind: 'require', text: 'Check the company is on the approved garden collection list.' },
      { kind: 'driver', text: 'Please report to Bay 12 for your plant collection.' },
    ],
    source: 'Sample rule',
    questionIds: vehicleType === 'VAN' ? ['P7'] : ['P3', 'P7'],
  })),
  {
    id: 'S12',
    match: { vehicleType: 'VAN' },
    fields: {
      reference: { value: null, status: 'PENDING' },
      depot: { value: null, status: 'PENDING' },
      reportingPoint: { value: 'BAY_5', status: 'CONFIRMED' },
    },
    actions: [
      { kind: 'require', text: 'Confirm this is an ordinary van with no special route.' },
      { kind: 'driver', text: 'Please report to Bay 5.' },
    ],
    source: 'Sample rule',
    questionIds: ['P3', 'P6'],
  },
  {
    id: 'S13',
    match: { goods: 'GREEN_PALLETS', purpose: 'COLLECTING' },
    fields: {
      reference: { value: 'GREEN PALLET', status: 'CONFIRMED' },
      depot: { value: 'YARD', status: 'CONFIRMED' },
      reportingPoint: { value: 'YARD_DIRECTION', status: 'CONFIRMED' },
    },
    actions: palletActions('green'),
    source: 'Sample rule',
  },
  {
    id: 'S14',
    match: { goods: 'GREEN_PALLETS', purpose: 'DELIVERING' },
    fields: {
      reference: { value: null, status: 'PENDING' },
      depot: { value: null, status: 'PENDING' },
      reportingPoint: { value: 'YARD_DIRECTION', status: 'CONFIRMED' },
    },
    actions: palletActions('green'),
    source: 'Sample rule',
    questionIds: ['P8'],
  },
  {
    id: 'S15',
    match: { goods: 'GREY_PALLETS' },
    fields: {
      reference: { value: null, status: 'PENDING' },
      depot: { value: null, status: 'PENDING' },
      reportingPoint: { value: 'YARD_DIRECTION', status: 'CONFIRMED' },
    },
    actions: palletActions('grey'),
    source: 'Sample rule',
    questionIds: ['P8'],
  },
  {
    id: 'S16',
    match: { goods: 'WASTE', purpose: 'COLLECTING', companyAliases: ['GREENBARROW RECYCLING'] },
    fields: {
      reference: { value: 'WASTE', status: 'CONFIRMED' },
      depot: { value: 'YARD', status: 'CONFIRMED' },
      reportingPoint: { value: 'RECYCLING_AREA', status: 'CONFIRMED' },
    },
    actions: [
      { kind: 'driver', text: 'Please go to the recycling bay in the yard.' },
      { kind: 'note', text: 'Sign out only when the vehicle has actually left. Nothing closes on a timer.' },
    ],
    source: 'Sample rule',
    questionIds: ['P3'],
  },
];

function palletActions(colour: string) {
  return [
    { kind: 'require', text: `Check the pallets are ${colour}, and whether the driver is collecting or delivering.` },
    { kind: 'radio', text: `Gatehouse to Yardman, I have a lorry here with ${colour} pallets. Where should I send the driver, please?` },
    { kind: 'driver', text: 'Please wait here while I ask the Yardman where to send you.' },
  ];
}

const notes: Record<string, RuleNote> = {
  S01: { title: 'Standard collection', why: 'Standard collections use the job number, and Dispatch names the bay each time.', ask: 'Dispatch' },
  S02: { title: 'Standard delivery', why: 'Ordinary deliveries are booked to Goods In under the trailer number.', ask: 'Goods In', acknowledge: [0], hints: { reportingPoint: 'Bay 1 and Bay 2 have both been mentioned.' } },
  S03: { title: 'Chilled delivery', why: 'Chilled goods always go to the chilled store.', ask: 'Goods In' },
  S04: { title: 'Garden plant delivery', why: 'Plants are delivered to more than one place, so the office decides.', ask: 'Goods In' },
  S05: { title: 'Packing materials delivery', why: 'Boxes, boards and other packing materials go to Bay 5.', ask: 'Goods In' },
  S06: { title: 'Event equipment delivery', why: 'Event equipment waits in front of Bay 8 for a forklift.', ask: 'Goods In' },
  S07: { title: 'Returned crates delivery', why: 'Returned crates are unloaded in the rear yard, not at the packing bay.', ask: 'the Yardman' },
  S08: { title: 'Bramble Couriers collection', why: 'Bramble Couriers vans collect from the Parcel Desk.', compatibleGoods: ['PARCELS'] },
  S09: { title: 'Quickfern Couriers delivery', why: 'Quickfern Couriers vans deliver to the Parcel Desk. The booking codes are not settled.', ask: 'the Parcel Desk', compatibleGoods: ['PARCELS'] },
  S10: { title: 'Garden collection by van', why: 'Approved plant companies collect from Bay 12.', acknowledge: [0], compatibleGoods: ['PLANTS'] },
  S11: { title: 'Garden collection by rigid', why: 'Approved plant companies collect from Bay 12.', acknowledge: [0], compatibleGoods: ['PLANTS'], ask: 'Dispatch' },
  S12: { title: 'Ordinary van', why: 'Vans with no special route report to Bay 5.', acknowledge: [0], ask: 'Dispatch' },
  S13: { title: 'Green pallet collection', why: 'The Yardman decides where each pallet lorry goes.', acknowledge: [0], ask: 'the Yardman' },
  S14: { title: 'Green pallet delivery', why: 'The Yardman decides where each pallet lorry goes. The booking codes are not settled.', acknowledge: [0], ask: 'the Yardman' },
  S15: { title: 'Grey pallets', why: 'The Yardman decides where each pallet lorry goes. The booking codes are not settled.', acknowledge: [0], ask: 'the Yardman' },
  S16: { title: 'Recycling collection', why: 'Greenbarrow Recycling collects waste from the yard.', ask: 'the Yardman' },
};

/* ---------- Dummy records ----------
 * UK plates in the current style never use the letters I or Q, so none of these can belong to a real vehicle. */
const live: DemoVisit[] = [
  { registration: 'QI24 TDW', vehicle: 'ARTIC', company: 'Tidewell Nurseries', minutesAgo: 4, activities: [{ purpose: 'DELIVERING', goods: 'PLANTS', trailer: 'TN-41' }] },
  { registration: 'QI73 PND', vehicle: 'ARTIC', company: 'Pinder Pallets', minutesAgo: 9, activities: [{ purpose: 'COLLECTING', goods: 'GREEN_PALLETS', trailer: 'PP-018', acks: [0] }] },
  { registration: 'QI25 KSL', vehicle: 'ARTIC', company: 'Kestrel Lane Logistics', minutesAgo: 13, activities: [{ purpose: 'DELIVERING', goods: 'PACKING', trailer: 'KL-352' }] },
  { registration: 'QI22 BRM', vehicle: 'VAN', company: 'Bramble Couriers', minutesAgo: 21, entered: true, activities: [{ purpose: 'COLLECTING', goods: 'PARCELS' }] },
  { registration: 'QI71 LRK', vehicle: 'VAN', company: 'Larkspur Plants', minutesAgo: 34, entered: true, activities: [{ purpose: 'COLLECTING', goods: 'PLANTS', acks: [0] }] },
  { registration: 'QI23 NWH', vehicle: 'ARTIC', company: 'Northwell Haulage', minutesAgo: 47, entered: true, activities: [
    { purpose: 'DELIVERING', goods: 'CRATES', trailer: 'NW-2207' },
    { purpose: 'COLLECTING', goods: 'STANDARD', reference: '0045126', depot: 'MAIN' },
  ] },
  { registration: 'QI74 HVF', vehicle: 'ARTIC', company: 'Harrow Vale Foods', minutesAgo: 62, entered: true, activities: [{ purpose: 'DELIVERING', goods: 'CHILLED', trailer: 'HV-0093' }] },
  { registration: 'QI21 KLG', vehicle: 'ARTIC', company: 'Kestrel Lane Logistics', minutesAgo: 71, entered: true, activities: [{ purpose: 'COLLECTING', goods: 'STANDARD', trailer: 'KL-340', reference: '4466', depot: 'MAIN', reportingPoint: 'Bay 7', adviceFrom: 'Dispatch' }] },
  { registration: 'QI72 GBR', vehicle: 'RIGID', company: 'Greenbarrow Recycling', minutesAgo: 104, entered: true, activities: [{ purpose: 'COLLECTING', goods: 'WASTE', trailer: 'RIGID', adviceFrom: 'Yardman', adviceNote: 'Use RIGID in the trailer box for now.' }] },
];

const closed: [string, VehicleType, string, number, DemoVisit['activities'][number]][] = [
  ['QI24 KSA', 'ARTIC', 'Kestrel Lane Logistics', 41, { purpose: 'DELIVERING', goods: 'PACKING', trailer: 'KL-330' }],
  ['QI22 BRA', 'VAN', 'Bramble Couriers', 12, { purpose: 'COLLECTING', goods: 'PARCELS' }],
  ['QI23 NWB', 'ARTIC', 'Northwell Haulage', 68, { purpose: 'COLLECTING', goods: 'STANDARD', trailer: 'NW-2188', reference: '0045120', depot: 'MAIN', reportingPoint: 'Bay 7', adviceFrom: 'Dispatch' }],
  ['QI70 HVC', 'ARTIC', 'Harrow Vale Foods', 47, { purpose: 'DELIVERING', goods: 'CHILLED', trailer: 'HV-0088' }],
  ['QI25 QFN', 'VAN', 'Quickfern Couriers', 9, { purpose: 'DELIVERING', goods: 'PARCELS', reference: 'PARCELS', depot: 'PARCEL DESK', adviceFrom: 'Parcel Desk', adviceNote: 'Book it the same way as Bramble today.' }],
  ['QI21 KSD', 'ARTIC', 'Kestrel Lane Logistics', 55, { purpose: 'DELIVERING', goods: 'STANDARD', trailer: 'KL-314', reportingPoint: 'Bay 2', adviceFrom: 'Goods In', acks: [0] }],
  ['QI72 WLW', 'VAN', 'Willowmere Nursery', 23, { purpose: 'COLLECTING', goods: 'PLANTS', acks: [0] }],
  ['QI73 PNE', 'ARTIC', 'Pinder Pallets', 36, { purpose: 'COLLECTING', goods: 'GREEN_PALLETS', trailer: 'PP-022', reportingPoint: 'Rear yard', adviceFrom: 'Yardman', acks: [0] }],
  ['QI24 NWF', 'ARTIC', 'Northwell Haulage', 31, { purpose: 'DELIVERING', goods: 'CRATES', trailer: 'NW-2195' }],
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

/* ---------- The yard, drawn on an 866 by 486 plan ----------
 * Everything the plan shows is data: the outlines, the labels, the way in, and each place with its marked ground.
 * A real site swaps this block for its own drawing and the rest of the app is unchanged. This layout is invented. */
const box = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h${-w}z`;
const IN: [number, number][] = [[96, 420], [96, 336]];
const BAY_X = (i: number) => 186 + i * 62;
const bays: Place[] = Array.from({ length: 9 }, (_, i) => {
  const x = BAY_X(i);
  return { name: `Bay ${i + 1}`, x, y: 232, heading: 'S', route: [...IN, [x, 336], [x, 302]], single: true, pad: [x - 31, 232, 62, 66] };
});
const places: Place[] = [
  ...bays,
  { name: 'Parcel Desk', x: 746, y: 232, heading: 'S', route: [...IN, [746, 336], [746, 270]], pad: [717, 232, 58, 66] },
  { name: 'Bay 12', x: 782, y: 136, heading: 'E', route: [...IN, [822, 336], [822, 136], [816, 136]], single: true, pad: [782, 118, 62, 36] },
  { name: 'Rear yard', x: 280, y: 50, heading: 'E', route: [[96, 420], [96, 78], [248, 78], [248, 50], [272, 50]], pad: [262, 34, 220, 32] },
  { name: 'Recycling area', x: 140, y: 50, heading: 'E', route: [[96, 420], [96, 78], [112, 78], [112, 50], [132, 50]], pad: [128, 34, 100, 32] },
  { name: 'Front of Bay 8', x: 575, y: 378, heading: 'E', route: [...IN, [540, 336], [540, 378], [567, 378]], pad: [560, 364, 140, 28] },
  { name: 'Holding area', x: 140, y: 378, heading: 'E', route: [...IN, [114, 336], [114, 378], [132, 378]], pad: [130, 364, 230, 28] },
];
const yard: YardPlan = {
  width: 866,
  height: 486,
  shapes: [
    { kind: 'verge', d: box(0, 0, 866, 486) },
    { kind: 'tarmac', d: 'M30 14h806a10 10 0 0 1 10 10v378a10 10 0 0 1-10 10H30a10 10 0 0 1-10-10V24a10 10 0 0 1 10-10z' },
    { kind: 'road', d: box(0, 430, 866, 48) },
    { kind: 'tarmac', d: box(74, 410, 44, 22) },
    { kind: 'fence', d: 'M74 412H30a10 10 0 0 1-10-10V24a10 10 0 0 1 10-10h806a10 10 0 0 1 10 10v378a10 10 0 0 1-10 10H118' },
    { kind: 'kerb', d: 'M0 430H74M118 430H866M0 478H866' },
    { kind: 'lane', d: 'M96 410V78H822V336H96' },
    { kind: 'marking', d: box(392, 364, 136, 28) },
    { kind: 'shadow', d: box(158, 98, 630, 140) },
    { kind: 'roof', d: box(150, 90, 630, 140) },
    { kind: 'ridge', d: 'M150 160H713M279 90V230M403 90V230M465 90V230M713 90V230M713 176H780' },
    ...bays.map((b) => ({ kind: 'shutter' as const, d: box(b.x - 16, 223, 32, 7) })),
    { kind: 'shutter', d: box(730, 223, 32, 7) },
    { kind: 'shutter', d: box(773, 120, 7, 32) },
    { kind: 'shadow', d: box(39, 389, 34, 20) },
    { kind: 'roof', d: box(34, 384, 34, 20) },
  ],
  labels: [
    ...bays.map((b) => ({ kind: 'bay' as const, text: b.name, short: b.name.slice(4), x: b.x, y: 214 })),
    { kind: 'bay', text: 'Bay 12', short: '12', x: 744, y: 140, shortX: 760 },
    { kind: 'zone', text: 'Goods in', x: 214, y: 130 },
    { kind: 'zone', text: 'Chilled', x: 341, y: 130 },
    { kind: 'zone', text: 'Packing', x: 434, y: 130 },
    { kind: 'zone', text: 'Main', x: 589, y: 130 },
    { kind: 'zone', text: 'Garden', x: 746, y: 112 },
    { kind: 'zone', text: 'Parcel Desk', x: 746, y: 202 },
    { kind: 'ground', text: 'Gatehouse', x: 51, y: 376 },
    { kind: 'ground', text: 'Rear yard', x: 372, y: 28 },
    { kind: 'ground', text: 'Recycling', x: 178, y: 28 },
    { kind: 'ground', text: 'Holding area', x: 245, y: 405 },
    { kind: 'ground', text: 'No bay yet', x: 460, y: 405 },
    { kind: 'ground', text: 'Front of Bay 8', x: 630, y: 405 },
  ],
  entrance: [[866, 454], [96, 454]],
  barrier: 'M76 420h40',
  exit: [[96, 454], [-80, 454]],
  lanes: [
    [[96, 336], [96, 78], [822, 78], [822, 336], [96, 336]],
    [[132, 50], [240, 50], [240, 78]],
    [[272, 50], [500, 50], [500, 78]],
    [[567, 378], [716, 378], [716, 336]],
    [[132, 378], [376, 378], [376, 336]],
    [[376, 378], [540, 378]],
  ],
  gateQueue: { x: 140, y: 454, step: 100, heading: 'W' },
  unplaced: { x: 398, y: 378, step: 66, heading: 'E' },
};

/* ---------- Notices for whoever is on duty ----------
 * The vehicle and the people who can authorise it are invented. Authorisers are named by role, never by name. */
const dutyNotices: NoticeDraft[] = [
  { icon: 'log-in', title: 'Sign in every vehicle', text: 'Every vehicle that comes on site is signed in, courier vans included. No exceptions.' },
  { icon: 'signpost', title: 'Drivers use the gatehouse toilet', text: 'Send drivers to the toilet at the gatehouse. They do not use the ones inside the warehouse.' },
  { title: 'QI19 RVX needs authorisation', text: 'This vehicle must not enter the site without prior authorisation. Keep it at the gate and call for a decision.', registration: 'QI19 RVX', authorisers: 'the Site Manager or the Dispatch Manager' },
  { icon: 'thermometer-snowflake', title: 'Fridges on before entry', text: 'Collection drivers switch their fridge on before they enter the site. Ask at the gate.', collections: true },
  { icon: 'clock', title: 'Do not send early lorries away', text: 'If a lorry is early, keep it here and contact Dispatch first. They decide whether it can load.', collections: true },
];

/* ---------- Quick tips ----------
 * Good practice for any gatehouse, in the words an officer would use. Nothing here is a site rule. */
const tips: Tip[] = [
  { id: 'plate', at: ['VEHICLE', 'SIGN_OUT'], icon: 'search', title: 'Read the plate yourself', text: 'Look at the vehicle. Do not take the registration from the driver or the paperwork.' },
  { id: 'every', at: ['VEHICLE'], icon: 'log-in', title: 'Everything gets a record', text: 'Vans and quick drop-offs count too. If it came through the gate, sign it in.' },
  { id: 'trailer', at: ['VEHICLE', 'DETAILS'], icon: 'truck', title: 'Get the trailer number', text: 'Ask "Can I have your trailer number, please?" On a delivery it is usually the reference too.' },
  { id: 'four', at: ['LOAD', 'VEHICLE'], icon: 'list-checks', title: 'Ask four things', text: 'Which company, what vehicle, collecting or delivering, and what the load is.' },
  { id: 'assume', at: ['LOAD'], icon: 'circle-help', title: 'The company does not tell you the load', text: 'The same haulier can bring pallets one day and collect the next. Always ask.' },
  { id: 'both', at: ['LOAD'], icon: 'layers', title: 'Delivering and collecting?', text: 'Choose Both. It makes two entries, and the vehicle unloads first.' },
  { id: 'job', at: ['DETAILS', 'LOAD'], icon: 'clipboard-list', title: 'No job number? Call first', text: 'Ask Dispatch and enter what they say. Never make a number up to get past the box.' },
  { id: 'depot', at: ['DETAILS'], icon: 'signpost', title: 'The depot is not the bay', text: 'The depot is the booking code. The reporting point is where the driver goes.' },
  { id: 'repeat', at: ['DETAILS', 'BAYS'], icon: 'megaphone', title: 'Say it, then check it', text: 'Tell the driver the bay and what to do there. Ask them to say it back before they pull away.' },
  { id: 'hold', at: ['BAYS', 'DETAILS'], icon: 'traffic-cone', title: 'No bay yet? Hold them here', text: 'Keep the driver at the gatehouse until someone gives you a bay. "Please wait while I confirm your bay number."' },
  { id: 'busy', at: ['BAYS'], icon: 'triangle-alert', title: 'Check the bay is free', text: 'Look at the live bays before you send anyone. Two lorries for one bay blocks the lane.' },
  { id: 'move', at: ['BAYS'], icon: 'route', title: 'Record every move', text: 'If the Yardman moves a lorry, change it here too, or the next officer sends another one to the same bay.' },
  { id: 'call', at: ['RADIO', 'BAYS'], icon: 'radio', title: 'Who you want, who you are, what you need', text: 'Keep it to one thing at a time, and listen before you speak.' },
  { id: 'answer', at: ['RADIO'], icon: 'phone', title: 'No answer is not a yes', text: 'Wait, then call again. After three tries, use the fallback in the rulebook if there is one.' },
  { id: 'words', at: ['RADIO'], icon: 'message-square', title: 'Three phrases that always work', text: '"Received, thank you." "Stand by, please." "Say again, please."' },
  { id: 'stamp', at: ['SIGN_OUT'], icon: 'stamp', title: 'See the stamp before they go', text: '"Can I see your paperwork and collection stamp, please?" If it is missing, call Dispatch and record who decided.' },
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
  calls: { team: 'Yardman', attempts: 3, waitSeconds: 20, fallback: { GREEN_PALLETS: 'Rear yard', GREY_PALLETS: 'Front of Bay 8' } },
  handoverChecks: ['Radios charged and on their stands', 'Printer has paper', 'Pre-printed forms topped up', 'Gate keys counted', 'Floor clean and dry'],
  longStayMinutes: 90,
  rulesVersion: 'sample 1.0',
  rulesDate: '2026-12-27',
  rules,
  notes,
  goods: [
    { code: 'STANDARD', icon: 'box', label: 'Standard load' },
    { code: 'PARCELS', icon: 'package', label: 'Parcels' },
    { code: 'PLANTS', icon: 'sprout', label: 'Garden plants' },
    { code: 'CHILLED', icon: 'snowflake', label: 'Chilled goods' },
    { code: 'PACKING', icon: 'boxes', label: 'Packing materials' },
    { code: 'CRATES', icon: 'warehouse', label: 'Returned crates' },
    { code: 'EVENT', icon: 'tent', label: 'Event equipment' },
    { code: 'GREEN_PALLETS', icon: 'layers', label: 'Green pallets' },
    { code: 'GREY_PALLETS', icon: 'layers', label: 'Grey pallets' },
    { code: 'PALLETS_UNSURE', icon: 'circle-help', label: 'Pallets, colour not known', clarify: 'Ask the driver whether the pallets are green or grey.' },
    { code: 'WASTE', icon: 'recycle', label: 'Waste and recycling' },
    { code: 'UNKNOWN', icon: 'circle-help', label: 'Not known yet', clarify: 'Ask the driver what the load is.' },
  ],
  depots: ['MAIN', 'GOODS IN', 'CHILLED', 'PACKING', 'PARCEL DESK', 'GARDEN', 'YARD'],
  points: {
    BAY_3: 'Bay 3, chilled store',
    BAY_5: 'Bay 5',
    BAY_12: 'Bay 12',
    FRONT_BAY_8: 'Front of Bay 8',
    REAR_YARD: 'Rear yard',
    PARCEL_DESK: 'Parcel Desk, beside Bay 9',
    RECYCLING_AREA: 'Recycling area, yard',
  },
  companies: [
    { name: 'NORTHWELL HAULAGE', aliases: ['NORTHWELL'], verified: true },
    { name: 'KESTREL LANE LOGISTICS', aliases: ['KESTREL LANE', 'KLL'], verified: true },
    { name: 'HARROW VALE FOODS', aliases: ['HARROW VALE'], verified: true },
    { name: 'BRAMBLE COURIERS', aliases: ['BRAMBLE'], verified: true },
    { name: 'QUICKFERN COURIERS', aliases: ['QUICKFERN'], verified: true },
    { name: 'LARKSPUR PLANTS', aliases: ['LARKSPUR'], verified: true },
    { name: 'WILLOWMERE NURSERY', aliases: ['WILLOWMERE'], verified: false },
    { name: 'TIDEWELL NURSERIES', aliases: [], verified: true },
    { name: 'PINDER PALLETS', aliases: ['PINDER'], verified: true, hint: 'Pinder Pallets often carries green pallets, but always ask the colour and whether it is a collection or a delivery.' },
    { name: 'GREENBARROW RECYCLING', aliases: ['GREENBARROW'], verified: true },
  ],
  unverifiedNames: ['FOXGLOVE GARDENS'],
  unverifiedNameNote: 'This name has been mentioned for garden collections but is not on the approved list. Check with Dispatch.',
  questions: [
    { id: 'P1', text: 'Which job number formats are used, and where does the planned depot come from?' },
    { id: 'P2', text: 'Should the reference be the full trailer number or a shortened one?' },
    { id: 'P3', text: 'What goes in the trailer box when a van or rigid has no trailer, and which bay takes standard deliveries?' },
    { id: 'P4', text: 'Which depot and bay take garden plant deliveries?' },
    { id: 'P5', text: 'Which reference and depot should event equipment use?' },
    { id: 'P6', text: 'Which reference and depot should ordinary vans and Quickfern Couriers use?' },
    { id: 'P7', text: 'Which companies are approved for garden collections, and do they need a collection stamp?' },
    { id: 'P8', text: 'Which reference and depot apply to green pallet deliveries and to grey pallets?' },
  ],
  notices: {
    stampMissing: 'No stamp: call Dispatch and record their decision before the vehicle leaves.',
    exemptDepot: 'GARDEN',
    exemption: 'Garden collections may not need a stamp, but that has not been confirmed. Until it is, record a decision.',
    deliveryPaperwork: 'What paperwork a delivery needs on the way out has not been confirmed. Record what you saw.',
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
      'Ask for the job number. If the driver has none, ask Dispatch and do not make one up.',
      'Check the job number against the daily plan. If it is not on the plan, ask Dispatch before the lorry goes in.',
      'Dispatch gives the bay for each standard collection.',
      'If the lorry is early, call Dispatch before turning it away.',
    ] },
    { id: 'deliveries', title: 'Deliveries', lines: [
      'Deliveries use the trailer number as the reference. There is no separate job number.',
      'Returned crates are not packing materials. They go to the rear yard.',
    ] },
    { id: 'pallets', title: 'Pallets', lines: [
      'Always ask the colour and whether the driver is collecting or delivering. The company name alone does not tell you.',
      'Hold the driver at the gatehouse until the Yardman answers, then record what they said.',
      'Call up to three times and give each call the full wait. After that, the officer can choose the fallback point.',
    ] },
    { id: 'departures', title: 'Departures and stamps', lines: [
      'Search for the registration, check it against the vehicle, and tick each entry that is finished.',
      'Collections need a stamp. If it is missing, call Dispatch and record who decided and why.',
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
      { text: 'Ring Dispatch about the Kestrel Lane loads. They may swap two of them this afternoon.' },
      { text: 'Top up the pre-printed forms before the afternoon.', done: true },
    ],
  },
  demo: [...history, ...live],
  plans,
  dutyNotices,
  earlyMinutes: 60,
};
