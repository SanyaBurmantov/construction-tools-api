import {
  driveSizes,
  placementFor,
  type PlacementNeighbour,
} from './fallback-placement';

/** Neighbours as the trigram query returns them; names from prod, 2026-12-14. */
const near = (
  rows: Array<[name: string, category: string, similarity?: number]>,
): PlacementNeighbour[] =>
  rows.map(([name, category, similarity = 0.5]) => ({
    name,
    categoryId: category,
    categoryName: category,
    similarity,
  }));

describe('placementFor', () => {
  it('follows the namesakes when they agree', () => {
    const neighbours = near([
      ['Чехол на подголовник BLACK AUDI (2шт)', 'Чехлы на подголовник'],
      ['Чехол на подголовник WHITE BMW (2шт)', 'Чехлы на подголовник'],
      ['Чехол на подголовник BLACK VW (2шт)', 'Чехлы на подголовник'],
      ['Чехол на руль кожаный', 'Чехлы на руль'],
    ]);
    expect(
      placementFor('Чехол на подголовник BLACK OPEL (2шт)', neighbours),
    ).toEqual({
      categoryId: 'Чехлы на подголовник',
      categoryName: 'Чехлы на подголовник',
      votes: 3,
    });
  });

  it('counts only the same kind of item', () => {
    // «Набор» is packaging: the head noun is «головок» on both sides, and the
    // keys and the case beside them do not vote.
    const neighbours = near([
      ['Набор головок ударных глубоких 8пр 3/4"', '3/4"'],
      ['Набор головок ударных 10пр 3/4"', '3/4"'],
      ['Набор головок 12пр 3/4" в кейсе', '3/4"'],
      ['Набор ключей 3/4"', 'Наборы ключей'],
      ['Кейс для набора головок 3/4"', 'Хранение инструмента'],
    ]);
    expect(
      placementFor(
        "Набор головок ударных глубоких,10пр. 3/4''12гр.(17,19,22,24мм)",
        neighbours,
      )?.categoryId,
    ).toBe('3/4"');
  });

  it('leaves a short name alone — it says what, not what for', () => {
    const neighbours = near([
      ['Прокладка (к-т) для пневмогайковерта NP16130', 'Гайковерты'],
      ['Прокладка (к-т) для пневмогайковерта NP16120', 'Гайковерты'],
      ['Прокладка (к-т) для пневмогайковерта NP16110', 'Гайковерты'],
    ]);
    expect(placementFor('Прокладка ( к-т)', neighbours)).toBeNull();
    expect(placementFor('Втулка Б', neighbours)).toBeNull();
  });

  it('never puts a product on the shelf of another drive size', () => {
    const neighbours = near([
      ["Вороток Т-образный ударный Cr-Mo 250мм, 1/2''", '1/2" Воротки'],
      ["Вороток Т-образный ударный Cr-Mo 300мм, 1/2''", '1/2" Воротки'],
      ["Вороток шарнирный ударный Cr-Mo 380мм, 1/2''", '1/2" Воротки'],
    ]);
    expect(
      placementFor(
        "Вороток Т-образный ударный CR-Mo, 490мм, 3/4''",
        neighbours,
      ),
    ).toBeNull();
    expect(
      placementFor("Вороток Т-образный ударный Cr-Mo 280мм, 1/2''", neighbours)
        ?.categoryId,
    ).toBe('1/2" Воротки');
  });

  it('needs enough votes and a clear majority', () => {
    expect(
      placementFor(
        'Клеммы для АКБ усиленные №1',
        near([
          ['Клеммы для АКБ BT-12A (2шт)', 'Клеммы для АКБ'],
          ['Клеммы для АКБ латунные', 'Клеммы для АКБ'],
        ]),
      ),
    ).toBeNull();

    expect(
      placementFor(
        'Очиститель битумных пятен 700гр.(тригер)',
        near([
          ['Очиститель битумных пятен 400мл', 'Очистители кузова'],
          ['Очиститель битумных пятен 500мл', 'Очистители кузова'],
          ['Очиститель битума и смолы', 'Очистители кузова'],
          ['Очиститель битумных пятен ABRO', 'Автохимия'],
          ['Очиститель битумных пятен 3 в 1', 'Автохимия'],
        ]),
      ),
    ).toBeNull();
  });

  it('ignores namesakes below the similarity floor', () => {
    expect(
      placementFor(
        'Наушники беспроводные с микрофоном',
        near([
          ['Наушники защитные STARTUL', 'Наушники, беруши', 0.24],
          ['Наушники противошумные 3M', 'Наушники, беруши', 0.22],
          ['Наушники защитные складные', 'Наушники, беруши', 0.2],
        ]),
      ),
    ).toBeNull();
  });
});

describe('driveSizes', () => {
  it('reads the square drive as suppliers write it', () => {
    expect([...driveSizes("1/2''Головка бита 6-гранная 5/16''")]).toEqual([
      '1/2',
      '5/16',
    ]);
    expect([...driveSizes('Набор головок 7пр. 1"6гр.')]).toEqual(['1']);
    expect([...driveSizes('1/4" и 3/8" и 1/2"')]).toEqual([
      '1/4',
      '3/8',
      '1/2',
    ]);
    expect([...driveSizes('Ключ 13мм, 210 Нм')]).toEqual([]);
  });
});
