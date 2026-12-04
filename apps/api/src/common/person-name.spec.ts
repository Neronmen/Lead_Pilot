import { personName } from './person-name';

describe('personName', () => {
  it.each([
    ['Ann', 'Lee', 'Ann Lee'],
    ['Ann', null, 'Ann'],
    [null, 'Lee', 'Lee'],
    ['', 'Lee', 'Lee'],
    [null, null, null],
    ['', '', null],
    [undefined, undefined, null],
  ])('%j + %j → %j', (first, last, expected) => {
    expect(personName(first, last)).toBe(expected);
  });
});
