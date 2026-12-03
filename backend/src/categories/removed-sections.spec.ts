import {
  isRemovedSection,
  REMOVED_SECTION_FALLBACK,
  removedSectionLocation,
} from './removed-sections';

describe('isRemovedSection', () => {
  // Category chains of production (2026-12-03): tools.by and th-tool.by.
  it.each([
    [['Средства индивидуальной защиты и спецодежда', 'Обувь']],
    [
      [
        'Средства индивидуальной защиты и спецодежда',
        'Обувь',
        'Ботинки и полуботинки рабочие',
      ],
    ],
    [
      [
        'Средства индивидуальной защиты и спецодежда',
        'Обувь',
        'Обувь из ЭВА',
        'Галоши из ЭВА',
      ],
    ],
    [['Аксессуары', 'Спецодежда, защита', 'Обувь']],
    [['Спецобувь', 'Зимняя']],
    [['ОБУВЬ']],
  ])('removes %j', (chain) => {
    expect(isRemovedSection(chain)).toBe(true);
  });

  it.each([
    [['Средства индивидуальной защиты и спецодежда']],
    [['Средства индивидуальной защиты и спецодежда', 'Перчатки']],
    [['Аксессуары', 'Спецодежда, защита']],
    [
      [
        'Товары для дома',
        'Домашнее хозяйство и организация',
        'Рожки для обуви',
      ],
    ],
    [['Мебель', 'Этажерки, стеллажи, полки']],
    [['Щетки']],
    [[]],
  ])('keeps %j', (chain) => {
    expect(isRemovedSection(chain)).toBe(false);
  });
});

describe('removedSectionLocation', () => {
  it('sends to the target category while it is listable', () => {
    expect(
      removedSectionLocation({
        slug: 'sredstva-individualnoi-zashchity-i-specodezhda',
        listable: true,
      }),
    ).toBe('/catalog/sredstva-individualnoi-zashchity-i-specodezhda');
  });

  it('falls back to the catalogue otherwise', () => {
    expect(removedSectionLocation({ slug: 'x', listable: false })).toBe(
      REMOVED_SECTION_FALLBACK,
    );
    expect(removedSectionLocation(null)).toBe('/catalog');
  });
});
