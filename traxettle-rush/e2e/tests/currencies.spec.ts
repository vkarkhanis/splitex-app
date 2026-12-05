/**
 * TA-16: events can use any ISO 4217 currency. The web pickers keep the seven popular ones first
 * and filter the rest as you type, by code or name.
 */
import { test, expect } from '@playwright/test';
import { loginAsMockUser } from '../helpers/auth';
import { apiRequestWithStatus, switchTier } from '../helpers/api';
import { chooseCurrency, futureDate } from '../helpers/ui';

test.describe('Any currency for an event (TA-16)', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsMockUser(page);
  });

  test('the currency picker lists the popular currencies first, then every other one', async ({ page }) => {
    await page.goto('/events/create');
    const combo = page.getByTestId('event-currency-select');
    await expect(combo).toHaveAttribute('role', 'combobox');
    await expect(combo).toHaveValue('USD — US Dollar');
    await expect(combo).toHaveAttribute('data-value', 'USD');

    await combo.click();
    const list = page.getByTestId('event-currency-select-listbox');
    await expect(list).toBeVisible();
    await expect(combo).toHaveAttribute('aria-expanded', 'true');
    const codes = await list.locator('[role="option"]').evaluateAll((els) => els.map((el) => el.getAttribute('data-testid')!.split('-').pop()));
    expect(codes.slice(0, 7)).toEqual(['USD', 'EUR', 'GBP', 'INR', 'JPY', 'AUD', 'CAD']);
    expect(codes.length).toBeGreaterThanOrEqual(150);
    for (const code of ['SGD', 'BRL', 'ZAR', 'KWD', 'VND', 'NGN']) expect(codes).toContain(code);
    await expect(page.getByTestId('event-currency-select-option-USD')).toHaveAttribute('aria-selected', 'true');
  });

  test('typing filters by name or code; Escape keeps the current currency', async ({ page }) => {
    await page.goto('/events/create');
    const combo = page.getByTestId('event-currency-select');
    await combo.click();

    await combo.fill('rupiah');
    await expect(page.locator('[data-testid^="event-currency-select-option-"]')).toHaveCount(1);
    await expect(page.getByTestId('event-currency-select-option-IDR')).toHaveText('IDR — Indonesian Rupiah');

    await combo.fill('zloty');
    await expect(page.getByTestId('event-currency-select-option-PLN')).toBeVisible();

    await combo.fill('qqqq');
    await expect(page.getByTestId('event-currency-select-no-match')).toBeVisible();

    await combo.press('Escape');
    await expect(combo).toHaveAttribute('aria-expanded', 'false');
    await expect(combo).toHaveAttribute('data-value', 'USD');
    await expect(combo).toHaveValue('USD — US Dollar');
  });

  test('the keyboard picks a currency and Enter never submits the form', async ({ page }) => {
    await page.goto('/events/create');
    await page.getByTestId('event-name-input').fill('Keyboard pick');
    await page.getByTestId('event-start-date-input').fill(futureDate(20));
    const combo = page.getByTestId('event-currency-select');
    await combo.focus();
    await combo.pressSequentially('swiss');
    await combo.press('Enter');
    await expect(combo).toHaveAttribute('data-value', 'CHF');
    await expect(page).toHaveURL(/\/events\/create$/);
  });

  test('creates an event in Singapore dollars settled in Indian rupees', async ({ page }) => {
    // Settling in another currency is Pro.
    const userId = `mock-e2e-currency-${Date.now().toString(36)}`;
    expect((await switchTier(userId, 'pro')).status).toBe(200);
    await loginAsMockUser(page, userId);
    await page.goto('/events/create');
    await page.getByTestId('event-name-input').fill('Singapore offsite');
    await page.getByTestId('event-start-date-input').fill(futureDate(45));
    await chooseCurrency(page, 'event-currency-select', 'SGD');
    await expect(page.getByTestId('event-currency-select')).toHaveValue('SGD — Singapore Dollar');

    await chooseCurrency(page, 'settlement-currency-select', 'INR');
    await expect(page.getByText('FX Rate Settings (SGD → INR)')).toBeVisible();
    await page.getByTestId('fx-mode-predefined').check();
    await page.getByTestId('predefined-fx-rate-input').fill('64.5');

    await page.getByTestId('create-event-submit').click();
    await expect(page).toHaveURL(/\/events\/(?!create$)[^/]+$/, { timeout: 15000 });
    const eventId = new URL(page.url()).pathname.split('/').pop()!;
    await expect(page.getByTestId('event-detail-page')).toBeVisible({ timeout: 15_000 });

    const created = await apiRequestWithStatus('GET', `/api/events/${eventId}`, undefined, userId);
    expect(created.status).toBe(200);
    expect(created.body.data).toMatchObject({
      currency: 'SGD', settlementCurrency: 'INR', fxRateMode: 'predefined', predefinedFxRates: { SGD_INR: 64.5 },
    });

    // The settings dialog shows, and can change, a currency outside the popular seven.
    await page.getByTestId('edit-event-btn').click();
    await expect(page.getByTestId('edit-event-currency')).toHaveAttribute('data-value', 'SGD');
    await expect(page.getByTestId('edit-event-currency')).toHaveValue('SGD — Singapore Dollar');
    await expect(page.getByTestId('edit-event-settlement-currency')).toHaveAttribute('data-value', 'INR');
    await chooseCurrency(page, 'edit-event-currency', 'MYR');
    await page.getByTestId('edit-event-save').click();
    await expect(page.getByTestId('edit-event-modal')).toHaveCount(0);
    await expect.poll(async () => (await apiRequestWithStatus('GET', `/api/events/${eventId}`, undefined, userId)).body.data.currency).toBe('MYR');
  });

  test('the API refuses a currency code it does not know', async () => {
    const base = { name: 'Bad currency', type: 'event', startDate: new Date(Date.now() + 86_400_000).toISOString() };
    const bad = await apiRequestWithStatus('POST', '/api/events', { ...base, currency: 'XYZ' });
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe('CURRENCY_INVALID');

    const badSettlement = await apiRequestWithStatus('POST', '/api/events', { ...base, currency: 'USD', settlementCurrency: 'ABC' });
    expect(badSettlement.status).toBe(400);
    expect(badSettlement.body.code).toBe('CURRENCY_INVALID');

    const good = await apiRequestWithStatus('POST', '/api/events', { ...base, currency: 'ZAR' });
    expect(good.status).toBe(201);
    expect(good.body.data.currency).toBe('ZAR');
    await apiRequestWithStatus('DELETE', `/api/events/${good.body.data.id}`);
  });
});
