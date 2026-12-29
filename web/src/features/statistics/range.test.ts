import { isoDate, isValidRange, presetRange } from './range';

test('formats local dates and expands presets inclusive of today', () => {
  const today = new Date(2026, 10, 28, 9, 30);
  expect(isoDate(today)).toBe('2026-11-28');
  expect(isoDate(new Date(2026, 0, 5))).toBe('2026-01-05');
  expect(presetRange('all', today)).toEqual({ from: '0001-01-01', to: '9999-12-31' });
  expect(presetRange('7', today)).toEqual({ from: '2026-11-22', to: '2026-11-28' });
  expect(presetRange('30', new Date(2026, 2, 15))).toEqual({ from: '2026-02-14', to: '2026-03-15' });
  expect(presetRange('90', today)).toEqual({ from: '2026-08-31', to: '2026-11-28' });
});

test('accepts a custom range only when both bounds are present and ordered', () => {
  expect(isValidRange({ from: '2026-11-23', to: '2026-11-23' })).toBe(true);
  expect(isValidRange({ from: '2026-11-23', to: '2026-11-24' })).toBe(true);
  expect(isValidRange({ from: '2026-11-25', to: '2026-11-24' })).toBe(false);
  expect(isValidRange({ from: '2026-02-29', to: '2026-03-02' })).toBe(false);
  expect(isValidRange({ from: '2024-02-29', to: '2024-03-02' })).toBe(true);
  expect(isValidRange({ from: '', to: '2026-11-24' })).toBe(false);
  expect(isValidRange({ from: '2026-11-24', to: '' })).toBe(false);
});
