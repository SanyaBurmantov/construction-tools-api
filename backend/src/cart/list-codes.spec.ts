import { listCodes } from './list-codes';

describe('listCodes', () => {
  it('берёт колонку «Артикул», если она есть', () => {
    expect(listCodes(' HR-2470 ', 'Перфоратор 780 Вт')).toEqual(['hr2470']);
  });

  it('строка из одного слова — артикул, даже короткий', () => {
    expect(listCodes(undefined, '46H')).toEqual(['46h']);
  });

  it('находит артикул внутри названия', () => {
    expect(listCodes(undefined, 'Бита Ombra 571207, H7')).toEqual(['571207']);
    expect(listCodes(undefined, 'Сверло SMZ1-44217-10 STARFIX')).toEqual([
      'smz14421710',
    ]);
  });

  it('не принимает за артикул размеры, мощность и ГОСТ', () => {
    expect(listCodes(undefined, 'Болт М12х60 ГОСТ 7798-70')).toEqual([]);
    expect(listCodes(undefined, 'Круг 125х22.2 12000 об 1500Вт')).toEqual([]);
    expect(listCodes(undefined, '')).toEqual([]);
  });
});
