import {
  addDaysIso,
  diffDaysIso,
  isLibrarianEmployee,
  normalizeEmployeeNo,
} from './library.service';

describe('library.service helpers', () => {
  it('identifies only Harshani (Emp No 147) as the Librarian', () => {
    expect(isLibrarianEmployee('147')).toBe(true);
    expect(isLibrarianEmployee('0147')).toBe(true);
    expect(isLibrarianEmployee(' 147 ')).toBe(true);
    expect(isLibrarianEmployee('167')).toBe(false);
    expect(isLibrarianEmployee('41')).toBe(false);
    expect(isLibrarianEmployee(null)).toBe(false);
    expect(isLibrarianEmployee(undefined)).toBe(false);
  });

  it('normalizes employee numbers cleanly', () => {
    expect(normalizeEmployeeNo('00147')).toBe('147');
    expect(normalizeEmployeeNo('SO-102')).toBe('SO-102');
    expect(normalizeEmployeeNo('')).toBe('');
  });

  it('computes due dates and durations accurately', () => {
    expect(addDaysIso('2026-12-25', 14)).toBe('2027-01-08');
    expect(addDaysIso('2026-12-25', 1)).toBe('2026-12-26');
    expect(diffDaysIso('2026-12-25', '2026-12-26')).toBe(1);
    expect(diffDaysIso('2026-12-26', '2026-12-25')).toBe(-1);
  });
});
