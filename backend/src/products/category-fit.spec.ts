import {
  categoryFitFor,
  categoryKinds,
  pickCategoryForProduct,
  productFitsCategory,
} from './category-fit';

/** The garden section of the real catalogue (prod, 2026-12-04). */
const GARDEN = [
  'Мотокосы и триммеры',
  'Садовый инструмент FISKARS',
  'Бензопилы и пилы цепные электрические',
  'Лопаты, грабли, вилы, косы, черенки',
  'Газонокосилки',
  'Поливочные принадлежности, шланги',
  'Культиваторы и мотоблоки',
  'Насосы и насосные станции',
  'Укрывной материал',
  'Опрыскиватели',
  'Мотоножницы, электроножницы, кусторезы, высоторезы',
  'Опрыскиватели аккумуляторные',
  'Секаторы, кусторезы, ножницы, ножи',
  'Воздуходувки аккумуляторные и электрические',
  'Подметальные машины',
  'Аксессуары для триммеров',
  'Аэраторы газона',
  'Воздуходувки и опрыскиватели бензиновые',
  'Свечи зажигания',
  'Удобрения',
].map((name, index) => ({
  id: `g${index}`,
  name,
  pathKey: `sadovaya-tehnika/${index}`,
  products: 100 - index,
}));

const candidatesExcept = (name: string) =>
  GARDEN.filter((row) => row.name !== name);

describe('categoryKinds', () => {
  it('reads the kinds a name claims', () => {
    expect(categoryKinds('Подметальные машины')).toEqual(['машины']);
    expect(categoryKinds('Секаторы, кусторезы, ножницы, ножи')).toEqual([
      'секаторы',
      'кусторезы',
      'ножницы',
      'ножи',
    ]);
    expect(categoryKinds('Воздуходувки и опрыскиватели бензиновые')).toEqual([
      'воздуходувки',
      'опрыскиватели',
    ]);
  });

  it('judges nothing by a name that says where a thing is used', () => {
    expect(categoryKinds('Оснастка к электроинструменту')).toEqual([]);
    expect(categoryKinds('Аксессуары для триммеров')).toEqual([]);
    expect(categoryKinds('Запчасти для домкратов')).toEqual([]);
    expect(categoryKinds('Расходные материалы для шиномонтажа')).toEqual([]);
  });
});

describe('a bucket that is not a kind at all', () => {
  // «Чистка прайса + распродажа» and the suppliers' «уцененный» buckets name
  // no item, so a product in one is judged by its own title and goes where
  // the title says — which is the point.
  it('lets a product out of a clearance bucket', () => {
    const fit = categoryFitFor(
      'Насос вибрационный Ручеек-1 10 м',
      'Чистка прайса + распродажа',
      [
        { id: 'a', name: 'Насосы вибрационные', pathKey: 'a', products: 6 },
        { id: 'b', name: 'Баки мембранные', pathKey: 'b', products: 33 },
      ],
    );
    expect(fit.fits).toBe(false);
    expect(fit.moveTo?.name).toBe('Насосы вибрационные');
  });
});

describe('productFitsCategory', () => {
  it('keeps a product whose title names the category’s kind', () => {
    expect(
      productFitsCategory(
        'Газонокосилка бензиновая WORTEX LM 4218',
        'Газонокосилки',
      ),
    ).toBe(true);
    expect(
      productFitsCategory(
        'Грабли веерные 22 зуба',
        'Лопаты, грабли, вилы, косы, черенки',
      ),
    ).toBe(true);
    expect(
      productFitsCategory('Головка торцевая 1/2" 24мм JTC', 'Торцевые головки'),
    ).toBe(true);
    expect(
      productFitsCategory(
        'Леска для триммера Oregon 2.4 мм',
        'Мотокосы и триммеры',
      ),
    ).toBe(true);
  });

  it('keeps a product the rule cannot judge', () => {
    // No Russian head noun, or a category that names no kind.
    expect(productFitsCategory('WORTEX LM 3813-1', 'Газонокосилки')).toBe(true);
    expect(
      productFitsCategory(
        'Диск отрезной 125х1.2 мм',
        'Оснастка к электроинструменту',
      ),
    ).toBe(true);
    expect(
      productFitsCategory(
        'Ремкомплект РТИ для домкрата 2т',
        'Запчасти для домкратов',
      ),
    ).toBe(true);
  });

  it('spots the breadcrumbs the suppliers really sent us', () => {
    expect(
      productFitsCategory(
        'Газонокосилка аккумуляторная WORTEX CLM 3640-1 Li',
        'Подметальные машины',
      ),
    ).toBe(false);
    expect(
      productFitsCategory(
        'Кусторез аккумуляторный MAKITA DUH601Z',
        'Опрыскиватели аккумуляторные',
      ),
    ).toBe(false);
    expect(
      productFitsCategory(
        'Радиатор стальной панельный Royal Thermo 22/500/1000',
        'Насосы погружные',
      ),
    ).toBe(false);
  });
});

describe('pickCategoryForProduct', () => {
  it('sends a lawnmower to the lawnmowers', () => {
    expect(
      pickCategoryForProduct(
        'Газонокосилка аккумуляторная WORTEX CLM 3640-1 Li',
        candidatesExcept('Подметальные машины'),
      )?.name,
    ).toBe('Газонокосилки');
  });

  it('sends a hedge trimmer to a category that lists them', () => {
    expect(
      pickCategoryForProduct(
        'Кусторез аккумуляторный MAKITA DUH601Z',
        candidatesExcept('Опрыскиватели аккумуляторные'),
      )?.name,
    ).toBe('Мотоножницы, электроножницы, кусторезы, высоторезы');
  });

  it('prefers the category whose other words the title repeats', () => {
    const candidates = [
      { id: 'a', name: 'Газонокосилки', pathKey: 'a', products: 147 },
      { id: 'b', name: 'Газонокосилки бензиновые', pathKey: 'b', products: 20 },
    ];
    expect(
      pickCategoryForProduct('Газонокосилка бензиновая WORTEX', candidates)?.id,
    ).toBe('b');
    expect(
      pickCategoryForProduct('Газонокосилка аккумуляторная WORTEX', candidates)
        ?.id,
    ).toBe('a');
  });

  it('does not move a part into the kind it is a part of', () => {
    const candidates = [
      { id: 'a', name: 'Домкраты подкатные', pathKey: 'a', products: 330 },
      { id: 'b', name: 'Домкраты бутылочные', pathKey: 'b', products: 231 },
    ];
    expect(
      pickCategoryForProduct('Ремкомплект РТИ для домкрата 2т', candidates),
    ).toBeNull();
    expect(
      pickCategoryForProduct('Насос для домкрата подкатного', candidates),
    ).toBeNull();
  });

  it('finds nowhere for a product no neighbour names', () => {
    expect(
      pickCategoryForProduct(
        'Радиатор стальной панельный Royal Thermo 22/500/1000',
        [
          { id: 'a', name: 'Насосы скважинные', pathKey: 'a' },
          { id: 'b', name: 'Баки мембранные', pathKey: 'b' },
          { id: 'c', name: 'Станции водоснабжения', pathKey: 'c' },
        ],
      ),
    ).toBeNull();
  });
});

describe('categoryFitFor', () => {
  it('moves the misfiled product and leaves the rest alone', () => {
    const lawnmower = categoryFitFor(
      'Газонокосилка аккумуляторная WORTEX CLM 3640-1 Li',
      'Подметальные машины',
      GARDEN,
    );
    expect(lawnmower.fits).toBe(false);
    expect(lawnmower.moveTo?.name).toBe('Газонокосилки');

    const sweeper = categoryFitFor(
      'Машина подметальная WORTEX SWM 8065',
      'Подметальные машины',
      GARDEN,
    );
    expect(sweeper).toEqual({ fits: true });
  });

  it('reports a misfit with nowhere to go instead of guessing', () => {
    expect(
      categoryFitFor(
        'Радиатор стальной панельный Royal Thermo 22/500/1000',
        'Насосы погружные',
        [
          { id: 'a', name: 'Насосы скважинные', pathKey: 'a' },
          { id: 'b', name: 'Насосы циркуляционные', pathKey: 'b' },
        ],
      ),
    ).toEqual({ fits: false });
  });

  it('never moves a product into a category naming the same kind', () => {
    // «Опрыскиватели аккумуляторные» → «Опрыскиватели» is not a fix.
    const fit = categoryFitFor(
      'Кусторез аккумуляторный MAKITA DUH601Z',
      'Опрыскиватели аккумуляторные',
      [
        { id: 'a', name: 'Опрыскиватели', pathKey: 'a', products: 43 },
        { id: 'b', name: 'Удобрения', pathKey: 'b', products: 9 },
      ],
    );
    expect(fit).toEqual({ fits: false });
  });
});
