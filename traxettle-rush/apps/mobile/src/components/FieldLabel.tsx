import React from 'react';
import { Text } from 'react-native';
import type { StyleProp, TextStyle } from 'react-native';
import { useTheme } from '../context/ThemeContext';

type Props = {
  label: string;
  required?: boolean;
  style?: StyleProp<TextStyle>;
  testID?: string;
};

/**
 * A form field label. Mandatory fields get a red asterisk; screen readers hear "<label>, required"
 * instead of "star".
 */
export function FieldLabel({ label, required = false, style, testID }: Props) {
  const { theme } = useTheme();
  return (
    <Text testID={testID} style={style} accessibilityLabel={required ? `${label}, required` : undefined}>
      {label}
      {required && (
        <Text testID={testID ? `${testID}-required` : undefined} style={{ color: theme.colors.error, fontWeight: '700' }}>
          {' *'}
        </Text>
      )}
    </Text>
  );
}
