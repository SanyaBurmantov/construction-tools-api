/**
 * Один ответ на «посчитай это не чаще, чем раз в N секунд».
 *
 * Такой кэш был написан руками в полутора десятках сервисов, и варианты
 * разошлись в том, что важно: одни кладут **промис** (пачка одновременных
 * запросов ждёт один расчёт), другие — готовое значение, и тогда всплеск
 * после истечения TTL запускает расчёт столько раз, сколько пришло запросов.
 * Здесь всегда промис, ошибка не запоминается, а число ключей ограничено.
 *
 * Без таймеров: протухшее не выбрасывается по будильнику, а перестаёт
 * отдаваться при чтении — открытый хэндл на весь процесс не нужен ни
 * продакшену, ни Jest.
 */
export class TtlCache<T> {
  private readonly ttlMs: number;
  private readonly maxEntries: number;
  /** Порядок вставки = порядок вытеснения. */
  private readonly entries = new Map<
    string,
    { at: number; value: Promise<T> }
  >();

  constructor(options: { ttlMs: number; maxEntries?: number }) {
    this.ttlMs = options.ttlMs;
    // Не меньше одной записи: при нуле или отрицательном значении цикл
    // вытеснения ниже удалял бы и только что посчитанное, а на отрицательном
    // крутился бы вечно (`delete(undefined)` размер уже не меняет).
    this.maxEntries = Math.max(1, Math.floor(options.maxEntries ?? 1));
  }

  /**
   * Свежее значение ключа, иначе — результат `compute()`, который до конца
   * TTL получат и все, кто спросит следом.
   *
   * `now` передаётся снаружи там, где его передаёт вызывающий (витрина
   * пробрасывает его в `brands.findAll(now)`, и тесты пользуются этим).
   */
  get(key: string, compute: () => Promise<T>, now = Date.now()): Promise<T> {
    const hit = this.entries.get(key);
    if (hit && now - hit.at < this.ttlMs) {
      // Перечитанное — самое свежее: переставляем в конец очереди вытеснения.
      this.entries.delete(key);
      this.entries.set(key, hit);
      return hit.value;
    }
    // Снимаем протухшую запись до расчёта, а не поверх неё: `Map.set`
    // существующего ключа оставляет его **на прежнем месте** очереди, так что
    // пересчитанный ключ вытеснялся бы первым, как самый старый — а при
    // синхронном броске из `compute()` протухшая запись осталась бы висеть.
    this.entries.delete(key);
    const entry = { at: now, value: compute() };
    this.entries.set(key, entry);
    // Неудачу не держим: следующий вызов считает заново, а не ждёт конца TTL.
    entry.value.catch(() => {
      if (this.entries.get(key) === entry) this.entries.delete(key);
    });
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value as string;
      this.entries.delete(oldest);
    }
    return entry.value;
  }

  /** Забыть ключ (без аргумента — все): следующий вызов посчитает заново. */
  invalidate(key?: string): void {
    if (key === undefined) this.entries.clear();
    else this.entries.delete(key);
  }
}

/** Кэш одного значения — самый частый случай: «пересчитывай не чаще TTL». */
export class TtlValue<T> {
  private readonly cache: TtlCache<T>;

  constructor(ttlMs: number) {
    this.cache = new TtlCache<T>({ ttlMs });
  }

  get(compute: () => Promise<T>, now = Date.now()): Promise<T> {
    return this.cache.get('', compute, now);
  }

  invalidate(): void {
    this.cache.invalidate();
  }
}
