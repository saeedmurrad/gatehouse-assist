import { expect, Page, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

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
  // Whoever logs in is shown the notices first.
  await expect(page.getByRole('dialog', { name: 'Notices for whoever is on duty' })).toBeVisible();
  await page.getByRole('button', { name: 'Got it' }).click();
  await expect(page.getByRole('heading', { name: /, Yusuf$/ })).toBeVisible();
});
test.afterEach(() => expect(errors).toEqual([]));

const tab = (page: Page, name: string) => page.getByRole('navigation').getByRole('link', { name: new RegExp(`^${name}`) }).click();
const load = (page: Page, doing: string, name: string) => page.getByRole('group', { name: `What are they ${doing}?` }).getByRole('radio', { name }).check();
async function vehicle(page: Page, reg: string, type: string, trailer = '') {
  await tab(page, 'Book in');
  await page.getByRole('textbox', { name: 'Registration' }).fill(reg);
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
  await page.getByRole('button', { name: 'Log out' }).click();
  await page.goto('./#/traffic');
  await page.getByLabel('Username').fill('Yusuf');
  await page.getByLabel('Password').fill('1234');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('alert')).toContainText('not right');
});

test('opens with dummy records, a yard plan and who it is for', async ({ page }) => {
  await expect(page.getByText('This demo is only for Yusuf.')).toBeVisible();
  await page.getByRole('link', { name: /^QI23 NWH, Northwell Haulage, Sent to Rear yard/ }).click();
  await expect(page.getByRole('heading', { name: 'QI23 NWH' })).toBeVisible();
  await tab(page, 'Traffic');
  await expect(page.getByText('46 entries')).toBeVisible();
  await page.getByLabel('Search').fill('QI23 NWB');
  await expect(page.getByText('4 entries')).toBeVisible();
  await page.getByRole('button', { name: 'Today' }).click();
  await expect(page.getByText('1 entry')).toBeVisible();
});

test('a van on a fixed route books in, enters, gets a pass and leaves', async ({ page }) => {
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
  await page.getByRole('main').getByRole('link', { name: 'Book out' }).click();
  await page.getByLabel('I have checked this registration').check();
  await page.getByLabel(/Collecting parcels/).check();
  await page.getByRole('radio', { name: 'No, missing' }).check();
  const leave = page.getByRole('button', { name: 'Confirm vehicle has left' });
  await expect(leave).toBeDisabled();
  await page.getByLabel('Who decided').fill('Dispatch');
  await page.getByLabel('What they said').fill('Fine to go');
  await page.getByRole('button', { name: 'Record: may leave' }).click();
  await leave.click();
  await expect(page.getByText('Departed')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Departed')).toBeVisible();
});

test('a delivery and collection make two entries, and unknown values stay open', async ({ page }) => {
  await vehicle(page, 'qi20 two', 'Artic', 'T-77');
  await page.getByLabel('Company').fill('Northwell Haulage');
  await page.getByRole('radio', { name: 'Both' }).check();
  await load(page, 'delivering', 'Returned crates');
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
  await load(page, 'collecting', 'Green pallets');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel(/Check the pallets are green/).check();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Save, awaiting confirmation' }).click();
  for (const n of [1, 2, 3]) {
    await expect(page.getByRole('button', { name: /Send to Rear yard/ })).toHaveCount(0);
    await page.getByRole('button', { name: `I have made call ${n}` }).click();
    await expect(page.getByRole('button', { name: 'No answer' })).toBeDisabled();
    await page.clock.fastForward(21_000);
    await page.getByRole('button', { name: 'No answer' }).click();
  }
  await page.getByRole('button', { name: 'Send to Rear yard' }).click();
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

test('a job reference is checked against the daily plan, on its own and inside Book in', async ({ page }) => {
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
  await page.getByRole('link', { name: 'Book in this collection' }).click();
  await page.getByRole('textbox', { name: 'Registration' }).fill('qi25 klt');
  await page.getByLabel('I have looked at the vehicle').check();
  await page.getByRole('radio', { name: 'Artic' }).check();
  await page.getByLabel('Trailer number').fill('KL-31');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByLabel('Company')).toHaveValue('Kestrel Lane Logistics');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByLabel('Reference')).toHaveValue('4467');
  const check = page.getByRole('status').filter({ hasText: 'plan' });
  await expect(check).toContainText("On today's plan. Kestrel Lane Logistics, collect 15:00, 26 pallets, 2 drops: Kirkby Vale and Kirkby Vale North.");
  await expect(check).toContainText('Do not send the lorry away. Call Dispatch first.');
  await expect(page.getByText('Fridges on before entry')).toBeVisible();
  await page.getByRole('button', { name: 'Use Kirkby Vale, Kirkby Vale North as the depot' }).click();
  await expect(page.getByLabel('Depot')).toHaveValue('Kirkby Vale, Kirkby Vale North');
  await page.getByLabel('Reference').fill('4466');
  await expect(check).toContainText('Already used. QI21 KLG was booked in with this reference');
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

test('whoever comes on duty is shown the notices, and they stay on the dashboard', async ({ page }) => {
  const board = page.getByRole('region', { name: 'Notices for whoever is on duty' });
  for (const title of ['Book in every vehicle', 'Drivers use the gatehouse toilet', 'QI19 RVX needs authorisation', 'Fridges on before entry', 'Do not send early lorries away']) {
    await expect(board.getByText(title)).toBeVisible();
  }
  const shown = page.getByRole('dialog', { name: 'Notices for whoever is on duty' });
  await page.reload();
  await expect(page.getByRole('heading', { name: /, Yusuf$/ })).toBeVisible();
  await expect(shown).toHaveCount(0);
  await page.getByRole('button', { name: 'Log out' }).click();
  await page.getByLabel('Username').fill('Yusuf');
  await page.getByLabel('Password').fill('123');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(shown).toContainText('5 quick reminders');
  await page.keyboard.press('Escape');
  await expect(shown).toHaveCount(0);
  await tab(page, 'Audit');
  await expect(page.getByText('Yusuf was shown the 5 notices at the start of the shift').first()).toBeVisible();
});

test('a vehicle with a notice is booked in, and held until someone is recorded as authorising it', async ({ page }) => {
  await tab(page, 'Book in');
  await page.getByRole('textbox', { name: 'Registration' }).fill('qi19rvx');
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
  await page.getByLabel('Repeat it beside every collection in Book in').check();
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
  await tab(page, 'Book in');
  await page.getByRole('textbox', { name: 'Registration' }).fill('QI18 ZZT');
  await expect(page.getByRole('alert')).toContainText('Only the Site Manager can authorise it.');

  await tab(page, 'Notices');
  await page.getByLabel('View as').selectOption('OFFICER');
  await expect(page.getByRole('button', { name: 'Post notice' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Take down' })).toHaveCount(0);
  await page.getByLabel('View as').selectOption('SUPERVISOR');
  page.on('dialog', (d) => d.accept());
  await posted.getByRole('button', { name: 'Take down' }).click();
  await expect(posted).toHaveCount(0);
});

test('the bay guide says where each load reports and never guesses', async ({ page }) => {
  await tab(page, 'Bay guide');
  await expect(page.getByRole('button', { name: /^Chilled delivery/ })).toContainText('Bay 3');
  await expect(page.getByRole('complementary', { name: 'On the yard plan' })).toContainText('Send to Bay 3, chilled store');
  await page.getByRole('button', { name: /^Green pallet collection/ }).click();
  const where = page.getByRole('complementary', { name: 'On the yard plan' });
  await expect(where).toContainText('Keep the driver here and ask the Yardman');
  await expect(where).toContainText('The dotted line is the fallback only. Use it after 3 unanswered calls, never before.');
  await page.getByRole('button', { name: /^Garden plant delivery/ }).click();
  await expect(where).toContainText('Not settled. Ask Goods In');
  await page.getByLabel('What is on the lorry?').fill('parcel');
  await expect(page.getByRole('button', { name: /Couriers/ })).toHaveCount(2);
  await page.getByRole('button', { name: 'Collecting', exact: true }).click();
  await expect(page.getByRole('button', { name: /Couriers/ })).toHaveCount(1);
  await page.getByLabel('What is on the lorry?').fill('zzz');
  await expect(page.getByText('Nothing in the guide matches.')).toBeVisible();
});

test('an officer cannot export or see the audit trail', async ({ page }) => {
  await tab(page, 'Traffic');
  const file = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  expect((await file).suggestedFilename()).toContain('demo-traffic');
  await page.getByLabel('View as').selectOption('OFFICER');
  await expect(page.getByRole('button', { name: 'Export CSV' })).toHaveCount(0);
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
  const pages = { '': /, Yusuf$/, 'book-in': 'Book in', 'book-out': 'Book out', plan: 'Daily plan', bays: 'Bay guide', notices: 'Notices', traffic: 'Traffic register', rulebook: 'Rulebook', shift: /./, emergency: /./, audit: /./, feedback: /./ };
  for (const [path, heading] of Object.entries(pages)) {
    await page.goto(`./#/${path}`);
    // Wait for the page that was asked for, so the one before it is not measured twice.
    await expect(page).toHaveURL(new RegExp(`#/${path}$`));
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(over, path).toBeLessThanOrEqual(0);
  }
});
