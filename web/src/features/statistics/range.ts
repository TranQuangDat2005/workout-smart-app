import { useState } from 'react';

export type RangePreset = 'all' | '7' | '30' | '90' | 'custom';
export interface StatsWindow { from: string; to: string }

export interface StatsRangeState extends StatsWindow {
  preset: RangePreset;
  setPreset: (preset: RangePreset) => void;
  customFrom: string;
  customTo: string;
  setCustomFrom: (value: string) => void;
  setCustomTo: (value: string) => void;
  /** Both bounds are present; the range may still be reversed. */
  complete: boolean;
  validRange: boolean;
}

export function isoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function presetRange(preset: Exclude<RangePreset, 'custom'>, today = new Date()): StatsWindow {
  if (preset === 'all') return { from: '0001-01-01', to: '9999-12-31' };
  const from = new Date(today);
  from.setDate(from.getDate() - Number(preset) + 1);
  return { from: isoDate(from), to: isoDate(today) };
}

export function isValidRange({ from, to }: StatsWindow): boolean {
  const calendarDate = (s: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || s.startsWith('0000')) return false;
    const date = new Date(s + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === s;
  };
  return from <= to && calendarDate(from) && calendarDate(to);
}

/** Range selection shared by both statistics pages. */
export function useStatsRange(now = new Date()): StatsRangeState {
  const [preset, setPreset] = useState<RangePreset>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const bounds = preset === 'custom' ? { from: customFrom, to: customTo } : presetRange(preset, now);
  return {
    from: bounds.from,
    to: bounds.to,
    preset,
    setPreset,
    customFrom,
    customTo,
    setCustomFrom,
    setCustomTo,
    complete: Boolean(bounds.from && bounds.to),
    validRange: isValidRange(bounds),
  };
}
