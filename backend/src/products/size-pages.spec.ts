import { buildSizePages, type SizeItem } from './size-pages';

const items = (names: string[]): SizeItem[] =>
  names.map((name, i) => ({ id: `p${i}`, name, stockQuantity: i }));

const TAPS = [
  'Метчик м/р М10х1,5 Р6М5 ГОСТ 3266-81',
  'Метчик м/р М10х1,5 Lh Р6М5',
  'Метчик ручн. М10х1,0 9ХС к-т 2 шт.',
  'Метчик гаечный М10х1,5 Р6М5',
  'Метчик м/р М10х1,25 Р6М5К5',
];

describe('buildSizePages', () => {
  it('метчики М10: шаги, сверло, остальное не примешивается', () => {
    const [page, ...rest] = buildSizePages(
      items([...TAPS, 'Метчик м/р М100х1,5 Р6М5', 'Метчик трубный м/р G1/4']),
    );
    expect(rest).toEqual([]);
    expect(page.slug).toBe('metchiki-m10');
    expect(page.ids).toHaveLength(5);
    // Первым — то, чего на складе больше.
    expect(page.ids[0]).toBe('p4');
    expect(page.table?.rows).toEqual([
      ['М10х1', '9 мм', '1 позиция'],
      ['М10х1,25', '8,8 мм', '1 позиция'],
      ['М10х1,5 — основной шаг', '8,5 мм', '3 позиции'],
    ]);
  });

  it('меньше пяти позиций — страницы нет', () => {
    expect(buildSizePages(items(TAPS.slice(0, 4)))).toEqual([]);
  });

  it('пластины: форма, радиусы, державки', () => {
    const [page] = buildSizePages(
      items(
        ['04', '08', '08', '12', '12'].map(
          (r) => `Пластина твердосплавная CNMG1204${r}-KMA по чугуну`,
        ),
      ),
    );
    expect(page.slug).toBe('plastiny-cnmg-1204');
    expect(page.text.join(' ')).toContain('0,4; 0,8 и 1,2 мм');
    expect(page.table?.rows[1]).toEqual(['0,8 мм', '0,4 мм/об', '2 позиции']);
    expect(page.pair?.prefix).toBe('Державка токарная');
  });

  it('BT40 и SK40 — разные страницы', () => {
    const chucks = (cone: string) =>
      Array.from({ length: 5 }, (_, i) => `Патрон цанговый ${cone}-ER32-${i}0`);
    expect(
      buildSizePages(items([...chucks('BT40'), ...chucks('SK40')])).map(
        (page) => page.slug,
      ),
    ).toEqual(['osnastka-bt40', 'osnastka-sk40']);
  });
});
