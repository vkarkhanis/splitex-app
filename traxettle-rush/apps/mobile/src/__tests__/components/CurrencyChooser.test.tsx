/**
 * TA-16: quick-pick currency chips plus a searchable list of every currency, used on Create Event
 * and the event's Edit dialog.
 */
import React, { useState } from 'react';
import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

jest.mock('react-native', () => {
  const R = require('react');
  const host = (name: string) => (props: any) => R.createElement(name, props, props.children);
  return {
    View: host('View'),
    Text: host('Text'),
    TextInput: host('TextInput'),
    TouchableOpacity: host('TouchableOpacity'),
    ScrollView: host('ScrollView'),
    Modal: host('Modal'),
    StyleSheet: { create: (s: any) => s, hairlineWidth: 1 },
  };
});
jest.mock('../../context/ThemeContext', () => ({
  useTheme: () => ({ theme: { colors: new Proxy({}, { get: () => '#123456' }) } }),
}));

import { CurrencyChooser } from '../../components/CurrencyChooser';

let renderer: ReactTestRenderer;
const onChange = jest.fn();
const byId = (id: string) => renderer.root.findAll((n) => n.props.testID === id && typeof n.type === 'string')[0];
const textOf = (node: ReactTestInstance | string): string =>
  typeof node === 'string' ? node : node.children.map((c) => textOf(c as ReactTestInstance | string)).join('');
const modal = () => renderer.root.findAll((n) => (n.type as unknown) === 'Modal')[0];
const optionCodes = () => renderer.root
  .findAll((n) => typeof n.type === 'string' && String(n.props.testID || '').startsWith('cur-option-'))
  .map((n) => String(n.props.testID).replace('cur-option-', ''));
const press = async (id: string) => { await act(async () => { byId(id).props.onPress(); }); };
const search = async (text: string) => { await act(async () => { byId('cur-search').props.onChangeText(text); }); };

function Harness({ initial, exclude, leading }: { initial: string; exclude?: string; leading?: React.ReactNode }) {
  const [value, setValue] = useState(initial);
  return (
    <CurrencyChooser testIDPrefix="cur" title="Expense currency" value={value} exclude={exclude} leading={leading}
      onChange={(c) => { onChange(c); setValue(c); }} />
  );
}

async function mount(props: { initial: string; exclude?: string; leading?: React.ReactNode }) {
  await act(async () => { renderer = create(<Harness {...props} />); });
}

afterEach(() => { act(() => renderer?.unmount()); onChange.mockClear(); });

describe('CurrencyChooser', () => {
  it('shows the seven quick picks and "More…", with the chosen one selected and named for screen readers', async () => {
    await mount({ initial: 'EUR' });
    for (const code of ['USD', 'EUR', 'GBP', 'INR', 'JPY', 'AUD', 'CAD']) expect(byId(`cur-${code}`)).toBeDefined();
    expect(byId('cur-EUR').props.accessibilityState).toEqual({ selected: true });
    expect(byId('cur-EUR').props.accessibilityLabel).toBe('EUR, Euro');
    expect(byId('cur-USD').props.accessibilityState).toEqual({ selected: false });
    expect(textOf(byId('cur-more'))).toBe('More…');
    expect(modal().props.visible).toBe(false);
  });

  it('picks a quick-pick chip directly', async () => {
    await mount({ initial: 'USD' });
    await press('cur-JPY');
    expect(onChange).toHaveBeenLastCalledWith('JPY');
    expect(byId('cur-JPY').props.accessibilityState).toEqual({ selected: true });
  });

  it('opens a searchable list of every currency, popular ones first', async () => {
    await mount({ initial: 'USD' });
    await press('cur-more');
    expect(modal().props.visible).toBe(true);
    const codes = optionCodes();
    expect(codes.slice(0, 7)).toEqual(['USD', 'EUR', 'GBP', 'INR', 'JPY', 'AUD', 'CAD']);
    expect(codes.length).toBeGreaterThanOrEqual(150);
    expect(byId('cur-option-USD').props.accessibilityState).toEqual({ selected: true });
  });

  it('filters by name or code and adds the picked currency as the selected chip', async () => {
    await mount({ initial: 'USD' });
    await press('cur-more');
    await search('baht');
    expect(optionCodes()).toEqual(['THB']);
    await search('ngn');
    expect(optionCodes()[0]).toBe('NGN');
    await press('cur-option-NGN');
    expect(onChange).toHaveBeenLastCalledWith('NGN');
    expect(modal().props.visible).toBe(false);
    expect(byId('cur-NGN').props.accessibilityState).toEqual({ selected: true });
    expect(byId('cur-NGN').props.accessibilityLabel).toBe('NGN, Nigerian Naira');
  });

  it('shows a saved currency outside the quick picks as a chip', async () => {
    await mount({ initial: 'KES' });
    expect(byId('cur-KES').props.accessibilityState).toEqual({ selected: true });
  });

  it('never offers the excluded currency, as a chip or in the list', async () => {
    await mount({ initial: '', exclude: 'INR' });
    expect(byId('cur-INR')).toBeUndefined();
    await press('cur-more');
    expect(optionCodes()).not.toContain('INR');
  });

  it('renders leading chips first', async () => {
    await mount({ initial: '', leading: React.createElement('View', { testID: 'cur-same' }) });
    expect(byId('cur-same')).toBeDefined();
  });

  it('says when nothing matches, and Close leaves the value and clears the search', async () => {
    await mount({ initial: 'GBP' });
    await press('cur-more');
    await search('qqqq');
    expect(optionCodes()).toEqual([]);
    expect(textOf(byId('cur-no-match'))).toContain('qqqq');
    await press('cur-close');
    expect(onChange).not.toHaveBeenCalled();
    expect(modal().props.visible).toBe(false);
    await press('cur-more');
    expect(byId('cur-search').props.value).toBe('');
  });

  it('closes on the Android back button', async () => {
    await mount({ initial: 'GBP' });
    await press('cur-more');
    await act(async () => { modal().props.onRequestClose(); });
    expect(modal().props.visible).toBe(false);
  });
});
