import { TrafficService } from './traffic.service';
import type { PageViewDto } from './traffic.dto';

describe('TrafficService.record — what is kept as the referrer', () => {
  const create = jest.fn();
  const service = new TrafficService({ pageView: { create } } as never);
  const agent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0';
  const saved = async (dto: Partial<PageViewDto>) => {
    create.mockClear();
    await service.record(
      { path: '/product/x', status: 200, entry: false, ...dto },
      agent,
      'gost.by',
    );
    const [[arg]] = create.mock.calls as Array<
      [{ data: { referrer: string | null } }]
    >;
    return arg.data.referrer;
  };

  it('keeps our previous page as a path for a move into a card', async () => {
    expect(
      await saved({ referrer: 'https://gost.by/catalog/bury?page=2' }),
    ).toBe('/catalog/bury');
  });

  it('keeps nothing for a later page with someone else’s referrer', async () => {
    expect(await saved({ referrer: 'https://www.google.com/' })).toBeNull();
  });

  it('keeps the external host on an entry, never our own page', async () => {
    expect(
      await saved({ entry: true, referrer: 'https://www.google.com/search' }),
    ).toBe('www.google.com');
    expect(
      await saved({ entry: true, referrer: 'https://gost.by/catalog' }),
    ).toBeNull();
  });

  it('keeps the full address that led to a 404', async () => {
    expect(
      await saved({ status: 404, referrer: 'https://gost.by/catalog/old?a=1' }),
    ).toBe('https://gost.by/catalog/old?a=1');
  });
});
