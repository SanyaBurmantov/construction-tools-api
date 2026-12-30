import type { PrismaService } from '../../prisma/prisma.service';
import type { RecommendationsService } from './recommendations.service';
import {
  SIMILAR_BATCH,
  SIMILAR_REST_MS,
  SimilarRefreshService,
} from './similar-refresh.service';

describe('SimilarRefreshService', () => {
  afterEach(() => jest.useRealTimers());

  const build = (staleCount: number) => {
    const queryRaw = jest.fn(() =>
      Promise.resolve(
        Array.from({ length: staleCount }, (_, i) => ({ id: `${i}` })),
      ),
    );
    const executeRaw = jest.fn(() => Promise.resolve(0));
    const service = new SimilarRefreshService(
      {
        $queryRaw: queryRaw,
        $executeRaw: executeRaw,
      } as unknown as PrismaService,
      {
        refreshSimilar: jest.fn(() => Promise.resolve(true)),
      } as unknown as RecommendationsService,
    );
    return { service, queryRaw, executeRaw };
  };

  it('rests after a batch that was not full, then looks again', async () => {
    jest.useFakeTimers();
    const { service, queryRaw } = build(3);
    expect(await service.tick()).toBe(3);
    expect(await service.tick()).toBe(0);
    expect(queryRaw).toHaveBeenCalledTimes(1);
    jest.setSystemTime(Date.now() + SIMILAR_REST_MS);
    expect(await service.tick()).toBe(3);
  });

  it('goes on without a rest while there is a queue; cleans up hourly', async () => {
    const { service, queryRaw, executeRaw } = build(SIMILAR_BATCH);
    await service.tick();
    await service.tick();
    expect(queryRaw).toHaveBeenCalledTimes(2);
    expect(executeRaw).toHaveBeenCalledTimes(1);
  });
});
