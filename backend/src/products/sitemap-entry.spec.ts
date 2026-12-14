import {
  isCompleteCard,
  sitemapImage,
  sitemapLastmod,
  slimDoneAt,
} from './sitemap-entry';

const OWN =
  'https://storage-1339.s3hoster.by/gost-by-media/v/7d/7d31936cca4ce9b13180ec2a4a72bd73d4f03576';
const d = (iso: string) => new Date(iso);

describe('sitemapImage', () => {
  it('names the largest stored size of our copy', () => {
    expect(sitemapImage(`${OWN}/640.webp`)).toBe(`${OWN}/640.webp`);
    expect(sitemapImage(`${OWN}/320.webp`)).toBe(`${OWN}/320.webp`);
  });

  it('never names a deleted 1200', () => {
    expect(sitemapImage(`${OWN}/1200.webp`)).toBe(`${OWN}/640.webp`);
  });

  it('leaves out a supplier URL and an empty one', () => {
    expect(
      sitemapImage('https://content.tools.by/images/products/a.jpg'),
    ).toBeUndefined();
    expect(sitemapImage(null)).toBeUndefined();
  });
});

describe('sitemapLastmod', () => {
  const slim = d('2026-11-28T10:00:00Z');

  it('moves to the slimming for a copy stored before it', () => {
    expect(
      sitemapLastmod(
        d('2026-11-01T00:00:00Z'),
        d('2026-11-10T00:00:00Z'),
        slim,
      ),
    ).toEqual(slim);
  });

  it('keeps a later text change', () => {
    const text = d('2026-12-06T00:00:00Z');
    expect(sitemapLastmod(text, d('2026-11-10T00:00:00Z'), slim)).toEqual(text);
  });

  it('takes a copy stored after the slimming as it is', () => {
    const stored = d('2026-12-02T00:00:00Z');
    expect(sitemapLastmod(d('2026-11-01T00:00:00Z'), stored, slim)).toEqual(
      stored,
    );
  });

  it('is the text date without a stored photo, and the photo date without a text one', () => {
    const text = d('2026-11-01T00:00:00Z');
    expect(sitemapLastmod(text, null, slim)).toEqual(text);
    expect(sitemapLastmod(null, d('2026-12-02T00:00:00Z'), null)).toEqual(
      d('2026-12-02T00:00:00Z'),
    );
  });

  it('does not invent a slimming date that is not there yet', () => {
    const stored = d('2026-11-10T00:00:00Z');
    expect(sitemapLastmod(d('2026-11-01T00:00:00Z'), stored, null)).toEqual(
      stored,
    );
  });
});

describe('slimDoneAt', () => {
  it('reads the finished cursor only', () => {
    expect(slimDoneAt('done:2026-11-28T10:00:00.000Z')).toEqual(
      d('2026-11-28T10:00:00.000Z'),
    );
    expect(slimDoneAt('https://content.tools.by/x.jpg')).toBeNull();
    expect(slimDoneAt('done:nonsense')).toBeNull();
    expect(slimDoneAt(null)).toBeNull();
  });
});

describe('isCompleteCard', () => {
  it('is a card in stock with a photo and a description', () => {
    expect(isCompleteCard({ stockStatus: 'in_stock', listingRank: 3 })).toBe(
      true,
    );
    // A photo without text, sold out, or «уточняйте наличие» is not.
    expect(isCompleteCard({ stockStatus: 'in_stock', listingRank: 2 })).toBe(
      false,
    );
    expect(
      isCompleteCard({ stockStatus: 'out_of_stock', listingRank: 3 }),
    ).toBe(false);
    expect(isCompleteCard({ stockStatus: null, listingRank: 3 })).toBe(false);
  });
});
