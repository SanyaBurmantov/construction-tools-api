import { TAXONOMY_MERGES, taxonomyMergeProblems } from './taxonomy-merges';

describe('TAXONOMY_MERGES', () => {
  // The list moves products and mints 301s, so a broken rule must fail here
  // rather than at 03:45. Every pathKey in it was read off production on
  // 2026-12-04 (`GET /admin/categories`): all 21 sources and their targets
  // existed, and every target already had its own description.
  it('is a consistent list', () => {
    expect(taxonomyMergeProblems()).toEqual([]);
  });

  it('has a reason for every rule', () => {
    for (const rule of TAXONOMY_MERGES) {
      expect(rule.why.length).toBeGreaterThan(10);
    }
  });

  it('never merges a parent into its own child or back', () => {
    for (const { from, into } of TAXONOMY_MERGES) {
      expect(into.startsWith(`${from}/`)).toBe(false);
      expect(from.startsWith(`${into}/`)).toBe(false);
    }
  });

  describe('taxonomyMergeProblems', () => {
    it('catches a rule whose source is another rule’s target', () => {
      expect(
        taxonomyMergeProblems([
          { from: 'a', into: 'b', why: 'x' },
          { from: 'b', into: 'c', why: 'x' },
        ]),
      ).toContain('b: и источник, и цель другого правила');
    });

    it('lets a merge target be moved afterwards — that is not a chain', () => {
      expect(
        taxonomyMergeProblems([
          { from: 'a/twin', into: 'b/keys', why: 'x' },
          { from: 'b/keys', into: 'a', why: 'x', asChild: true },
        ]),
      ).toEqual([]);
    });

    it('catches a merge into its own subtree', () => {
      expect(
        taxonomyMergeProblems([{ from: 'a', into: 'a/b', why: 'x' }]),
      ).toContain('a: цель внутри сливаемой ветки');
    });

    it('catches a repeated source and a slug that is not a pathKey', () => {
      const problems = taxonomyMergeProblems([
        { from: 'a', into: 'b', why: 'x' },
        { from: 'a', into: 'c', why: 'x' },
        { from: 'Ключи/Головки', into: 'd', why: 'x' },
      ]);
      expect(problems).toContain('a: правило повторяется');
      expect(problems).toContain('Ключи/Головки: не похоже на pathKey');
    });
  });
});
