import assert from 'node:assert/strict';
import { test } from 'node:test';
import { REASONS, reasonText, translateReason, type ReasonId } from '../src/index.ts';

const ids = Object.keys(REASONS) as ReasonId[];

test('every reason translates both ways and back', () => {
  for (const id of ids) {
    const needsValue = REASONS[id].en.includes('{0}');
    const en = reasonText(id, 'en', needsValue ? 'Acme (VN)' : undefined);
    const vi = reasonText(id, 'vi', needsValue ? 'Acme (VN)' : undefined);
    assert.equal(translateReason(en, 'vi'), vi, id);
    assert.equal(translateReason(vi, 'en'), en, id);
    assert.equal(translateReason(en, 'en'), en);
    assert.equal(translateReason(vi, 'vi'), vi);
  }
});

test('keeps the value (company, country, industry) when translating', () => {
  assert.equal(
    translateReason('Based in Vietnam, a country you target.', 'vi'),
    'Ở Vietnam, một quốc gia bạn nhắm tới.',
  );
});

test('text it does not know (the AI wording) comes back unchanged', () => {
  const own = 'Strong fit: the message names a clear budget.';
  assert.equal(translateReason(own, 'vi'), own);
  assert.equal(translateReason('', 'vi'), '');
});

test('both languages are different, so a reason is never ambiguous', () => {
  for (const id of ids) assert.notEqual(REASONS[id].en, REASONS[id].vi);
});
