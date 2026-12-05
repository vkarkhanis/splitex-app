'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import { POPULAR_CURRENCIES, currenciesPopularFirst, currencyLabel, searchCurrencies } from '@traxettle/shared';
import type { CurrencyInfo } from '@traxettle/shared';

/**
 * TA-16: a currency picker you can type into. Closed, it shows the chosen currency
 * ("SGD — Singapore Dollar"). Opened, the quick picks come first, then every other ISO 4217
 * currency; typing filters by code or name. Follows the ARIA combobox pattern: arrow keys move,
 * Enter picks, Escape closes without changing anything.
 */
export interface CurrencySelectProps {
  id: string;
  value: string;
  onChange: (code: string) => void;
  dataTestId: string;
  /** Offers a blank choice with this label (e.g. "Same as expense currency"). */
  emptyLabel?: string;
  disabled?: boolean;
  required?: boolean;
}

/** A row of the list: the blank choice, a group heading, or a currency. */
type Row =
  | { kind: 'none' }
  | { kind: 'heading'; label: string }
  | { kind: 'currency'; currency: CurrencyInfo };

const ALL_POPULAR_FIRST = currenciesPopularFirst();
const POPULAR_COUNT = POPULAR_CURRENCIES.length;

/** The rows shown for a query: grouped when browsing, a flat best-first list when searching. */
export function currencyRows(query: string, emptyLabel?: string): Row[] {
  if (query.trim()) {
    return searchCurrencies(query, ALL_POPULAR_FIRST).map((currency) => ({ kind: 'currency', currency }));
  }
  return [
    ...(emptyLabel ? [{ kind: 'none' } as Row] : []),
    { kind: 'heading', label: 'Popular' },
    ...ALL_POPULAR_FIRST.slice(0, POPULAR_COUNT).map((currency) => ({ kind: 'currency', currency }) as Row),
    { kind: 'heading', label: 'All currencies' },
    ...ALL_POPULAR_FIRST.slice(POPULAR_COUNT).map((currency) => ({ kind: 'currency', currency }) as Row),
  ];
}

const Wrap = styled.div`
  position: relative;
`;

const Control = styled.input`
  width: 100%;
  box-sizing: border-box;
  border-radius: ${(p) => p.theme.radii?.md ?? '8px'};
  padding: 11px 32px 11px 14px;
  font-size: 14px;
  font-family: inherit;
  border: 1px solid ${(p) => p.theme.colors.border};
  background-color: ${(p) => p.theme.colors.surface};
  color: ${(p) => p.theme.colors.text};
  outline: none;
  cursor: pointer;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath fill='%23666' d='M6 8L1 3h10z'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 12px center;

  &::placeholder {
    color: ${(p) => p.theme.colors.text};
  }
  &[aria-expanded='true']::placeholder {
    color: ${(p) => p.theme.colors.muted};
  }
  &:hover:not(:focus):not(:disabled) {
    border-color: ${(p) => p.theme.colors.borderHover};
  }
  &:focus {
    border-color: ${(p) => p.theme.colors.primary};
    box-shadow: 0 0 0 3px ${(p) => p.theme.colors.infoBg};
    cursor: text;
  }
  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
`;

/** The list's height; it opens upwards when there isn't this much room below the field. */
const LIST_MAX_HEIGHT = 280;

const List = styled.ul<{ $up: boolean }>`
  position: absolute;
  z-index: 20;
  left: 0;
  right: 0;
  ${(p) => (p.$up ? 'bottom' : 'top')}: calc(100% + 4px);
  max-height: ${LIST_MAX_HEIGHT}px;
  overflow-y: auto;
  margin: 0;
  padding: 4px 0;
  list-style: none;
  border: 1px solid ${(p) => p.theme.colors.border};
  border-radius: ${(p) => p.theme.radii?.md ?? '8px'};
  background: ${(p) => p.theme.colors.surface};
  box-shadow: ${(p) => p.theme.shadows?.md ?? '0 8px 24px rgba(0, 0, 0, 0.12)'};
`;

const Heading = styled.li`
  padding: 8px 12px 4px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: ${(p) => p.theme.colors.muted};
`;

const Option = styled.li<{ $active: boolean; $selected: boolean }>`
  padding: 8px 12px;
  font-size: 14px;
  cursor: pointer;
  color: ${(p) => (p.$selected ? p.theme.colors.primary : p.theme.colors.text)};
  font-weight: ${(p) => (p.$selected ? 600 : 400)};
  background: ${(p) => (p.$active ? p.theme.colors.infoBg : 'transparent')};
`;

const Empty = styled.li`
  padding: 10px 12px;
  font-size: 13px;
  color: ${(p) => p.theme.colors.muted};
`;

export function CurrencySelect({ id, value, onChange, dataTestId, emptyLabel, disabled, required }: CurrencySelectProps) {
  const listId = `${useId().replace(/:/g, '')}-${id}-listbox`;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(-1);
  const [up, setUp] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const rows = useMemo(() => currencyRows(query, emptyLabel), [query, emptyLabel]);
  /** Indexes of the rows that can be picked (not headings). */
  const pickable = useMemo(() => rows.flatMap((r, i) => (r.kind === 'heading' ? [] : [i])), [rows]);
  const rowValue = (r: Row) => (r.kind === 'currency' ? r.currency.code : '');
  const shown = value ? currencyLabel(value) : emptyLabel || '';

  // When the list opens or the query changes, start on the chosen currency, or the best match.
  useEffect(() => {
    if (!open) return;
    const selected = query.trim() ? -1 : rows.findIndex((r) => r.kind !== 'heading' && rowValue(r) === value);
    setActive(selected >= 0 ? selected : pickable[0] ?? -1);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on open / new results
  }, [open, rows]);

  useEffect(() => {
    if (!open || active < 0) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-row="${active}"]`);
    el?.scrollIntoView?.({ block: 'nearest' });
  }, [open, active]);

  const openList = () => {
    if (open) return;
    const rect = wrapRef.current?.getBoundingClientRect();
    const below = rect ? window.innerHeight - rect.bottom : Infinity;
    const above = rect ? rect.top : 0;
    setUp(below < LIST_MAX_HEIGHT + 8 && above > below);
    setOpen(true);
  };

  const close = () => {
    setOpen(false);
    setQuery('');
  };

  const pick = (row: Row) => {
    onChange(rowValue(row));
    close();
  };

  const move = (step: 1 | -1) => {
    if (pickable.length === 0) return;
    const at = pickable.indexOf(active);
    const next = at < 0 ? (step === 1 ? 0 : pickable.length - 1) : Math.min(pickable.length - 1, Math.max(0, at + step));
    setActive(pickable[next]);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) { openList(); return; }
      move(e.key === 'ArrowDown' ? 1 : -1);
    } else if (e.key === 'Enter') {
      // Never submit the form from here.
      e.preventDefault();
      if (!open) { openList(); return; }
      const row = rows[active];
      if (row && row.kind !== 'heading') pick(row);
    } else if (e.key === 'Escape') {
      if (open) { e.preventDefault(); close(); }
    } else if (e.key === 'Tab') {
      close();
    }
  };

  const optionId = (i: number) => `${listId}-opt-${i}`;

  return (
    <Wrap ref={wrapRef}>
      <Control
        id={id}
        data-testid={dataTestId}
        data-value={value}
        type="text"
        role="combobox"
        autoComplete="off"
        spellCheck={false}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
        aria-required={required ? 'true' : undefined}
        // Closed, the chosen currency reads as the value; open, it stays as the hint while typing.
        value={open ? query : shown}
        placeholder={open ? `${shown ? `${shown} · ` : ''}Type to search` : shown}
        disabled={disabled}
        onFocus={openList}
        onClick={openList}
        onBlur={close}
        onChange={(e) => { setQuery(e.target.value); openList(); }}
        onKeyDown={onKeyDown}
      />
      {open && (
        <List id={listId} role="listbox" ref={listRef} $up={up} data-testid={`${dataTestId}-listbox`} aria-label="Currencies">
          {rows.length === 0 && <Empty data-testid={`${dataTestId}-no-match`}>No currency matches “{query.trim()}”</Empty>}
          {rows.map((row, i) => {
            if (row.kind === 'heading') return <Heading key={`h-${row.label}`} role="presentation">{row.label}</Heading>;
            const code = rowValue(row);
            const selected = code === value;
            return (
              <Option
                key={code || 'none'}
                id={optionId(i)}
                data-row={i}
                data-testid={`${dataTestId}-option-${code || 'none'}`}
                role="option"
                aria-selected={selected}
                $active={i === active}
                $selected={selected}
                // Keep focus in the input so the blur doesn't close the list before the click lands.
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(row)}
              >
                {row.kind === 'none' ? emptyLabel : currencyLabel(code)}
              </Option>
            );
          })}
        </List>
      )}
    </Wrap>
  );
}
