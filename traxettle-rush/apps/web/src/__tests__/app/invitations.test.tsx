/**
 * TA-17: the invitations page shows the list the user asked for last, even when an earlier,
 * slower request answers after it.
 */
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { ThemeProvider } from 'styled-components';
import type { DefaultTheme } from 'styled-components';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@traxettle/ui', () => {
  const R = jest.requireActual<typeof import('react')>('react');
  type Props = { children?: React.ReactNode; [key: string]: unknown };
  const el = (tag: string) => ({ children, ...props }: Props) => {
    delete props.$variant;
    return R.createElement(tag, props, children);
  };
  return {
    Button: el('button'), Card: el('div'), CardBody: el('div'), CardHeader: el('div'), CardTitle: el('h2'),
    CardSubtitle: el('div'), Badge: el('span'), EmptyState: el('div'), useToast: () => ({ push: jest.fn() }),
  };
});

type Pending = { url: string; resolve: (value: unknown) => void };
const pending: Pending[] = [];
const mockGet = jest.fn((url: string) => new Promise((resolve) => { pending.push({ url, resolve }); }));
jest.mock('../../utils/api', () => ({ api: { get: (url: string) => mockGet(url), post: jest.fn() } }));

import InvitationsPage from '../../app/invitations/page';

const theme = { colors: new Proxy({}, { get: () => '#123456' }), radii: { md: '8px' } } as unknown as DefaultTheme;
let container: HTMLDivElement;
let root: Root;

const buttonNamed = (name: string) => [...container.querySelectorAll('button')].find((b) => b.textContent === name);
const answer = async (url: string, data: unknown[]) => {
  const i = pending.findIndex((p) => p.url === url);
  expect(i).toBeGreaterThanOrEqual(0);
  const [p] = pending.splice(i, 1);
  await act(async () => { p.resolve({ data }); });
};

beforeEach(async () => {
  pending.length = 0;
  mockGet.mockClear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => { root.render(<ThemeProvider theme={theme}><InvitationsPage /></ThemeProvider>); });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const LATEST = '/api/invitations/my?filter=active&limit=5';
const ALL = '/api/invitations/my?filter=active';

describe('Invitations page', () => {
  it('keeps "all active" when the slower first load answers after the switch', async () => {
    expect(mockGet).toHaveBeenCalledWith(LATEST);
    await act(async () => { buttonNamed('See all active invitations')!.click(); });
    await answer(ALL, []);
    await answer(LATEST, []); // the stale first load arrives last
    expect(buttonNamed('Back to latest 5')).toBeDefined();
    expect(container.textContent).toContain('Showing all active invitations');
  });

  it('switches back and forth with one request per switch', async () => {
    await answer(LATEST, []);
    await act(async () => { buttonNamed('See all active invitations')!.click(); });
    await answer(ALL, []);
    expect(buttonNamed('Back to latest 5')).toBeDefined();
    await act(async () => { buttonNamed('Back to latest 5')!.click(); });
    await answer(LATEST, []);
    expect(buttonNamed('See all active invitations')).toBeDefined();
    expect(mockGet.mock.calls.map(([u]) => u)).toEqual([LATEST, ALL, LATEST]);
    expect(pending).toHaveLength(0);
  });
});
