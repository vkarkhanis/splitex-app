import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';
import { spacing } from '../theme';

interface PinScreenLayoutProps {
  testID?: string;
  backgroundColor: string;
  children: React.ReactNode;
}

/**
 * The frame of the PIN screens (set a PIN, unlock). Their number pad has no Return key, so on a
 * short screen (the closed iPhone Duo, the smallest iPhones) it used to cover the button under the
 * fields, with no way to close it. Here the content moves up above the keyboard and scrolls if it
 * still doesn't fit, and a tap outside the fields, or a drag, closes the keyboard.
 */
export default function PinScreenLayout({ testID, backgroundColor, children }: PinScreenLayoutProps) {
  return (
    <KeyboardAvoidingView
      style={[styles.fill, { backgroundColor }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        testID={testID}
        style={styles.fill}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.xl,
  },
});
