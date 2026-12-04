import React from 'react';
import { render, screen } from '@testing-library/react';
import { TraxettleThemeProvider } from '../../theme/ThemeProvider';
import { Label, RequiredMark } from '../../components/Input';

describe('RequiredMark', () => {
  test('renders a red asterisk hidden from assistive tech', () => {
    render(
      <TraxettleThemeProvider>
        <Label htmlFor="name">
          Name
          <RequiredMark dataTestId="name-required" />
        </Label>
      </TraxettleThemeProvider>,
    );

    const mark = screen.getByTestId('name-required');
    expect(mark.textContent).toBe('*');
    expect(mark.getAttribute('aria-hidden')).toBe('true');
    expect(mark.hasAttribute('data-required-mark')).toBe(true);
    expect(window.getComputedStyle(mark).color).not.toBe('');
  });

  test('works without a test id', () => {
    const { container } = render(
      <TraxettleThemeProvider>
        <RequiredMark />
      </TraxettleThemeProvider>,
    );
    expect(container.querySelector('[data-required-mark]')).not.toBeNull();
  });
});
