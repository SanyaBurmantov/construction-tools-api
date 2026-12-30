import { forgottenParts, missingParts } from './forgotten-parts';

const fits = (name: string, title: string, other: string) => {
  const part = forgottenParts(name).find((item) => item.title === title)!;
  return other.startsWith(part.prefix) && new RegExp(part.pattern).test(other);
};
const BOLT =
  'Болт М10х100 мм шестигр., цинк, кл.пр. 8.8, DIN 933 (5 кг) STARFIX';
const BOLT_A2 = 'Болт М10х20 шестигр., нерж.сталь (А2), DIN 933 (50 шт в уп.)';
const NUT_8 = 'Гайка М10 шестигр., цинк, кл.пр. 8, DIN 934 (100 шт) STARFIX';
const NUT_A2 = 'Гайка М10 шестигр., нерж.сталь (А2), DIN 934 (200 шт в уп.)';
const WASHER = 'Шайба М10 плоская, цинк, DIN 125 (100 шт) STARFIX';

describe('forgottenParts', () => {
  it('к болту — гайка его размера, материала и не слабее', () => {
    const nut = (name: string) => fits(BOLT, 'Гайки М10', name);
    expect(nut(NUT_8)).toBe(true);
    expect(nut('Гайка М10 шестигр., цинк, кл.пр. 10.0, ГОСТ 5927-70')).toBe(
      true,
    );
    expect(nut('Гайка М10 шестигр., цинк, кл.пр. 6, DIN 934')).toBe(false);
    expect(nut('Гайка М12 шестигр., цинк, кл.пр. 8, DIN 934')).toBe(false);
    expect(nut('Гайка М10 колпачковая, цинк, DIN 1587')).toBe(false);
    expect(nut(NUT_A2)).toBe(false);
  });

  it('к болту 10.9 гайка класса 8 не подходит', () => {
    const bolt = 'Болт М10х120 мм шестигр., цинк, кл.пр. 10.9 ГОСТ 7798-70';
    expect(fits(bolt, 'Гайки М10', NUT_8)).toBe(false);
  });

  it('нержавейка — к нержавейке той же марки', () => {
    expect(fits(BOLT_A2, 'Гайки М10 А2', NUT_A2)).toBe(true);
    expect(fits(BOLT_A2, 'Гайки М10 А2', NUT_8)).toBe(false);
    expect(fits(BOLT_A2, 'Шайбы М10 А2', WASHER)).toBe(false);
  });

  it('мелкий шаг и обычные товары — без подсказки', () => {
    expect(forgottenParts('Болт М10х1,25х30 шестигр., цинк')).toEqual([]);
    expect(forgottenParts('Перфоратор Makita HR2470')).toEqual([]);
  });

  it('к державке — пластины, к метчику — сверло, но не плашка', () => {
    expect(
      forgottenParts('Державка токарная MCLNR2525M12').map((p) => p.prefix),
    ).toEqual(['Пластина твердосплавная']);
    expect(
      forgottenParts('Метчик ручн. М10х1,5 9ХС').map((p) => p.prefix),
    ).toEqual(['Сверло']);
  });
});

describe('missingParts', () => {
  it('что уже есть в списке, не предлагает; одинаковое — один раз', () => {
    const second = BOLT.replace('100 мм', '60 мм');
    expect(missingParts([BOLT, second, NUT_8]).map((p) => p.title)).toEqual([
      'Шайбы М10',
    ]);
    expect(missingParts([BOLT, NUT_8, WASHER])).toEqual([]);
  });
});
