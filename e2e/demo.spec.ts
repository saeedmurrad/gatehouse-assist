import { expect, Page, test } from '@playwright/test';

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.clock.install();
  await page.goto('./');
  await page.getByLabel('Username').fill('Yusuf');
  await page.getByLabel('Password').fill('123');
  await page.getByRole('button', { name: 'Log in' }).click();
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
  await page.getByLabel('Search').fill('0045120');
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
  await page.getByLabel('Who decided').fill('Transport Office');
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
  await page.getByLabel('Reporting point').fill('Door 7');
  await page.getByLabel('Who answered').fill('Transport Office');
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
  for (const path of ['', 'book-in', 'book-out', 'traffic', 'rulebook', 'shift', 'emergency', 'audit', 'feedback']) {
    await page.goto(`./#/${path}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(over, path).toBeLessThanOrEqual(0);
  }
});
