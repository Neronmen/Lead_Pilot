import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ErrorCode, errorBodySchema, healthResponseSchema } from '../src/index.ts';

test('errorBodySchema accepts the envelope with and without details', () => {
  assert.ok(
    errorBodySchema.safeParse({ error: { code: ErrorCode.NOT_FOUND, message: 'Lead not found' } })
      .success,
  );
  assert.ok(
    errorBodySchema.safeParse({
      error: {
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Invalid body',
        details: [{ path: 'email' }],
      },
    }).success,
  );
});

test('errorBodySchema rejects a bare message or an empty code', () => {
  assert.equal(errorBodySchema.safeParse({ message: 'oops' }).success, false);
  assert.equal(errorBodySchema.safeParse({ error: { code: '', message: 'x' } }).success, false);
});

test('healthResponseSchema accepts ok and error results', () => {
  assert.ok(healthResponseSchema.safeParse({ status: 'ok', checks: {} }).success);
  assert.ok(
    healthResponseSchema.safeParse({
      status: 'error',
      checks: { database: { status: 'down', message: 'timeout' }, redis: { status: 'up' } },
    }).success,
  );
});

test('healthResponseSchema rejects unknown check statuses', () => {
  assert.equal(
    healthResponseSchema.safeParse({ status: 'ok', checks: { redis: { status: 'maybe' } } })
      .success,
    false,
  );
});

test('overviewSchema reads an older API answer without needsReview as 0', async () => {
  const { overviewSchema } = await import('../src/index.ts');
  const old = {
    leads: 1,
    rated: 1,
    junkPercent: 0,
    medianSecondsToFirstRating: 3,
    byTier: { HOT: 1, WARM: 0, COLD: 0, JUNK: 0 },
    byInfoLevel: { limited: 0, enough: 1, rich: 0 },
    daily: [],
    latestHot: [],
  };
  assert.equal(overviewSchema.parse(old).needsReview, 0);
  assert.equal(overviewSchema.parse({ ...old, needsReview: 4 }).needsReview, 4);
});
