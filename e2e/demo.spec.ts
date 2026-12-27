import { expect, Page, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { readSheet } from 'read-excel-file/node';

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  // A fixed afternoon, so the dummy plan's collection times are the same on every run.
  await page.clock.install({ time: new Date('2026-12-27T13:40:00Z') });
  await page.goto('./');
  await page.getByLabel('Username').fill('Yusuf');
  await page.getByLabel('Password').fill('123');
  await page.getByRole('button', { name: 'Log in' }).click();
  // Whoever logs in finds the notices waiting on Home.
  await expect(page.getByRole('region', { name: 'Before you start' })).toBeVisible();
  await page.getByRole('button', { name: 'Got it' }).click();
  await expect(page.getByRole('heading', { name: /, Yusuf$/ })).toBeVisible();
});
test.afterEach(() => expect(errors).toEqual([]));

async function more(page: Page) {
  const button = page.getByRole('button', { name: 'More', exact: true });
  if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click();
}
async function tab(page: Page, name: string) {
  if (!['Home', 'Live bays', 'Daily plan', 'Register'].includes(name)) await more(page);
  await page.getByRole('navigation').getByRole('link', { name: new RegExp(`^${name}`) }).click();
  await expect(page.getByRole('button', { name: 'More', exact: true })).toHaveAttribute('aria-expanded', 'false');
}
async function viewAs(page: Page, role: 'OFFICER' | 'SUPERVISOR') {
  await more(page);
  await page.getByLabel('View as').selectOption(role);
}
async function logout(page: Page) {
  await more(page);
  await page.getByRole('button', { name: 'Log out' }).click();
}
const start = (page: Page, name: 'Sign in' | 'Sign out') => page.getByRole('group', { name: 'Vehicles' }).getByRole('link', { name }).click();
const load = (page: Page, doing: string, name: string) => page.getByRole('group', { name: `What are they ${doing}?` }).getByRole('radio', { name }).check();
async function vehicle(page: Page, reg: string, type: string, trailer = '') {
  await start(page, 'Sign in');
  await page.getByRole('combobox', { name: 'Registration', exact: true }).fill(reg);
  await page.getByLabel('I have looked at the vehicle').check();
  await page.getByRole('radio', { name: type }).check();
  if (trailer) await page.getByLabel('Trailer number').fill(trailer);
  await page.getByRole('button', { name: 'Next' }).click();
}
async function parcelsVan(page: Page, reg: string) {
  await vehicle(page, reg, 'Van');
  await page.getByLabel('Company').fill('Bramble Couriers');
  await page.getByRole('radio', { name: 'Collecting' }).check();
  await load(page, 'collecting', 'Parcels');
  await page.getByRole('button', { name: 'Next' }).click();
}

test('wrong password is refused and pages need a login', async ({ page }) => {
  await logout(page);
  await page.goto('./#/traffic');
  await page.getByLabel('Username').fill('Yusuf');
  await page.getByLabel('Password').fill('1234');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('alert')).toContainText('not right');
});

test('opens with dummy records, a yard plan and who it is for', async ({ page }) => {
  await expect(page.getByText('only for Yusuf')).toHaveCount(0);
  await expect(page.getByText('Demo product. No data in it is real')).toBeVisible();
  await page.getByRole('link', { name: 'Bay 18, in use by QI23 NWH' }).click();
  await expect(page.getByRole('heading', { name: 'QI23 NWH' })).toBeVisible();
  await tab(page, 'Register');
  await expect(page.getByText('51 entries')).toBeVisible();
  await page.getByLabel('Search').fill('QI23 NWB');
  await expect(page.getByText('4 entries')).toBeVisible();
  await page.getByRole('button', { name: 'Today' }).click();
  await expect(page.getByText('1 entry')).toBeVisible();
});

test('a van on a fixed route signs in, enters, gets a pass and leaves', async ({ page }) => {
  await parcelsVan(page, 'qi20 tst');
  await expect(page.getByLabel('Reference')).toHaveValue('PARCELS');
  await expect(page.getByLabel('Trailer')).toHaveValue('VAN');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Save booking' }).click();
  await page.getByRole('button', { name: 'Confirm vehicle entered' }).click();
  await expect(page.getByText('On site', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Gate pass' }).click();
  await expect(page.getByText('Not a valid pass')).toBeVisible();
  await page.getByRole('button', { name: 'Printer is not working' }).click();
  await page.getByRole('button', { name: 'No, I used a manual form' }).click();
  await page.getByRole('link', { name: 'Back to visit' }).click();
  await page.getByRole('main').getByRole('link', { name: 'Sign out' }).click();
  await page.getByLabel('I have checked this registration').check();
  await expect(page.getByRole('heading', { name: 'Take back 1 gate pass' })).toBeVisible();
  await page.getByRole('radio', { name: 'Got it' }).check();
  await page.getByRole('radio', { name: 'No, missing' }).check();
  const leave = page.getByRole('button', { name: 'Confirm vehicle has left' });
  await expect(leave).toBeDisabled();
  await page.getByLabel('Who decided').fill('Dispatch');
  await page.getByLabel('What they said').fill('Fine to go');
  await page.getByRole('button', { name: 'Record: may leave' }).click();
  await leave.click();
  await expect(page.getByRole('heading', { name: 'QI20 TST has left' })).toBeVisible();
  await page.getByRole('link', { name: 'See the record' }).click();
  await page.reload();
  await expect(page.getByText('Departed')).toBeVisible();
});

test('a delivery and collection make two entries, and unknown values stay open', async ({ page }) => {
  await vehicle(page, 'qi20 two', 'Artic', 'T-77');
  await page.getByLabel('Company').fill('Northwell Haulage');
  await page.getByRole('radio', { name: 'Both' }).check();
  await load(page, 'delivering', 'Buckets');
  await load(page, 'collecting', 'Standard load');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByLabel('Reference').first()).toHaveValue('T-77');
  await expect(page.getByText('Keep the driver here. Route not confirmed yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Save, awaiting confirmation' }).click();
  await page.getByRole('button', { name: 'Complete details' }).click();
  await page.getByLabel('Reference').fill('0099');
  await page.getByLabel('Depot').fill('MAIN');
  await page.getByLabel('Reporting point').fill('Bay 7');
  await page.getByLabel('Who answered').fill('Dispatch');
  await page.getByRole('button', { name: 'Save details' }).click();
  await expect(page.getByRole('button', { name: 'Complete details' })).toHaveCount(0);
  await expect(page.getByText('0099')).toBeVisible();
});

test('the fallback route appears only after three timed calls go unanswered', async ({ page }) => {
  await vehicle(page, 'qi20 pal', 'Artic', 'P-1');
  await page.getByLabel('Company').fill('Pinder Pallets');
  await page.getByRole('radio', { name: 'Collecting' }).check();
  await load(page, 'collecting', 'Blue pallets');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel(/Check the pallets are blue/).check();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Save, awaiting confirmation' }).click();
  for (const n of [1, 2, 3]) {
    await expect(page.getByRole('button', { name: /Send to Holding area/ })).toHaveCount(0);
    await page.getByRole('button', { name: `I have made radio call ${n}` }).click();
    await expect(page.getByRole('button', { name: 'No answer' })).toBeDisabled();
    await page.clock.fastForward(21_000);
    await page.getByRole('button', { name: 'No answer' }).click();
  }
  await page.getByRole('button', { name: 'Send to Holding area' }).click();
  await expect(page.getByText('Booked', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm vehicle entered' })).toBeEnabled();
});

test('an emergency stops entry until a named person gives the all clear', async ({ page }) => {
  await parcelsVan(page, 'qi20 emg');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Save booking' }).click();
  await expect(page).toHaveURL(/visit\//);
  const visit = page.url();
  await page.getByRole('link', { name: 'Emergency' }).click();
  page.on('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Start emergency' }).click();
  await expect(page.getByText(/No vehicles may enter/)).toBeVisible();
  await page.goto(visit);
  await expect(page.getByRole('button', { name: 'Confirm vehicle entered' })).toBeDisabled();
  await page.getByRole('link', { name: /Open the emergency log/ }).click();
  await page.getByRole('button', { name: 'The alarm has stopped' }).click();
  await expect(page.getByText(/No vehicles may enter/)).toBeVisible();
  await page.getByLabel('Who gave the all clear').fill('Site manager');
  await page.getByRole('button', { name: 'Record all clear' }).click();
  await expect(page.getByText(/No vehicles may enter/)).toHaveCount(0);
});

test('a job reference is checked against the daily plan, on its own and inside Sign in', async ({ page }) => {
  await tab(page, 'Daily plan');
  const reference = page.getByLabel('Check a job reference');
  await reference.fill('45121');
  await expect(page.getByText("On today's plan. Due in 50 min.")).toBeVisible();
  for (const drop of ['Wexley RDC', 'Stanmoor RDC', 'Hollin Green RDC']) await expect(page.getByRole('cell', { name: drop, exact: true })).toBeVisible();
  await reference.fill('99999');
  await expect(page.getByText('99999 is not on any uploaded plan.')).toBeVisible();
  await reference.fill('0045114');
  await expect(page.getByText('On the plan for Sat 26 Dec, not today.')).toBeVisible();

  await reference.fill('4467');
  await page.getByRole('link', { name: 'Sign in this collection' }).click();
  await page.getByRole('combobox', { name: 'Registration', exact: true }).fill('qi25 klt');
  await page.getByLabel('I have looked at the vehicle').check();
  await page.getByRole('radio', { name: 'Artic' }).check();
  await page.getByLabel('Trailer number').fill('KL-31');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByLabel('Company')).toHaveValue('Kestrel Lane Logistics');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByLabel('Reference')).toHaveValue('4467');
  const check = page.getByRole('status').filter({ hasText: 'plan' });
  await expect(check).toContainText("On today's plan. Kestrel Lane Logistics, collect 15:00, 26 pallets, 2 drops: Kirkby Vale and Kirkby Vale North.");
  await expect(check).toContainText('Do not send the lorry away. Phone Dispatch first.');
  await expect(page.getByText('Fridges on before entry')).toBeVisible();
  await page.getByRole('button', { name: 'Use Kirkby Vale, Kirkby Vale North as the depot' }).click();
  await expect(page.getByLabel('Depot')).toHaveValue('Kirkby Vale, Kirkby Vale North');
  await page.getByLabel('Reference').fill('4466');
  await expect(check).toContainText('Already used. QI21 KLG was signed in with this reference');
  await page.getByLabel('Reference').fill('777');
  await expect(check).toContainText("Not on today's plan.");
});

test('a plan is uploaded from Excel, from CSV and from pasted rows, and nothing is saved until Save', async ({ page }) => {
  await tab(page, 'Daily plan');
  await expect(page.getByText('12 planned')).toBeVisible();
  await page.getByRole('button', { name: 'Upload a plan' }).click();

  // Excel: real date and time cells, and merged cells where one lorry has two drops.
  await page.getByLabel('Plan file').setInputFiles('e2e/fixtures/sample-depot-day-sheet.xlsx');
  await expect(page.getByText('Depot day sheet read from sample-depot-day-sheet.xlsx. 2 loads and 3 delivery points found.')).toBeVisible();
  await expect(page.getByRole('row', { name: /^4480 20:00 Sun 27 Dec Thornwick, Wexley 26$/ })).toBeVisible();
  await expect(page.getByLabel('Which haulier is this plan from?')).toHaveValue('Kestrel Lane Logistics');
  await expect(page.getByText('This replaces the plan for Kestrel Lane Logistics')).toBeVisible();
  await expect(page.getByText('12 planned')).toBeVisible();
  await page.getByRole('button', { name: 'Save plan' }).click();
  await expect(page.getByText('9 planned')).toBeVisible();
  await page.getByLabel('Check a job reference').fill('4480');
  await expect(page.getByRole('cell', { name: 'Head Board', exact: true })).toBeVisible();

  // CSV: the sample the page offers goes back in unchanged.
  await page.getByRole('button', { name: 'Upload a plan' }).click();
  const file = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Sample load sheet' }).click();
  const sample = await file;
  await page.getByLabel('Plan file').setInputFiles({ name: sample.suggestedFilename(), mimeType: 'text/csv', buffer: readFileSync(await sample.path()) });
  await expect(page.getByText(/^Load sheet read from .+\. 7 loads and 10 delivery points found\.$/)).toBeVisible();

  // Pasted rows: a row that cannot be read is reported and left out.
  await page.getByRole('button', { name: 'Or paste rows copied from Excel' }).click();
  await page.getByLabel('Pasted rows, headings included').fill('Load ID\tCollection Time\tDelivery Point\tPallets\n0045140\t18:00\tThornwick\t12\n0045140\t18:00\tWexley\t8\n\t20:00\tPenmarsh\t4');
  await page.getByRole('button', { name: 'Read these rows' }).click();
  await expect(page.getByText('1 load and 2 delivery points found.')).toBeVisible();
  await expect(page.getByText('Row 4 (Penmarsh) has no Load ID, so it was left out.')).toBeVisible();
  await page.getByLabel('Pasted rows, headings included').fill('Name\tAge\nA\t1');
  await page.getByRole('button', { name: 'Read these rows' }).click();
  await expect(page.getByRole('alert')).toContainText('No heading row was found.');
  await expect(page.getByRole('alert')).toContainText('Nothing was saved.');
});

test('whoever comes on duty finds the notices on Home, and they stay there', async ({ page }) => {
  const board = page.getByRole('region', { name: 'Notices for whoever is on duty' });
  for (const title of ['Sign in every vehicle', 'Drivers use the gatehouse toilet', 'QI19 RVX needs authorisation', 'Fridges on before entry', 'Do not send early lorries away']) {
    await expect(board.getByText(title)).toBeVisible();
  }
  const before = page.getByRole('region', { name: 'Before you start' });
  await page.reload();
  await expect(board).toBeVisible();
  await expect(before).toHaveCount(0);
  await logout(page);
  await page.getByLabel('Username').fill('Yusuf');
  await page.getByLabel('Password').fill('123');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(before).toContainText('Every vehicle that comes on site is signed in');
  await page.getByRole('button', { name: 'Got it' }).click();
  await expect(before).toHaveCount(0);
  await tab(page, 'Audit');
  await expect(page.getByText('Yusuf was shown the 5 notices at the start of the shift').first()).toBeVisible();
});

test('a vehicle with a notice is signed in, and held until someone is recorded as authorising it', async ({ page }) => {
  await start(page, 'Sign in');
  await page.getByRole('combobox', { name: 'Registration', exact: true }).fill('qi19rvx');
  await expect(page.getByRole('alert')).toContainText('Stop. There is a notice about QI19 RVX.');
  await expect(page.getByRole('alert')).toContainText('Only the Site Manager or the Dispatch Manager can authorise it.');
  await parcelsVan(page, 'qi19 rvx');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('Not authorised yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Save booking' }).click();
  await expect(page).toHaveURL(/visit\//);
  const enter = page.getByRole('button', { name: 'Confirm vehicle entered' });
  await expect(enter).toBeDisabled();
  await expect(page.getByText('Keep QI19 RVX at the gate. It is not authorised to enter.')).toBeVisible();
  await page.getByRole('button', { name: 'Record authorisation' }).click();
  await expect(page.getByRole('alert')).toContainText('Enter who authorised the vehicle.');
  await page.getByLabel('Who authorised it?').fill('Site Manager, by phone');
  await page.getByRole('button', { name: 'Record authorisation' }).click();
  await expect(page.getByText('Entry for QI19 RVX authorised by Site Manager, by phone, as told to Yusuf')).toBeVisible();
  await enter.click();
  await expect(page.getByText('On site', { exact: true })).toBeVisible();
});

test('a supervisor posts a notice and takes it down, and an officer cannot', async ({ page }) => {
  await tab(page, 'Notices');
  await page.getByLabel('Heading').fill('Barrier sticks in the cold');
  await page.getByLabel('What to do').fill('Lift it by hand and tell Facilities.');
  await page.getByLabel('Repeat it beside every collection in Sign in').check();
  await page.getByRole('button', { name: 'Post notice' }).click();
  const posted = page.getByRole('article').filter({ hasText: 'Barrier sticks in the cold' });
  await expect(posted).toContainText('Repeated beside every collection');
  await expect(posted).toContainText('Posted by Yusuf');

  await page.getByLabel('It is about one vehicle').check();
  await page.getByLabel('Heading').fill('QI18 ZZT needs authorisation');
  await page.getByLabel('What to do').fill('Keep it at the gate.');
  await page.getByLabel('Registration').fill('qi18 zzt');
  await page.getByRole('button', { name: 'Post notice' }).click();
  await expect(page.getByRole('alert')).toContainText('Say who can authorise this vehicle.');
  await page.getByLabel('Who can authorise it').fill('the Site Manager');
  await page.getByRole('button', { name: 'Post notice' }).click();
  await start(page, 'Sign in');
  await page.getByRole('combobox', { name: 'Registration', exact: true }).fill('QI18 ZZT');
  await expect(page.getByRole('alert')).toContainText('Only the Site Manager can authorise it.');

  await tab(page, 'Notices');
  await viewAs(page, 'OFFICER');
  await expect(page.getByRole('button', { name: 'Post notice' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Take down' })).toHaveCount(0);
  await viewAs(page, 'SUPERVISOR');
  page.on('dialog', (d) => d.accept());
  await posted.getByRole('button', { name: 'Take down' }).click();
  await expect(posted).toHaveCount(0);
});

test('the bay guide says where each load reports and never guesses', async ({ page }) => {
  await tab(page, 'Bay guide');
  await expect(page.getByRole('button', { name: /^Buckets/ })).toContainText('Bay 18');
  await expect(page.getByRole('complementary', { name: 'On the yard plan' })).toContainText('Send to Bay 42');
  await page.getByRole('button', { name: /^Fresh flower delivery/ }).click();
  await expect(page.getByRole('complementary', { name: 'On the yard plan' })).toContainText('Send to Bay 42, round the back');
  await page.getByRole('button', { name: /^Blue pallet collection/ }).click();
  const where = page.getByRole('complementary', { name: 'On the yard plan' });
  await expect(where).toContainText('Keep the driver here. Radio the Yardman');
  await expect(where).toContainText('The dotted line is the fallback only. Use it after 3 unanswered radio calls, never before.');
  await expect(where).toContainText('It will be Bay 24 or Bay 10.');
  await page.getByLabel('What is on the lorry?').fill('parcel');
  await expect(page.getByRole('button', { name: /Couriers/ })).toHaveCount(2);
  await page.getByRole('button', { name: 'Collecting', exact: true }).click();
  await expect(page.getByRole('button', { name: /Couriers/ })).toHaveCount(1);
  await page.getByLabel('What is on the lorry?').fill('zzz');
  await expect(page.getByText('Nothing in the guide matches.')).toBeVisible();
});

test('an officer cannot export or see the audit trail', async ({ page }) => {
  await tab(page, 'Register');
  const file = page.waitForEvent('download');
  await page.getByRole('button', { name: 'CSV' }).click();
  expect((await file).suggestedFilename()).toContain('demo-traffic');
  await viewAs(page, 'OFFICER');
  await expect(page.getByRole('button', { name: 'CSV' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Audit' })).toHaveCount(0);
});

test('a blocked save says Not saved', async ({ page }) => {
  await parcelsVan(page, 'qi20 blk');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.evaluate(() => (Storage.prototype.setItem = () => { throw new Error('full'); }));
  await page.getByRole('button', { name: 'Save booking' }).click();
  await expect(page.getByRole('alert')).toContainText('Not saved');
});

test('no page scrolls sideways on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const pages = { '': /, Yusuf$/, 'book-in': 'Sign in a vehicle', 'book-out': 'Sign out a vehicle', yard: 'Live bays', records: 'Excel and PDF', plan: 'Daily plan', bays: 'Bay guide', notices: 'Notices', traffic: 'Register', rulebook: 'Rulebook', shift: /./, emergency: /./, audit: /./ };
  for (const [path, heading] of Object.entries(pages)) {
    await page.goto(`./#/${path}`);
    // Wait for the page that was asked for, so the one before it is not measured twice.
    await expect(page).toHaveURL(new RegExp(`#/${path}$`));
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(over, path).toBeLessThanOrEqual(0);
  }
});

const desk = (page: Page) => page.getByRole('complementary', { name: 'Allocate a bay' });
const bayTile = (page: Page, name: string) => page.getByRole('region', { name: 'Every bay' }).getByRole('button', { name: new RegExp(`^${name}\\b`) });

test('a bay is allocated on the plan, moved and freed, and another window follows', async ({ page, context }) => {
  await tab(page, 'Live bays');
  const other = await context.newPage();
  await other.addInitScript(() => sessionStorage.setItem('gatehouse-assist-session', 'SUPERVISOR'));
  await other.addInitScript(() => sessionStorage.setItem('gatehouse-assist-notices', '1'));
  await other.goto('./#/yard');
  await expect(bayTile(other, 'Bay 6')).toContainText('Free');
  // The browser slows a window that is behind another, so bring the working one forward.
  await page.bringToFront();

  await page.getByRole('button', { name: 'Bay 6, free' }).click();
  await desk(page).getByRole('button', { name: /QI24 TDW/ }).click();
  await page.getByRole('button', { name: 'Allocate Bay 6' }).click();
  await expect(desk(page).getByRole('alert')).toContainText('Enter who gave the bay.');
  await desk(page).getByRole('button', { name: 'Goods In' }).click();
  await page.getByRole('button', { name: 'Allocate Bay 6' }).click();
  await expect(bayTile(page, 'Bay 6')).toContainText('AllocatedQI24 TDW');
  await expect(bayTile(other, 'Bay 6')).toContainText('AllocatedQI24 TDW');

  await desk(page).getByRole('button', { name: 'Take the bay back' }).click();
  await desk(page).getByLabel('Why is the bay being taken back?').fill('Changed their mind');
  await desk(page).getByRole('button', { name: 'Take back Bay 6' }).click();
  await expect(bayTile(page, 'Bay 6')).toContainText('Free');
  await desk(page).getByRole('button', { name: 'Close' }).click();

  // A vehicle that is in a bay drives to the next one on the plan.
  await page.getByRole('link', { name: /^QI21 KLG, .*Sent to Bay 7/ }).click();
  await desk(page).getByLabel('Move it to').selectOption('Bay 8');
  await desk(page).getByRole('button', { name: 'Dispatch' }).click();
  await desk(page).getByLabel('Why is it moving?').fill('Bay 7 shutter stuck');
  const lorry = page.locator('.live .vehicle', { hasText: 'QI21 KLG' }).locator('.body-of');
  const before = await lorry.getAttribute('transform');
  await page.getByRole('button', { name: 'Move to Bay 8' }).click();
  await page.waitForTimeout(500);
  const during = await lorry.getAttribute('transform');
  expect(during).not.toBe(before);
  expect(during).not.toBe('translate(503 346) rotate(90)');
  await expect(lorry).toHaveAttribute('transform', 'translate(503 346) rotate(90)', { timeout: 8000 });
  await expect(bayTile(other, 'Bay 8')).toContainText('In useQI21 KLG');

  await bayTile(page, 'Bay 8').click();
  await desk(page).getByRole('button', { name: 'Free this bay' }).click();
  await desk(page).getByRole('button', { name: 'Yardman' }).click();
  await page.getByRole('button', { name: 'Move to Holding area' }).click();
  await expect(bayTile(page, 'Bay 8')).toContainText('Free');
  await expect(bayTile(page, 'Holding area')).toContainText('QI21 KLG');
  await other.close();
});

test('two vehicles for one bay are stopped, and flagged if a person decides to share', async ({ page }) => {
  await tab(page, 'Live bays');
  await desk(page).getByRole('button', { name: /QI24 TDW/ }).click();
  await desk(page).getByLabel('Send it to').selectOption('Bay 14');
  await expect(desk(page).getByRole('alert')).toContainText('Bay 14 is in use by QI74 HVP.');
  await desk(page).getByRole('button', { name: 'Goods In' }).click();
  await page.getByRole('button', { name: 'Allocate Bay 14' }).click();
  await expect(desk(page)).toContainText('Choose another bay, or say why both are going to it.');
  await desk(page).getByLabel('Why are both going there?').fill('First one leaves in five minutes');
  await page.getByRole('button', { name: 'Allocate Bay 14' }).click();
  await expect(bayTile(page, 'Bay 14')).toContainText('Two vehicles');
  await tab(page, 'Home');
  await expect(page.getByText('Bay 14 has been given to QI74 HVP and QI24 TDW.')).toBeVisible();
});

test('Home offers the vehicles on site before anything is typed, and narrows with each letter', async ({ page }) => {
  const box = page.getByLabel('Registration leaving');
  const offers = page.getByRole('region', { name: 'Leaving' }).getByRole('option');
  await expect(offers).toHaveCount(4);
  await expect(offers.first()).toContainText('QI72 GBR');
  await box.fill('kes');
  await expect(offers).toHaveCount(1);
  await expect(offers).toContainText('Kestrel Lane Logistics');
  // A mouse left resting on the list does not change what Enter would pick.
  await box.fill('');
  await offers.nth(1).hover();
  await box.fill('ha');
  await expect(offers).toHaveCount(2);
  await expect(offers.first()).toHaveAttribute('aria-selected', 'true');
  await box.fill('bay 14');
  await expect(offers.first()).toContainText('QI74 HVP');
  await box.fill('zzz');
  await expect(page.getByText('No vehicle on site matches.')).toBeVisible();
  await box.fill('');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(offers.nth(1)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('I have checked this registration')).toBeVisible();
  await expect(page.getByRole('main')).toContainText('QI26 STC');
});

test('Sign in starts from a new plate, a load that is due, or a vehicle seen before', async ({ page }) => {
  const box = page.getByLabel('Registration arriving');
  const offers = page.getByRole('region', { name: 'Arriving' }).getByRole('option');
  await box.fill('qi20 dsh');
  await expect(page.getByText('Not seen before.')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('combobox', { name: 'Registration', exact: true })).toHaveValue('QI20 DSH');

  await tab(page, 'Home');
  await offers.filter({ hasText: '4467' }).click();
  await expect(page.getByText('Reference 4467 for Kestrel Lane Logistics is filled in')).toBeVisible();

  await tab(page, 'Home');
  await box.fill('qi23 nwb');
  await offers.filter({ hasText: 'QI23 NWB' }).click();
  await expect(page.getByText('Filled in from its last visit')).toBeVisible();
  // It still has to be looked at.
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByRole('alert')).toContainText('tick the box to confirm its registration');
  await page.getByLabel('I have looked at the vehicle').check();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByLabel('Company')).toHaveValue('Northwell Haulage');
});

test('a vehicle that is still here can be edited, and is locked once it is signed out', async ({ page }) => {
  await tab(page, 'Register');
  await page.getByRole('link', { name: 'Edit QI74 HVP' }).first().click();
  const edit = page.getByRole('form', { name: 'Edit QI74 HVP' });
  await edit.getByLabel('Registration').fill('qi74 hvx');
  await edit.getByLabel('Company').fill('Stonebeck Transport');
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('alert')).toContainText('Say why it is being changed.');
  await edit.getByRole('button', { name: 'Typed wrong' }).click();
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('heading', { name: 'QI74 HVX' })).toBeVisible();
  await expect(page.getByText(/Registration changed from QI74 HVP to QI74 HVX/)).toBeVisible();

  await page.getByRole('main').getByRole('link', { name: 'Sign out' }).click();
  await page.getByLabel('I have checked this registration').check();
  await page.getByRole('radio', { name: 'Got it' }).check();
  await page.getByRole('radio', { name: 'Yes, seen' }).check();
  await page.getByRole('button', { name: 'Confirm vehicle has left' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'has left' })).toContainText('Bay 14 is free again');
  await page.getByRole('link', { name: 'See the record' }).click();
  await expect(page.getByText('This record is locked.')).toBeVisible();
  await expect(page.getByRole('main').getByRole('button', { name: /Edit|Add an entry/ })).toHaveCount(0);
  await page.goto(page.url() + '?edit=1');
  await expect(page.getByRole('form')).toHaveCount(0);
  await tab(page, 'Register');
  await expect(page.getByRole('link', { name: 'Edit QI74 HVX' })).toHaveCount(0);
});

test('a lorry with two jobs unloads first, is sent on when empty, and one sign out takes back both passes', async ({ page }) => {
  await page.getByRole('link', { name: 'Is it empty?' }).click();
  await expect(page.getByRole('heading', { name: 'Unloading at Bay 18' })).toBeVisible();
  await expect(page.getByText(/Go to Bay 18 and unload the Q boxes/)).toBeVisible();
  await page.getByRole('button', { name: 'It is empty, send it to Bay 23' }).click();
  await expect(page.getByRole('heading', { name: 'Collecting at Bay 23' })).toBeVisible();
  await page.getByRole('link', { name: 'Sign out both jobs' }).click();

  const passes = page.getByRole('region', { name: 'Take back 2 gate passes: delivery and collection' });
  const leave = page.getByRole('button', { name: 'Confirm vehicle has left' });
  await expect(page.getByText('Take back the gate passes, or say what is missing: delivery and collection.')).toBeVisible();
  await page.getByLabel('I have checked this registration').check();
  for (const seen of await page.getByRole('radio', { name: 'Yes, seen' }).all()) await seen.check();
  await passes.getByRole('radio', { name: 'Got it' }).first().check();
  await expect(passes.getByText('1 of 2 back')).toBeVisible();
  await expect(leave).toBeDisabled();
  await passes.getByRole('radio', { name: 'Missing' }).last().check();
  await expect(leave).toBeDisabled();
  const decision = page.getByRole('group', { name: 'Missing collection pass' });
  await decision.getByLabel('Who decided').fill('Dispatch');
  await decision.getByLabel('What they said').fill('Let it go');
  await decision.getByRole('button', { name: 'Record: may leave' }).click();
  await leave.click();
  await expect(page.getByText(/Both jobs signed out/)).toBeVisible();
  await page.getByRole('link', { name: 'See the record' }).click();
  await expect(page.getByText('Completed', { exact: true })).toHaveCount(2);
  await expect(page.getByText(/1 of 2 gate passes back. Missing: collection/)).toBeVisible();
});

test('a job that was never started has to be answered for, and a mistyped plate is still found', async ({ page }) => {
  await start(page, 'Sign out');
  await page.getByRole('combobox', { name: 'Registration', exact: true }).fill('QI23 NVH');
  await expect(page.getByText(/No exact match/)).toBeVisible();
  await page.getByRole('option', { name: /QI23 NWH/ }).click();
  await expect(page.getByText('Not shown as collected.')).toBeVisible();
  await expect(page.getByText('Collection: Say whether it was done.')).toBeVisible();
});

test('Home confirms an entry in one press, but never for a vehicle that has no bay', async ({ page }) => {
  const next = page.getByRole('region', { name: 'Do next' });
  await expect(next.getByRole('button', { name: /^Confirm entry/ })).toHaveCount(1);
  await next.getByRole('button', { name: 'Confirm entry for QI25 KSL' }).click();
  await expect(page.getByText('QI25 KSL is in, going to Bay 1')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Bay 1, in use by QI25 KSL' })).toBeVisible();
});

test('the register downloads as an Excel file with the rows on screen', async ({ page }) => {
  await tab(page, 'Register');
  await page.getByLabel('Search').fill('QI23 NWB');
  await expect(page.getByText('4 entries')).toBeVisible();
  const file = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download Excel' }).click();
  const got = await file;
  expect(got.suggestedFilename()).toBe('gatehouse-register-2026-12-27.xlsx');
  const rows = await readSheet(readFileSync(await got.path()));
  expect(rows).toHaveLength(5);
  expect(rows[1]).toContain('QI23 NWB');
});

test('instructions pass to the next officer at login and stay until done', async ({ page }) => {
  await tab(page, 'Handover');
  await page.getByLabel('What should they do?').fill('Ring Dispatch at 20:30');
  await page.getByLabel('Is it about a vehicle?').selectOption({ label: 'QI21 KLG, Kestrel Lane Logistics' });
  await page.getByLabel('Important').check();
  await page.getByRole('button', { name: 'Add instruction' }).click();
  await page.getByLabel('Who is taking over').fill('Night officer');
  await page.getByRole('button', { name: 'Hand over' }).click();
  await logout(page);
  await page.getByLabel('Username').fill('Yusuf');
  await page.getByLabel('Password').fill('123');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('region', { name: 'Before you start' })).toContainText('Ring Dispatch at 20:30');
  await page.getByRole('button', { name: 'Got it' }).click();
  const left = page.getByRole('region', { name: 'Left for you by the last shift' });
  await expect(left).toContainText('Ring Dispatch at 20:30');
  await left.getByRole('button', { name: 'Mark done: Ring Dispatch at 20:30' }).click();
  await expect(left).not.toContainText('Ring Dispatch at 20:30');
});

test('quick tips open on any screen at the right topic', async ({ page }) => {
  await start(page, 'Sign out');
  await page.getByRole('button', { name: 'Quick tips' }).click();
  const tips = page.getByRole('dialog', { name: 'Quick tips' });
  await expect(tips).toContainText('See the stamp before they go');
  await tips.getByRole('button', { name: 'Emergency' }).click();
  await expect(tips).toContainText('Quiet is not all clear');
  await tips.getByRole('button', { name: 'Close' }).click();
  await tab(page, 'Rulebook');
  await page.getByLabel('Search').fill('printer down');
  await expect(page.getByRole('region', { name: 'Quick tips' })).toContainText('The booking is still saved.');
});

test('a linked Excel file is written again after each change, and a day exports to Excel and PDF', async ({ page }) => {
  // The save window belongs to the computer, so the test hands back a file in the browser's own private folder.
  await page.evaluate(() => {
    (window as any).showSaveFilePicker = async () => (await navigator.storage.getDirectory()).getFileHandle('register.xlsx', { create: true });
  });
  const cells = async () => {
    const bytes = await page.evaluate(async () => {
      const f = await (await (await navigator.storage.getDirectory()).getFileHandle('register.xlsx')).getFile();
      return [...new Uint8Array(await f.arrayBuffer())];
    });
    return readSheet(Buffer.from(bytes));
  };
  await tab(page, 'Excel and PDF');
  await page.getByRole('button', { name: 'Choose where to save it' }).click();
  await expect(page.getByText(/Last saved/)).toBeVisible();
  const first = await cells();
  expect(first[0]).toEqual(['Date', 'Haulier', 'Reference', 'Depot', 'Registration', 'Trailer number', 'Time in', 'Time out', 'Collecting or delivering']);
  expect(first).toHaveLength(52);
  expect(first[1][0]).toBeInstanceOf(Date);

  await tab(page, 'Live bays');
  await parcelsVan(page, 'qi20 xls');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Save booking' }).click();
  await expect.poll(async () => (await cells()).flat().includes('QI20 XLS'), { timeout: 8000 }).toBe(true);

  await tab(page, 'Excel and PDF');
  for (const [button, ending, magic] of [['Excel', 'xlsx', 'PK'], ['PDF', 'pdf', '%PDF']]) {
    const file = page.waitForEvent('download');
    await page.getByRole('button', { name: button, exact: true }).click();
    const got = await file;
    expect(got.suggestedFilename()).toBe(`gatehouse-2026-12-27.${ending}`);
    expect(readFileSync(await got.path()).toString('latin1').startsWith(magic)).toBe(true);
  }
  await viewAs(page, 'OFFICER');
  await expect(page.getByRole('button', { name: 'PDF', exact: true })).toBeDisabled();
});

test.describe('without the offline copy', () => {
  // The test can only fail a request that the page makes itself.
  test.use({ serviceWorkers: 'block' });
  test('a screen that fails to load is opened again by itself', async ({ page }) => {
    let failed = 0;
    // Only the first request for a new script fails, as it does when a newer version has replaced it.
    await page.route(/chunk-.*\.js$/, (route) => (failed++ ? route.continue() : route.abort()));
    await tab(page, 'Register');
    await expect(page.getByRole('heading', { name: 'Register' })).toBeVisible();
    expect(failed).toBeGreaterThan(1);
    errors.length = 0;
  });
});

test('the words say to phone Dispatch and Goods In, and to radio only the Yardman', async ({ page }) => {
  await page.goto('./#/book-in');
  await page.getByLabel('Registration', { exact: true }).fill('QI26 PHN');
  await page.getByLabel('I have looked at the vehicle').check();
  await page.getByRole('radio', { name: 'Artic' }).check();
  await page.getByLabel('Trailer number').fill('T-1');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel('Company').fill('Northwell Haulage');
  const help = page.getByRole('complementary', { name: 'What to do' });
  for (const [way, load, who, words] of [
    ['Collecting', 'Standard load', 'Phone Dispatch', "Hello, it's the gatehouse. I have a collection"],
    ['Delivering', 'Standard load', 'Phone Goods In', "Hello, it's the gatehouse. I have a delivery"],
    ['Delivering', 'Blue pallets', 'Radio the Yardman', 'Gatehouse to Yardman'],
  ]) {
    await page.getByRole('radio', { name: way }).check();
    await page.getByRole('radio', { name: load }).check();
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(help).toContainText(who);
    await expect(help).toContainText(words);
    if (who.startsWith('Phone')) await expect(page.locator('main')).not.toContainText(/radio/i);
    await page.getByRole('button', { name: 'Back' }).click();
  }
});
