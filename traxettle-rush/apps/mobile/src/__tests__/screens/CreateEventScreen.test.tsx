/**
 * TA-15: the Create Event screen marks its mandatory fields with a red asterisk, and screen
 * readers hear "<label>, required".
 */
import React from 'react';
import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

const ERROR = '#ff0000';

jest.mock('react-native', () => {
  const R = require('react');
  const host = (name: string) => (props: any) => R.createElement(name, props, props.children);
  return {
    View: host('View'),
    Text: host('Text'),
    TextInput: host('TextInput'),
    TouchableOpacity: host('TouchableOpacity'),
    ActivityIndicator: host('ActivityIndicator'),
    ScrollView: host('ScrollView'),
    KeyboardAvoidingView: host('KeyboardAvoidingView'),
    Modal: host('Modal'),
    Linking: { openURL: jest.fn() },
    Alert: { alert: jest.fn() },
    Platform: { OS: 'ios' },
    StyleSheet: { create: (s: any) => s, hairlineWidth: 1, flatten: (s: any) => s },
  };
});
jest.mock('expo-file-system/legacy', () => ({ readAsStringAsync: jest.fn(), EncodingType: { Base64: 'base64' } }));
jest.mock('../../context/ThemeContext', () => ({
  useTheme: () => ({ theme: { colors: new Proxy({}, { get: (_t, key) => (key === 'error' ? '#ff0000' : '#123456') }) } }),
}));
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ tier: 'pro', activePro: true, capabilities: { multiCurrencySettlement: true } }),
}));
jest.mock('../../api', () => ({
  api: { post: jest.fn() },
  ApiRequestError: class ApiRequestError extends Error {},
  getResolvedApiBaseUrl: async () => 'http://api.test',
}));
jest.mock('../../services/pool', () => ({ poolService: {}, pickReceiptImage: jest.fn() }));
jest.mock('../../hooks/useContributorPoolsAvailable', () => ({ useContributorPoolsAvailable: () => true }));
jest.mock('../../components/FxRatesAttribution', () => ({ FxRatesAttribution: () => null }));

import CreateEventScreen from '../../screens/CreateEventScreen';

const textOf = (node: ReactTestInstance | string): string =>
  typeof node === 'string' ? node : node.children.map((c) => textOf(c as any)).join('');

let renderer: ReactTestRenderer;
const byId = (id: string) => renderer.root.findAll((n) => n.props.testID === id && typeof n.type === 'string')[0];
const flatStyle = (style: any): Record<string, unknown> =>
  Array.isArray(style) ? Object.assign({}, ...style.map(flatStyle)) : style || {};

beforeAll(() => { jest.spyOn(console, 'log').mockImplementation(() => {}); });
afterAll(() => { (console.log as jest.Mock).mockRestore(); });
afterEach(() => { act(() => renderer?.unmount()); jest.clearAllMocks(); });

async function mount() {
  await act(async () => { renderer = create(<CreateEventScreen navigation={{ navigate: jest.fn(), goBack: jest.fn() }} />); });
}

describe('CreateEventScreen — required field markers (TA-15)', () => {
  it('shows a required-fields legend', async () => {
    await mount();
    expect(textOf(byId('create-event-required-legend'))).toBe('* Required fields');
    expect(byId('create-event-required-legend').props.accessibilityLabel).toBe('Fields marked with an asterisk are required');
  });

  it.each([
    ['create-event-name-label', 'Event Name'],
    ['create-event-start-date-label', 'Start Date'],
    ['create-event-type-label', 'Type'],
    ['create-event-currency-label', 'Expense Currency'],
  ])('marks %s with a red asterisk', async (id, label) => {
    await mount();
    const mark = byId(`${id}-required`);
    expect(textOf(mark)).toBe(' *');
    expect(flatStyle(mark.props.style).color).toBe(ERROR);
    expect(textOf(byId(id))).toBe(`${label} *`);
    expect(byId(id).props.accessibilityLabel).toBe(`${label}, required`);
  });

  it.each(['create-event-description-label', 'create-event-end-date-label'])('leaves %s unmarked', async (id) => {
    await mount();
    expect(byId(`${id}-required`)).toBeUndefined();
    expect(byId(id).props.accessibilityLabel).toBeUndefined();
    expect(textOf(byId(id))).toMatch(/\(optional\)$/);
  });

  it('marks the predefined FX rate as required only while it is shown', async () => {
    await mount();
    expect(byId('create-event-fx-rate-label')).toBeUndefined();
    await act(async () => { byId('create-event-settlement-INR').props.onPress(); });
    await act(async () => { byId('create-event-fx-mode-predefined').props.onPress(); });
    expect(byId('create-event-fx-rate-label-required')).toBeDefined();
    expect(byId('create-event-fx-rate-label').props.accessibilityLabel).toBe('1 USD = ? INR, required');
  });

  it('marks the pool budget as required when pooling money', async () => {
    await mount();
    expect(byId('pool-target-label')).toBeUndefined();
    await act(async () => { byId('funding-pool').props.onPress(); });
    await act(async () => { byId('funder-sponsor').props.onPress(); });
    expect(byId('pool-target-label-required')).toBeDefined();
    expect(byId('pool-target-label').props.accessibilityLabel).toBe('Total budget (USD), required');
  });
});

describe('CreateEventScreen — any currency (TA-16)', () => {
  const { api } = jest.requireMock('../../api') as { api: { post: jest.Mock } };
  const { Alert } = jest.requireMock('react-native') as { Alert: { alert: jest.Mock } };
  const press = async (id: string) => { await act(async () => { byId(id).props.onPress(); }); };
  const type = async (id: string, text: string) => { await act(async () => { byId(id).props.onChangeText(text); }); };

  it('keeps the seven quick-pick chips and a "More…" chip', async () => {
    await mount();
    for (const code of ['USD', 'EUR', 'GBP', 'INR', 'JPY', 'AUD', 'CAD']) expect(byId(`create-event-currency-${code}`)).toBeDefined();
    expect(byId('create-event-currency-more')).toBeDefined();
    expect(byId('create-event-currency-USD').props.accessibilityState).toEqual({ selected: true });
  });

  it('creates an event in a currency picked from the searchable list', async () => {
    api.post.mockResolvedValue({ data: { id: 'evt-1' } });
    await mount();
    await type('create-event-name-input', 'Bali');
    await press('create-event-currency-more');
    await type('create-event-currency-search', 'rupiah');
    expect(byId('create-event-currency-option-IDR')).toBeDefined();
    expect(byId('create-event-currency-option-USD')).toBeUndefined();
    await press('create-event-currency-option-IDR');

    // The list closes and the picked currency shows as the selected chip.
    const sheetModal = renderer.root.findAll((n) => (n.type as unknown) === 'Modal'
      && n.findAll((m) => m.props.testID === 'create-event-currency-sheet').length > 0)[0];
    expect(sheetModal.props.visible).toBe(false);
    expect(byId('create-event-currency-IDR').props.accessibilityState).toEqual({ selected: true });
    expect(byId('create-event-currency-USD').props.accessibilityState).toEqual({ selected: false });

    await press('create-event-submit-button');
    expect(api.post).toHaveBeenCalledWith('/api/events', expect.objectContaining({ currency: 'IDR' }));
    expect(Alert.alert).toHaveBeenCalledWith('Success', '"Bali" created.');
  });

  it('offers every currency but the expense one for settlement, and resets it when they match', async () => {
    await mount();
    await press('create-event-settlement-more');
    expect(byId('create-event-settlement-option-USD')).toBeUndefined();
    await type('create-event-settlement-search', 'sgd');
    await press('create-event-settlement-option-SGD');
    expect(byId('create-event-settlement-SGD').props.accessibilityState).toEqual({ selected: true });
    expect(byId('create-event-fx-mode-predefined')).toBeDefined();

    // Choosing SGD as the expense currency too means settling in the same currency.
    await press('create-event-currency-more');
    await type('create-event-currency-search', 'SGD');
    await press('create-event-currency-option-SGD');
    expect(byId('create-event-settlement-same').props.accessibilityState).toEqual({ selected: true });
    expect(byId('create-event-settlement-SGD')).toBeUndefined();
    expect(byId('create-event-fx-mode-predefined')).toBeUndefined();
  });

  it('says when no currency matches and closes without changing anything', async () => {
    await mount();
    await press('create-event-currency-more');
    await type('create-event-currency-search', 'qqqq');
    expect(textOf(byId('create-event-currency-no-match'))).toContain('qqqq');
    await press('create-event-currency-close');
    expect(byId('create-event-currency-USD').props.accessibilityState).toEqual({ selected: true });
    // Reopening starts with a clear search.
    await press('create-event-currency-more');
    expect(byId('create-event-currency-search').props.value).toBe('');
  });
});
