import { TtlCache, TtlValue } from './ttl-cache';

describe('TtlCache', () => {
  it('computes once per TTL and shares the answer', async () => {
    const cache = new TtlCache<number>({ ttlMs: 1_000 });
    const compute = jest.fn(() => Promise.resolve(7));

    await expect(cache.get('k', compute, 0)).resolves.toBe(7);
    await expect(cache.get('k', compute, 999)).resolves.toBe(7);
    expect(compute).toHaveBeenCalledTimes(1);

    await expect(cache.get('k', compute, 1_000)).resolves.toBe(7);
    expect(compute).toHaveBeenCalledTimes(2);
  });

  it('shares one computation with concurrent callers', async () => {
    const cache = new TtlCache<number>({ ttlMs: 1_000 });
    let resolve!: (value: number) => void;
    const compute = jest.fn(
      () => new Promise<number>((done) => (resolve = done)),
    );

    const both = Promise.all([
      cache.get('k', compute, 0),
      cache.get('k', compute, 0),
    ]);
    resolve(42);

    await expect(both).resolves.toEqual([42, 42]);
    // Главное отличие от кэша готовых значений: второй вызов не запускает
    // второй расчёт, пока первый ещё идёт.
    expect(compute).toHaveBeenCalledTimes(1);
  });

  it('does not remember a failure', async () => {
    const cache = new TtlCache<number>({ ttlMs: 1_000 });
    const compute = jest
      .fn<Promise<number>, []>()
      .mockRejectedValueOnce(new Error('db down'))
      .mockResolvedValueOnce(5);

    await expect(cache.get('k', compute, 0)).rejects.toThrow('db down');
    await expect(cache.get('k', compute, 1)).resolves.toBe(5);
    expect(compute).toHaveBeenCalledTimes(2);
  });

  it('keeps at most maxEntries keys, the least recently read going first', async () => {
    const cache = new TtlCache<string>({ ttlMs: 1_000, maxEntries: 2 });
    const compute = (value: string) => jest.fn(() => Promise.resolve(value));
    const a = compute('a');
    const b = compute('b');
    const c = compute('c');

    await cache.get('a', a, 0);
    await cache.get('b', b, 0);
    // Перечитали «a» — теперь первым вытесняется «b».
    await cache.get('a', a, 1);
    await cache.get('c', c, 2);

    await cache.get('a', a, 3);
    expect(a).toHaveBeenCalledTimes(1);
    await cache.get('b', b, 3);
    expect(b).toHaveBeenCalledTimes(2);
  });

  /**
   * `Map.set` существующего ключа оставляет его на прежнем месте очереди, так
   * что пересчёт протухшего ключа не делал его «свежим» для вытеснения: при
   * двух местах следующая вставка выбрасывала именно его.
   */
  it('moves a recomputed stale key to the back of the queue', async () => {
    const cache = new TtlCache<string>({ ttlMs: 100, maxEntries: 2 });
    const a = jest.fn(() => Promise.resolve('a'));
    const b = jest.fn(() => Promise.resolve('b'));
    const c = jest.fn(() => Promise.resolve('c'));

    await cache.get('a', a, 0);
    await cache.get('b', b, 0);
    // «a» протухла и пересчитана — теперь она свежее «b».
    await cache.get('a', a, 150);
    expect(a).toHaveBeenCalledTimes(2);
    // Третий ключ вытесняет «b», а не только что пересчитанную «a».
    await cache.get('c', c, 150);

    await cache.get('a', a, 200);
    expect(a).toHaveBeenCalledTimes(2);
    await cache.get('b', b, 200);
    expect(b).toHaveBeenCalledTimes(2);
  });

  it('drops the stale entry even when compute throws synchronously', async () => {
    const cache = new TtlCache<number>({ ttlMs: 100, maxEntries: 2 });
    await cache.get('k', () => Promise.resolve(1), 0);

    expect(() =>
      cache.get(
        'k',
        () => {
          throw new Error('boom');
        },
        150,
      ),
    ).toThrow('boom');

    // Ключа в кэше больше нет: место занято не мусором, и следующий вызов
    // считает заново.
    const after = jest.fn(() => Promise.resolve(2));
    await expect(cache.get('k', after, 151)).resolves.toBe(2);
    expect(after).toHaveBeenCalledTimes(1);
  });

  it('keeps at least one entry whatever maxEntries says', async () => {
    for (const maxEntries of [0, -5, 0.5]) {
      const cache = new TtlCache<number>({ ttlMs: 1_000, maxEntries });
      const compute = jest.fn(() => Promise.resolve(1));
      await expect(cache.get('k', compute, 0)).resolves.toBe(1);
      // Запись пережила вытеснение — цикл не съел её и не завис.
      await expect(cache.get('k', compute, 1)).resolves.toBe(1);
      expect(compute).toHaveBeenCalledTimes(1);
    }
  });

  it('forgets one key or all of them on demand', async () => {
    const cache = new TtlCache<number>({ ttlMs: 1_000, maxEntries: 2 });
    const a = jest.fn(() => Promise.resolve(1));
    const b = jest.fn(() => Promise.resolve(2));

    await cache.get('a', a, 0);
    await cache.get('b', b, 0);
    cache.invalidate('a');
    await cache.get('a', a, 0);
    await cache.get('b', b, 0);
    expect(a).toHaveBeenCalledTimes(2);
    expect(b).toHaveBeenCalledTimes(1);

    cache.invalidate();
    await cache.get('b', b, 0);
    expect(b).toHaveBeenCalledTimes(2);
  });

  it('holds no timer, so a process with a cache can still exit', () => {
    const before = process.getActiveResourcesInfo().length;
    const cache = new TtlCache<number>({ ttlMs: 1_000 });
    void cache.get('k', () => Promise.resolve(1), 0);
    expect(process.getActiveResourcesInfo().length).toBe(before);
  });
});

describe('TtlValue', () => {
  it('is the one-value case of the same cache', async () => {
    const value = new TtlValue<string>(1_000);
    const compute = jest.fn(() => Promise.resolve('tree'));

    await expect(value.get(compute, 0)).resolves.toBe('tree');
    await expect(value.get(compute, 500)).resolves.toBe('tree');
    expect(compute).toHaveBeenCalledTimes(1);

    value.invalidate();
    await expect(value.get(compute, 500)).resolves.toBe('tree');
    expect(compute).toHaveBeenCalledTimes(2);
  });
});
