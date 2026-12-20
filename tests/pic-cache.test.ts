import { test } from 'bun:test';
import assert from 'node:assert/strict';

import {
  addDays,
  addMonths,
  dateStringToDate,
  diffDaysInclusive,
  isValidDateString,
} from '../src/modules/integration/utils/cache-dates.js';

test('validates and offsets YYYY-MM-DD dates across month boundaries', () => {
  assert.equal(isValidDateString('2024-02-29'), true);
  assert.equal(isValidDateString('2025-02-29'), false);
  assert.equal(isValidDateString('2026-13-01'), false);
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(addMonths('2026-01-31', -1), '2025-12-31');
  assert.equal(addMonths('2026-03-31', -1), '2026-02-28');
  assert.equal(diffDaysInclusive('2026-12-10', '2026-12-17'), 8);
  assert.equal(dateStringToDate('2026-12-17').toISOString(), '2026-12-17T12:00:00.000Z');
});
