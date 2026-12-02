/**
 * The PIN screens on short screens (the closed iPhone Duo, the smallest iPhones). Their number pad
 * has no Return key, and it used to cover the Continue / Unlock button with no way to close it.
 * Now the screens scroll above the keyboard, a tap outside closes it, and it closes by itself once
 * the PIN is complete.
 */
import React from 'react';
import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

const mockFocus = jest.fn();
jest.mock('react-native', () => {
  const R = require('react');
  const host = (name: string) => (props: any) => R.createElement(name, props, props.children);
  return {
    View: host('View'),
    Text: host('Text'),
    TextInput: R.forwardRef((props: any, ref: any) => {
      R.useImperativeHandle(ref, () => ({ focus: mockFocus }));
      return R.createElement('TextInput', props);
    }),
    ActivityIndicator: host('ActivityIndicator'),
    Pressable: host('Pressable'),
    Switch: host('Switch'),
    ScrollView: host('ScrollView'),
    KeyboardAvoidingView: host('KeyboardAvoidingView'),
    Keyboard: { dismiss: jest.fn() },
    Platform: { OS: 'ios' },
    StyleSheet: { create: (s: any) => s },
  };
});
jest.mock('../../context/ThemeContext', () => ({
  useTheme: () => ({ theme: { colors: new Proxy({}, { get: () => '#123456' }) } }),
}));
const mockSetupPin = jest.fn(async () => undefined);
const mockUnlockWithPin = jest.fn(async () => true);
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    setupPin: mockSetupPin,
    biometricsAvailable: false,
    biometricsEnabled: false,
    unlockWithBiometrics: jest.fn(async () => false),
    unlockWithPin: mockUnlockWithPin,
  }),
}));

import { Keyboard } from 'react-native';
import SetupPinScreen from '../../screens/SetupPinScreen';
import UnlockScreen from '../../screens/UnlockScreen';

function byTestId(tree: ReactTestRenderer, testID: string): ReactTestInstance {
  return tree.root.find((n) => typeof n.type === 'string' && n.props.testID === testID);
}

function hostParent(node: ReactTestInstance): ReactTestInstance | null {
  let p = node.parent;
  while (p && typeof p.type !== 'string') p = p.parent;
  return p;
}

async function render(element: Parameters<typeof create>[0]): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(element);
  });
  return tree;
}

async function type(tree: ReactTestRenderer, testID: string, value: string): Promise<void> {
  await act(async () => {
    byTestId(tree, testID).props.onChangeText(value);
  });
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe.each([
  ['Set PIN', () => <SetupPinScreen />, 'setup-pin-screen'],
  ['Unlock', () => <UnlockScreen />, 'unlock-screen'],
])('%s screen layout', (_name, element, screenId) => {
  it('scrolls above the keyboard, and a tap outside the fields or a drag closes it', async () => {
    const tree = await render(element());
    const scroll = byTestId(tree, screenId);
    expect(scroll.type).toBe('ScrollView');
    expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
    expect(scroll.props.keyboardDismissMode).toBe('on-drag');
    expect(scroll.props.contentContainerStyle).toMatchObject({ flexGrow: 1, justifyContent: 'center' });
    const frame = hostParent(scroll);
    expect(frame?.type).toBe('KeyboardAvoidingView');
    expect(frame?.props.behavior).toBe('padding');
  });
});

describe('Set PIN screen', () => {
  it('moves to the confirm field once the PIN has 4 digits, then closes the keyboard once the confirmation has', async () => {
    const tree = await render(<SetupPinScreen />);

    await type(tree, 'setup-pin-input', '123');
    expect(mockFocus).not.toHaveBeenCalled();
    await type(tree, 'setup-pin-input', '12a34');
    expect(byTestId(tree, 'setup-pin-input').props.value).toBe('1234');
    expect(mockFocus).toHaveBeenCalledTimes(1);
    expect(Keyboard.dismiss).not.toHaveBeenCalled();

    await type(tree, 'setup-pin-confirm-input', '123');
    expect(Keyboard.dismiss).not.toHaveBeenCalled();
    await type(tree, 'setup-pin-confirm-input', '1234');
    expect(Keyboard.dismiss).toHaveBeenCalledTimes(1);

    const submit = byTestId(tree, 'setup-pin-submit-button');
    expect(submit.props.disabled).toBe(false);
    await act(async () => {
      await submit.props.onPress();
    });
    expect(mockSetupPin).toHaveBeenCalledWith('1234', false);
  });

  it('doesn’t jump fields again when a complete PIN is edited without changing its length', async () => {
    const tree = await render(<SetupPinScreen />);
    await type(tree, 'setup-pin-input', '1234');
    await type(tree, 'setup-pin-input', '12345');
    expect(byTestId(tree, 'setup-pin-input').props.value).toBe('1234');
    expect(mockFocus).toHaveBeenCalledTimes(1);
  });
});

describe('Unlock screen', () => {
  it('closes the keyboard once the PIN has 4 digits, so Unlock can be tapped', async () => {
    const tree = await render(<UnlockScreen />);

    await type(tree, 'unlock-pin-input', '123');
    expect(Keyboard.dismiss).not.toHaveBeenCalled();
    await type(tree, 'unlock-pin-input', '1234');
    expect(Keyboard.dismiss).toHaveBeenCalledTimes(1);

    await act(async () => {
      await byTestId(tree, 'unlock-pin-submit-button').props.onPress();
    });
    expect(mockUnlockWithPin).toHaveBeenCalledWith('1234');
  });
});
