import { ArticleSection } from '@prisma/client';
import {
  articlePath,
  changedPaths,
  isArticleSlug,
  nearestFirst,
  relatedByBranch,
  nextPublishedAt,
} from './article-rules';

describe('article rules', () => {
  it('puts each section under its own prefix', () => {
    expect(articlePath(ArticleSection.REFERENCE, 'din-933')).toBe(
      '/spravochnik/din-933',
    );
    expect(articlePath(ArticleSection.GUIDE, 'osnashchenie-sto')).toBe(
      '/stati/osnashchenie-sto',
    );
  });

  it('accepts only lowercase hyphenated slugs', () => {
    expect(isArticleSlug('din-933-gost-7798')).toBe(true);
    expect(isArticleSlug('DIN-933')).toBe(false);
    expect(isArticleSlug('din--933')).toBe(false);
    expect(isArticleSlug('-din')).toBe(false);
    expect(isArticleSlug('din-')).toBe(false);
    expect(isArticleSlug('дин-933')).toBe(false);
    expect(isArticleSlug('din/933')).toBe(false);
    expect(isArticleSlug('')).toBe(false);
    expect(isArticleSlug('a'.repeat(121))).toBe(false);
  });

  it('dates the first publication and keeps that date', () => {
    const now = new Date('2026-12-02T10:00:00Z');
    const first = new Date('2026-11-01T10:00:00Z');
    expect(nextPublishedAt(null, false, now)).toBeNull();
    expect(nextPublishedAt(null, true, now)).toEqual(now);
    expect(
      nextPublishedAt({ isPublished: false, publishedAt: null }, true, now),
    ).toEqual(now);
    // Unpublished for a fix and back: still the first date.
    expect(
      nextPublishedAt({ isPublished: false, publishedAt: first }, true, now),
    ).toEqual(first);
    expect(
      nextPublishedAt({ isPublished: true, publishedAt: first }, false, now),
    ).toEqual(first);
  });

  it('pings the article, its list and an address it left', () => {
    const live = {
      section: ArticleSection.REFERENCE,
      slug: 'din-933',
      isPublished: true,
    };
    expect(changedPaths(null, live)).toEqual([
      '/spravochnik/din-933',
      '/spravochnik',
    ]);
    expect(changedPaths(null, { ...live, isPublished: false })).toEqual([]);
    expect(
      changedPaths(live, {
        ...live,
        section: ArticleSection.GUIDE,
        slug: 'bolty',
      }),
    ).toEqual([
      '/spravochnik/din-933',
      '/spravochnik',
      '/stati/bolty',
      '/stati',
    ]);
    // Taken down: the old address is re-read so it drops out of the index.
    expect(changedPaths(live, { ...live, isPublished: false })).toEqual([
      '/spravochnik/din-933',
      '/spravochnik',
    ]);
  });

  it('puts the article about the nearest category first', () => {
    const chain = ['leaf', 'din-933', 'metric', 'fasteners'];
    const rows = [
      { slug: 'tables', categoryIds: ['metric'] },
      { slug: 'guide', categoryIds: ['fasteners', 'other'] },
      { slug: 'din-933', categoryIds: ['other', 'din-933'] },
      { slug: 'sizes', categoryIds: ['metric'] },
    ];
    expect(nearestFirst(rows, chain).map((r) => r.slug)).toEqual([
      'din-933',
      'tables',
      'sizes',
      'guide',
    ]);
  });

  it('reads on within the same branch, nearest first, and never by freshness', () => {
    const parents = new Map<string, string | null>([
      ['hand', null],
      ['wrenches', 'hand'],
      ['torque', 'wrenches'],
      ['sockets', 'hand'],
      ['compressors', null],
      ['piston', 'compressors'],
    ]);
    const rows = [
      { slug: 'blowers', categoryIds: ['compressors'] },
      { slug: 'sockets', categoryIds: ['sockets'] },
      { slug: 'wrenches', categoryIds: ['wrenches'] },
      { slug: 'torque', categoryIds: ['torque'] },
      { slug: 'untagged', categoryIds: [] },
    ];
    const slugs = (own: string[]) =>
      relatedByBranch(own, rows, parents).map((row) => row.slug);
    expect(slugs(['torque'])).toEqual(['torque', 'wrenches']);
    // Общий только корень — не тема; но свой корневой раздел — тема.
    expect(slugs(['piston'])).toEqual([]);
    expect(slugs(['compressors'])).toEqual(['blowers']);
    expect(slugs(['gone'])).toEqual([]);
  });
});
