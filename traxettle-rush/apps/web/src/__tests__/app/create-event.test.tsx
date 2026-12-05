/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports, @typescript-eslint/no-unused-vars -- jest module mocks */
/**
 * TA-15: the Create Event form marks its mandatory fields with a red asterisk.
 */
import React from 'react';
import { createRoot, Root } from 'react-dom/client';
import { act } from 'react';
import { ThemeProvider } from 'styled-components';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
}));

jest.mock('@traxettle/ui', () => {
  const R = require('react');
  const el = (tag: string) => ({ children, $variant, $size, $selected, $fullWidth, $hasError, dataTestId, ...props }: any) =>
    R.createElement(tag, { ...props, ...(dataTestId ? { 'data-testid': dataTestId } : {}) }, children);
  return {
    Button: el('button'), Card: el('div'), CardBody: el('div'), CardHeader: el('div'),
    CardSubtitle: el('div'), CardTitle: el('h2'), Field: el('div'), Label: el('label'),
    Select: el('select'), TextArea: el('textarea'),
    Input: ({ $hasError, ...props }: any) => R.createElement('input', props),
    RequiredMark: ({ dataTestId }: any) => R.createElement('span', { 'aria-hidden': 'true', 'data-testid': dataTestId }, '*'),
    useToast: () => ({ push: jest.fn() }),
  };
});

jest.mock('../../components/FxRatesAttribution', () => ({ FxRatesAttribution: () => null }));

const mockApi = { get: jest.fn(), post: jest.fn() };
jest.mock('../../utils/api', () => ({ api: mockApi }));

import CreateEventPage from '../../app/events/create/page';

const theme = { colors: new Proxy({}, { get: () => '#123456' }), shadows: {}, radii: {} };

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  jest.clearAllMocks();
  mockApi.get.mockResolvedValue({ data: { tier: 'pro', capabilities: { multiCurrencySettlement: true } } });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function renderPage() {
  await act(async () => {
    root.render(<ThemeProvider theme={theme as any}>{<CreateEventPage />}</ThemeProvider>);
  });
}

const q = (testId: string) => container.querySelector(`[data-testid="${testId}"]`) as HTMLElement | null;
const labelFor = (id: string) => container.querySelector(`label[for="${id}"]`) as HTMLLabelElement;

/** Picks a currency in a CurrencySelect combobox: open it, then click the option. */
async function chooseCurrency(testId: string, code: string) {
  await act(async () => { (q(testId) as HTMLInputElement).focus(); });
  await act(async () => { q(`${testId}-option-${code}`)!.click(); });
}

describe('Create Event — required field markers (TA-15)', () => {
  it('shows a required-fields legend', async () => {
    await renderPage();
    const legend = q('create-event-required-legend')!;
    expect(legend.textContent).toContain('Required fields');
    expect(legend.getAttribute('aria-label')).toBe('Fields marked with an asterisk are required');
  });

  it.each([
    ['event-name', 'event-name-required', 'event-name-input'],
    ['event-type', 'event-type-required', 'event-type-select'],
    ['event-currency', 'event-currency-required', 'event-currency-select'],
    ['event-start-date', 'event-start-date-required', 'event-start-date-input'],
  ])('marks %s as required', async (id, markId, controlId) => {
    await renderPage();
    const mark = q(markId)!;
    expect(mark).not.toBeNull();
    expect(labelFor(id).contains(mark)).toBe(true);
    expect(mark.getAttribute('aria-hidden')).toBe('true');
    expect(q(controlId)!.getAttribute('aria-required')).toBe('true');
  });

  it.each(['event-description', 'event-end-date', 'settlement-currency'])(
    'leaves %s unmarked',
    async (id) => {
      await renderPage();
      expect(labelFor(id).querySelector('[aria-hidden="true"]')).toBeNull();
    },
  );

  it('marks the predefined FX rate as required only while it is shown', async () => {
    await renderPage();
    expect(q('predefined-fx-rate-required')).toBeNull();

    await chooseCurrency('settlement-currency-select', 'INR');
    expect(q('predefined-fx-rate-required')).toBeNull();

    await act(async () => { (q('fx-mode-predefined') as HTMLInputElement).click(); });
    expect(q('predefined-fx-rate-required')).not.toBeNull();
    expect(q('predefined-fx-rate-input')!.getAttribute('aria-required')).toBe('true');
  });
});

describe('Create Event — any currency (TA-16)', () => {
  it('sends a currency beyond the old seven, picked by typing its name', async () => {
    mockApi.post.mockResolvedValue({ data: { id: 'evt-1' } });
    await renderPage();

    const setInput = async (testId: string, value: string) => {
      const input = q(testId) as HTMLInputElement;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      await act(async () => {
        setter.call(input, value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
    };

    await setInput('event-name-input', 'Bali');
    await setInput('event-start-date-input', '2099-01-01');
    await act(async () => { (q('event-currency-select') as HTMLInputElement).focus(); });
    await setInput('event-currency-select', 'rupiah');
    expect(container.querySelectorAll('[data-testid^="event-currency-select-option-"]')).toHaveLength(1);
    await act(async () => { q('event-currency-select-option-IDR')!.click(); });
    expect(q('event-currency-select')!.getAttribute('data-value')).toBe('IDR');

    await act(async () => { (q('create-event-form') as HTMLFormElement).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(mockApi.post).toHaveBeenCalledWith('/api/events', expect.objectContaining({ currency: 'IDR' }));
  });

  it('defaults to USD and leaves the settlement currency blank', async () => {
    await renderPage();
    expect(q('event-currency-select')!.getAttribute('data-value')).toBe('USD');
    expect((q('event-currency-select') as HTMLInputElement).value).toBe('USD — US Dollar');
    expect(q('settlement-currency-select')!.getAttribute('data-value')).toBe('');
    expect((q('settlement-currency-select') as HTMLInputElement).value).toBe('Same as expense currency');
  });
});
