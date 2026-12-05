/**
 * TA-16: the searchable currency picker used on Create Event and the event settings form.
 */
import React, { useState } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { act } from 'react';
import { ThemeProvider } from 'styled-components';
import { POPULAR_CURRENCIES, CURRENCIES } from '@traxettle/shared';
import { CurrencySelect, currencyRows } from '../../components/CurrencySelect';
import type { DefaultTheme } from 'styled-components';

const theme = { colors: new Proxy({}, { get: () => '#123456' }), shadows: {}, radii: {} } as unknown as DefaultTheme;

let container: HTMLDivElement;
let root: Root;
const onChange = jest.fn();

function Harness({ initial = 'USD', emptyLabel }: { initial?: string; emptyLabel?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <ThemeProvider theme={theme}>
      <form data-testid="form" onSubmit={(e) => { e.preventDefault(); onChange('SUBMITTED'); }}>
        <CurrencySelect id="cur" dataTestId="cur" value={value} emptyLabel={emptyLabel} required
          onChange={(c) => { onChange(c); setValue(c); }} />
      </form>
    </ThemeProvider>
  );
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  onChange.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const q = (testId: string) => container.querySelector(`[data-testid="${testId}"]`) as HTMLElement | null;
const input = () => q('cur') as HTMLInputElement;
const options = () => Array.from(container.querySelectorAll('[role="option"]')) as HTMLElement[];

async function render(props: { initial?: string; emptyLabel?: string } = {}) {
  await act(async () => { root.render(<Harness {...props} />); });
}
async function open() {
  await act(async () => { input().focus(); });
}
async function type(text: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  await act(async () => {
    setter.call(input(), text);
    input().dispatchEvent(new Event('input', { bubbles: true }));
  });
}
async function key(k: string) {
  await act(async () => { input().dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); });
}

describe('currencyRows', () => {
  it('groups the quick picks before every other currency when nothing is typed', () => {
    const rows = currencyRows('');
    expect(rows[0]).toEqual({ kind: 'heading', label: 'Popular' });
    const codes = rows.flatMap((r) => (r.kind === 'currency' ? [r.currency.code] : []));
    expect(codes.slice(0, POPULAR_CURRENCIES.length)).toEqual([...POPULAR_CURRENCIES]);
    expect(codes).toHaveLength(CURRENCIES.length);
    expect(rows.flatMap((r) => (r.kind === 'heading' ? [r.label] : []))).toEqual(['Popular', 'All currencies']);
  });

  it('starts with the blank choice when there is one, and drops headings while searching', () => {
    expect(currencyRows('', 'Same')[0]).toEqual({ kind: 'none' });
    const rows = currencyRows('euro', 'Same');
    expect(rows.every((r) => r.kind === 'currency')).toBe(true);
    expect(rows[0]).toMatchObject({ kind: 'currency', currency: { code: 'EUR' } });
  });
});

describe('CurrencySelect', () => {
  it('is an ARIA combobox showing the chosen currency while closed', async () => {
    await render();
    expect(input().getAttribute('role')).toBe('combobox');
    expect(input().getAttribute('aria-expanded')).toBe('false');
    expect(input().getAttribute('aria-required')).toBe('true');
    expect(input().value).toBe('USD — US Dollar');
    expect(q('cur-listbox')).toBeNull();
  });

  it('opens on focus with the chosen currency active and marked selected', async () => {
    await render({ initial: 'GBP' });
    await open();
    expect(input().getAttribute('aria-expanded')).toBe('true');
    expect(input().value).toBe('');
    const active = input().getAttribute('aria-activedescendant')!;
    expect(document.getElementById(active)!.getAttribute('data-testid')).toBe('cur-option-GBP');
    expect(q('cur-option-GBP')!.getAttribute('aria-selected')).toBe('true');
    expect(options().length).toBe(CURRENCIES.length);
  });

  it('filters by code or name as you type and picks with a click', async () => {
    await render();
    await open();
    await type('sing');
    expect(options().map((o) => o.getAttribute('data-testid'))).toEqual(['cur-option-SGD']);
    await act(async () => { q('cur-option-SGD')!.click(); });
    expect(onChange).toHaveBeenLastCalledWith('SGD');
    expect(input().getAttribute('aria-expanded')).toBe('false');
    expect(input().value).toBe('SGD — Singapore Dollar');
    expect(input().getAttribute('data-value')).toBe('SGD');
  });

  it('says when nothing matches', async () => {
    await render();
    await open();
    await type('zzzz');
    expect(options()).toHaveLength(0);
    expect(q('cur-no-match')!.textContent).toContain('zzzz');
    await key('Enter');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('moves with the arrow keys, picks with Enter and never submits the form', async () => {
    await render();
    await open();
    await type('dollar');
    await key('ArrowDown');
    await key('ArrowDown');
    await key('ArrowUp');
    await key('Enter');
    // Matches keep the popular-first order: USD, AUD, CAD… ; two down and one up lands on AUD.
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith('AUD');
  });

  it('closes on Escape without changing the value', async () => {
    await render({ initial: 'INR' });
    await open();
    await type('yen');
    await key('Escape');
    expect(onChange).not.toHaveBeenCalled();
    expect(input().getAttribute('aria-expanded')).toBe('false');
    expect(input().value).toBe('INR — Indian Rupee');
  });

  it('reopens with ArrowDown after a pick', async () => {
    await render();
    await open();
    await key('Enter');
    expect(onChange).toHaveBeenLastCalledWith('USD');
    expect(input().getAttribute('aria-expanded')).toBe('false');
    await key('ArrowDown');
    expect(input().getAttribute('aria-expanded')).toBe('true');
  });

  it('offers the blank choice and shows its label when chosen', async () => {
    await render({ initial: 'EUR', emptyLabel: 'Same as expense currency' });
    await open();
    expect(options()[0].getAttribute('data-testid')).toBe('cur-option-none');
    await act(async () => { q('cur-option-none')!.click(); });
    expect(onChange).toHaveBeenLastCalledWith('');
    expect(input().value).toBe('Same as expense currency');
  });

  it('shows a saved code it does not know as-is', async () => {
    await render({ initial: 'XYZ' });
    expect(input().value).toBe('XYZ');
  });

  it('opens upwards when there is no room below the field', async () => {
    await render();
    const wrap = input().parentElement!;
    const spy = jest.spyOn(wrap, 'getBoundingClientRect').mockReturnValue({ top: window.innerHeight - 60, bottom: window.innerHeight - 20 } as DOMRect);
    await open();
    expect(getComputedStyle(q('cur-listbox')!).bottom).toBe('calc(100% + 4px)');
    spy.mockRestore();
  });

  it('opens downwards when there is room below', async () => {
    await render();
    await open();
    expect(getComputedStyle(q('cur-listbox')!).top).toBe('calc(100% + 4px)');
  });

  it('keeps focus in the input when an option is pressed', async () => {
    await render();
    await open();
    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    q('cur-option-EUR')!.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
  });
});
