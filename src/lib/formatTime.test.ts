import { expect, test } from 'vitest';
import { formatTime } from './formatTime';

test.each([
  [0, '0:00'],
  [0.999, '0:00'],
  [1, '0:01'],
  [59.999, '0:59'],
  [60, '1:00'],
  [65, '1:05'],
  [200, '3:20'],
  [600, '10:00'],
  [3599.999, '59:59'],
  [3600, '1:00:00'],
  [3661.5, '1:01:01'],
  [36000, '10:00:00'],
])('issue 14 AC3: %s seconds reads as %s', (seconds, text) => {
  expect(formatTime(seconds)).toBe(text);
});

test.each([-1, NaN, Infinity])('issue 14 AC3: %s seconds reads as 0:00', (seconds) => {
  expect(formatTime(seconds)).toBe('0:00');
});
