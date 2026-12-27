import { expect, Page, test } from '@playwright/test';

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('./');
  await page.getByLabel('Username').fill('Yusuf');
  await page.getByLabel('Password').fill('123');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: 'Gatehouse', exact: true })).toBeVisible();
});
test.afterEach(() => expect(errors).toEqual([]));

const tab = (page: Page, name: string) => page.getByRole('navigation').getByRole('link', { name, exact: true }).click();
async function vehicle(page: Page, reg: string, type: string, trailer = '') {
  await tab(page, 'Book in');
  await page.getByRole('textbox', { name: 'Registration' }).fill(reg);
  await page.getByLabel('I have looked at the vehicle').check();
  await page.getByRole('radio', { name: type }).check();
  if (trailer) await page.getByLabel('Trailer number').fill(trailer);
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

test('opens with dummy records and says who it is for', async ({ page }) => {
  await expect(page.getByText('This demo is only for Yusuf.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'DEMO 102' })).toBeVisible();
  await tab(page, 'Traffic');
  await expect(page.getByText('35 entries')).toBeVisible();
  await page.getByLabel('Reference').fill('0045120');
  await expect(page.getByText('3 entries')).toBeVisible();
});

test('a van on a fixed route books in, enters, gets a pass and leaves', async ({ page }) => {
  await vehicle(page, 'demo 900', 'Van');
  await page.getByLabel('Company').fill('Bramble Couriers');
  await page.getByRole('radio', { name: 'Collecting' }).check();
  await page.getByLabel('What are they collecting?').selectOption({ label: 'Parcels' });
  await page.getByRole('button', { name: 'Next' }).click();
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
  await page.getByRole('link', { name: 'Book out' }).last().click();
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
  await vehicle(page, 'demo 901', 'Artic', 'T-77');
  await page.getByLabel('Company').fill('Northwell Haulage');
  await page.getByRole('radio', { name: 'Both' }).check();
  await page.getByLabel('What are they delivering?').selectOption({ label: 'Returned crates' });
  await page.getByLabel('What are they collecting?').selectOption({ label: 'Standard load' });
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByLabel('Reference').first()).toHaveValue('T-77');
  await expect(page.getByText('Not confirmed yet. Keep the driver here.')).toBeVisible();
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
  await vehicle(page, 'demo 902', 'Van');
  await page.getByLabel('Company').fill('Bramble Couriers');
  await page.getByRole('radio', { name: 'Collecting' }).check();
  await page.getByLabel('What are they collecting?').selectOption({ label: 'Parcels' });
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.evaluate(() => (Storage.prototype.setItem = () => { throw new Error('full'); }));
  await page.getByRole('button', { name: 'Save booking' }).click();
  await expect(page.getByRole('alert')).toContainText('Not saved');
});

test('no page scrolls sideways on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const name of ['Dashboard', 'Book in', 'Book out', 'Traffic', 'Rulebook', 'Audit', 'Feedback']) {
    await tab(page, name);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(over, name).toBeLessThanOrEqual(0);
  }
});
