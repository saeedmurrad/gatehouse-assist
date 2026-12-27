import { DemoVisit, Place, Rule, RuleNote, SiteContent, VehicleType } from '../core/types';

/**
 * An invented site. Every company, door, code, script and record here is made up for the demo.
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
      { kind: 'radio', text: 'Gatehouse to Transport Office, I have a collection for {company}, job number {reference}. Which door, please?' },
      { kind: 'driver', text: 'Please wait while I confirm your door number.' },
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
      reportingPoint: { value: 'GOODS_IN_DOOR', status: 'PENDING' },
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
      reportingPoint: { value: 'DOOR_3', status: 'CONFIRMED' },
    },
    actions: [{ kind: 'driver', text: 'Please report to Door 3 for the chilled store.' }],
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
    actions: [{ kind: 'radio', text: 'Gatehouse to Transport Office, I have a delivery of garden plants. Which depot and door, please?' }],
    source: 'Sample rule',
    questionIds: ['P4'],
  },
  {
    id: 'S05',
    match: { goods: 'PACKING', purpose: 'DELIVERING' },
    fields: {
      reference: { value: 'TRAILER_NUMBER', status: 'CONFIRMED' },
      depot: { value: 'PACKING', status: 'CONFIRMED' },
      reportingPoint: { value: 'DOOR_5', status: 'CONFIRMED' },
    },
    actions: [{ kind: 'driver', text: 'Please report to Door 5 with the packing materials.' }],
    source: 'Sample rule',
    questionIds: ['P2'],
  },
  {
    id: 'S06',
    match: { goods: 'EVENT', purpose: 'DELIVERING' },
    fields: {
      reference: { value: null, status: 'PENDING' },
      depot: { value: null, status: 'PENDING' },
      reportingPoint: { value: 'FRONT_DOOR_8', status: 'CONFIRMED' },
    },
    actions: [
      { kind: 'driver', text: 'Please park in front of Door 8 and wait for the forklift driver.' },
      { kind: 'radio', text: 'Gatehouse to Yard Team, event equipment is on its way to Door 8. The driver will wait there for a forklift.' },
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
      { kind: 'radio', text: 'Gatehouse to Yard Team, returned crates are coming round to the rear yard.', channel: 3 },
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
    actions: [{ kind: 'driver', text: 'Please go straight to the Parcel Desk beside Door 9.' }],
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
    actions: [{ kind: 'driver', text: 'Please go straight to the Parcel Desk beside Door 9.' }],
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
      reportingPoint: { value: 'DOOR_12', status: 'CONFIRMED' },
    },
    actions: [
      { kind: 'require', text: 'Check the company is on the approved garden collection list.' },
      { kind: 'driver', text: 'Please report to Door 12 for your plant collection.' },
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
      reportingPoint: { value: 'DOOR_5', status: 'CONFIRMED' },
    },
    actions: [
      { kind: 'require', text: 'Confirm this is an ordinary van with no special route.' },
      { kind: 'driver', text: 'Please report to Door 5.' },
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
      reportingPoint: { value: 'RECYCLING_BAY', status: 'CONFIRMED' },
    },
    actions: [
      { kind: 'driver', text: 'Please go to the recycling bay in the yard.' },
      { kind: 'note', text: 'Book out only when the vehicle has actually left. Nothing closes on a timer.' },
    ],
    source: 'Sample rule',
    questionIds: ['P3'],
  },
];

function palletActions(colour: string) {
  return [
    { kind: 'require', text: `Check the pallets are ${colour}, and whether the driver is collecting or delivering.` },
    { kind: 'radio', text: `Gatehouse to Yard Team, I have a lorry here with ${colour} pallets. Where should I send the driver, please?` },
    { kind: 'driver', text: 'Please wait here while I ask the Yard Team where to send you.' },
  ];
}

const notes: Record<string, RuleNote> = {
  S01: { title: 'Standard collection', why: 'Standard collections use the job number, and the Transport Office names the door each time.', ask: 'the Transport Office' },
  S02: { title: 'Standard delivery', why: 'Ordinary deliveries are booked to Goods In under the trailer number.', ask: 'the Transport Office', acknowledge: [0], hints: { reportingPoint: 'Door 1 and Door 2 have both been mentioned.' } },
  S03: { title: 'Chilled delivery', why: 'Chilled goods always go to the chilled store.', ask: 'the Transport Office' },
  S04: { title: 'Garden plant delivery', why: 'Plants are delivered to more than one place, so the office decides.', ask: 'the Transport Office' },
  S05: { title: 'Packing materials delivery', why: 'Boxes, boards and other packing materials go to Door 5.', ask: 'the Transport Office' },
  S06: { title: 'Event equipment delivery', why: 'Event equipment waits in front of Door 8 for a forklift.', ask: 'the Transport Office' },
  S07: { title: 'Returned crates delivery', why: 'Returned crates are unloaded in the rear yard, not at the packing door.', ask: 'the Yard Team' },
  S08: { title: 'Bramble Couriers collection', why: 'Bramble Couriers vans collect from the Parcel Desk.', compatibleGoods: ['PARCELS'] },
  S09: { title: 'Quickfern Couriers delivery', why: 'Quickfern Couriers vans deliver to the Parcel Desk. The booking codes are not settled.', ask: 'the Parcel Desk', compatibleGoods: ['PARCELS'] },
  S10: { title: 'Garden collection by van', why: 'Approved plant companies collect from Door 12.', acknowledge: [0], compatibleGoods: ['PLANTS'] },
  S11: { title: 'Garden collection by rigid', why: 'Approved plant companies collect from Door 12.', acknowledge: [0], compatibleGoods: ['PLANTS'], ask: 'the Transport Office' },
  S12: { title: 'Ordinary van', why: 'Vans with no special route report to Door 5.', acknowledge: [0], ask: 'the Transport Office' },
  S13: { title: 'Green pallet collection', why: 'The Yard Team decides where each pallet lorry goes.', acknowledge: [0], ask: 'the Yard Team' },
  S14: { title: 'Green pallet delivery', why: 'The Yard Team decides where each pallet lorry goes. The booking codes are not settled.', acknowledge: [0], ask: 'the Yard Team' },
  S15: { title: 'Grey pallets', why: 'The Yard Team decides where each pallet lorry goes. The booking codes are not settled.', acknowledge: [0], ask: 'the Yard Team' },
  S16: { title: 'Recycling collection', why: 'Greenbarrow Recycling collects waste from the yard.', ask: 'the Yard Team' },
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
    { purpose: 'COLLECTING', goods: 'STANDARD', reference: 'JOB-4471', depot: 'MAIN' },
  ] },
  { registration: 'QI74 HVF', vehicle: 'ARTIC', company: 'Harrow Vale Foods', minutesAgo: 62, entered: true, activities: [{ purpose: 'DELIVERING', goods: 'CHILLED', trailer: 'HV-0093' }] },
  { registration: 'QI21 KLG', vehicle: 'ARTIC', company: 'Kestrel Lane Logistics', minutesAgo: 71, entered: true, activities: [{ purpose: 'COLLECTING', goods: 'STANDARD', trailer: 'KL-340', reference: 'JOB-4466', depot: 'MAIN', reportingPoint: 'Door 7', adviceFrom: 'Transport Office' }] },
  { registration: 'QI72 GBR', vehicle: 'RIGID', company: 'Greenbarrow Recycling', minutesAgo: 104, entered: true, activities: [{ purpose: 'COLLECTING', goods: 'WASTE', trailer: 'RIGID', adviceFrom: 'Yard Team', adviceNote: 'Use RIGID in the trailer box for now.' }] },
];

const closed: [string, VehicleType, string, number, DemoVisit['activities'][number]][] = [
  ['QI24 KSA', 'ARTIC', 'Kestrel Lane Logistics', 41, { purpose: 'DELIVERING', goods: 'PACKING', trailer: 'KL-330' }],
  ['QI22 BRA', 'VAN', 'Bramble Couriers', 12, { purpose: 'COLLECTING', goods: 'PARCELS' }],
  ['QI23 NWB', 'ARTIC', 'Northwell Haulage', 68, { purpose: 'COLLECTING', goods: 'STANDARD', trailer: 'NW-2188', reference: '0045120', depot: 'MAIN', reportingPoint: 'Door 7', adviceFrom: 'Transport Office' }],
  ['QI70 HVC', 'ARTIC', 'Harrow Vale Foods', 47, { purpose: 'DELIVERING', goods: 'CHILLED', trailer: 'HV-0088' }],
  ['QI25 QFN', 'VAN', 'Quickfern Couriers', 9, { purpose: 'DELIVERING', goods: 'PARCELS', reference: 'PARCELS', depot: 'PARCEL DESK', adviceFrom: 'Parcel Desk', adviceNote: 'Book it the same way as Bramble today.' }],
  ['QI21 KSD', 'ARTIC', 'Kestrel Lane Logistics', 55, { purpose: 'DELIVERING', goods: 'STANDARD', trailer: 'KL-314', reportingPoint: 'Door 2', adviceFrom: 'Transport Office', acks: [0] }],
  ['QI72 WLW', 'VAN', 'Willowmere Nursery', 23, { purpose: 'COLLECTING', goods: 'PLANTS', acks: [0] }],
  ['QI73 PNE', 'ARTIC', 'Pinder Pallets', 36, { purpose: 'COLLECTING', goods: 'GREEN_PALLETS', trailer: 'PP-022', reportingPoint: 'Rear yard', adviceFrom: 'Yard Team', acks: [0] }],
  ['QI24 NWF', 'ARTIC', 'Northwell Haulage', 31, { purpose: 'DELIVERING', goods: 'CRATES', trailer: 'NW-2195' }],
];
/** Closed visits through today and the three days before, with gaps and stays that vary. */
const history: DemoVisit[] = [0, 1, 2, 3].flatMap((day) =>
  closed.map(([registration, vehicle, company, stay, activity], i) => {
    const minutesAgo = day * 1440 + 118 + i * 54 + ((i * 29 + day * 17) % 31);
    return { registration, vehicle, company, minutesAgo, entered: true, departedMinutesAgo: minutesAgo - stay - ((i * 7 + day * 5) % 13), activities: [activity] };
  }),
);

/* ---------- The yard, drawn on an 866 by 486 plan ---------- */
const IN: [number, number][] = [[96, 420], [96, 336]];
const doors: Place[] = Array.from({ length: 9 }, (_, i) => {
  const x = 186 + i * 62;
  return { name: `Door ${i + 1}`, x, y: 232, heading: 'S', route: [...IN, [x, 336], [x, 302]] };
});
const places: Place[] = [
  ...doors,
  { name: 'Parcel Desk', x: 746, y: 232, heading: 'S', route: [...IN, [746, 336], [746, 270]] },
  { name: 'Door 12', x: 782, y: 136, heading: 'E', route: [...IN, [822, 336], [822, 136], [816, 136]] },
  { name: 'Rear yard', x: 280, y: 50, heading: 'E', route: [[96, 420], [96, 50], [272, 50]] },
  { name: 'Recycling bay', x: 140, y: 50, heading: 'E', route: [[96, 420], [96, 50], [132, 50]] },
  { name: 'Front of Door 8', x: 575, y: 378, heading: 'E', route: [...IN, [540, 336], [540, 378], [567, 378]] },
];

export const SAMPLE_SITE: SiteContent = {
  siteName: 'Oakfield sample site',
  places,
  calls: { team: 'Yard Team', attempts: 3, waitSeconds: 20, fallback: { GREEN_PALLETS: 'Rear yard', GREY_PALLETS: 'Front of Door 8' } },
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
    DOOR_3: 'Door 3, chilled store',
    DOOR_5: 'Door 5',
    DOOR_12: 'Door 12',
    FRONT_DOOR_8: 'Front of Door 8',
    REAR_YARD: 'Rear yard',
    PARCEL_DESK: 'Parcel Desk, beside Door 9',
    RECYCLING_BAY: 'Recycling bay, yard',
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
  unverifiedNameNote: 'This name has been mentioned for garden collections but is not on the approved list. Check with the Transport Office.',
  questions: [
    { id: 'P1', text: 'Which job number formats are used, and where does the planned depot come from?' },
    { id: 'P2', text: 'Should the reference be the full trailer number or a shortened one?' },
    { id: 'P3', text: 'What goes in the trailer box when a van or rigid has no trailer, and which door takes standard deliveries?' },
    { id: 'P4', text: 'Which depot and door take garden plant deliveries?' },
    { id: 'P5', text: 'Which reference and depot should event equipment use?' },
    { id: 'P6', text: 'Which reference and depot should ordinary vans and Quickfern Couriers use?' },
    { id: 'P7', text: 'Which companies are approved for garden collections, and do they need a collection stamp?' },
    { id: 'P8', text: 'Which reference and depot apply to green pallet deliveries and to grey pallets?' },
  ],
  notices: {
    earlyArrival: 'If the lorry is early, call the Transport Office before turning it away.',
    stampMissing: 'No stamp: call the Transport Office and record their decision before the vehicle leaves.',
    exemptDepot: 'GARDEN',
    exemption: 'Garden collections may not need a stamp, but that has not been confirmed. Until it is, record a decision.',
    deliveryPaperwork: 'What paperwork a delivery needs on the way out has not been confirmed. Record what you saw.',
    emergencyExit: 'In an emergency, evacuation comes first. Let vehicles out and complete the record afterwards.',
  },
  guide: [
    { id: 'arrivals', title: 'Arrivals', lines: [
      'Book in every vehicle. Check the registration yourself rather than relying on what the driver says.',
      'Ask which company, what vehicle, whether they are collecting or delivering, and what the load is.',
      'If the vehicle is delivering and also collecting, make two entries. It unloads first, then reports for the collection.',
      'The depot is the booking code. The reporting point is where the driver goes. They are often different.',
      'Do not send a vehicle in until its route is confirmed.',
    ] },
    { id: 'collections', title: 'Collections', lines: [
      'Ask for the job number. If the driver has none, ask the Transport Office and do not make one up.',
      'The Transport Office gives the door for each standard collection.',
      'If the lorry is early, call the Transport Office before turning it away.',
    ] },
    { id: 'deliveries', title: 'Deliveries', lines: [
      'Deliveries use the trailer number as the reference. There is no separate job number.',
      'Returned crates are not packing materials. They go to the rear yard.',
    ] },
    { id: 'pallets', title: 'Pallets', lines: [
      'Always ask the colour and whether the driver is collecting or delivering. The company name alone does not tell you.',
      'Hold the driver at the gatehouse until the Yard Team answers, then record what they said.',
      'Call up to three times and give each call the full wait. After that, the officer can choose the fallback point.',
    ] },
    { id: 'departures', title: 'Departures and stamps', lines: [
      'Search for the registration, check it against the vehicle, and tick each entry that is finished.',
      'Collections need a stamp. If it is missing, call the Transport Office and record who decided and why.',
      'Waiting does not count as permission. Nothing is booked out on a timer.',
    ] },
    { id: 'printer', title: 'Printer or system failure', lines: [
      'If the pass does not print, the booking is still saved. Use a pre-printed form and record that you did.',
      'If the screen says Not saved, the record does not exist yet. Use the paper procedure and enter it later.',
    ] },
    { id: 'emergency', title: 'Emergency', lines: [
      'Follow your official site emergency procedure. This demo does not monitor alarms.',
      'Start the emergency here to stop vehicles entering. Let vehicles out without waiting for paperwork.',
      'An alarm that stops is not an all clear. Record who gave the all clear before entry opens again.',
    ] },
    { id: 'phrases', title: 'Useful phrases', lines: [
      '"Which company are you from?"',
      '"Are you collecting or delivering?"',
      '"Can I have your trailer number, please?"',
      '"Please wait while I confirm your door number."',
      '"Can I see your paperwork and collection stamp, please?"',
      '"That\'s all done. Thank you. Have a safe journey."',
    ] },
  ],
  demo: [...history, ...live],
};
