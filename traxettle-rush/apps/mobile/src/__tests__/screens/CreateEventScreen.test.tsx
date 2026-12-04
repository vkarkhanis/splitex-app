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
