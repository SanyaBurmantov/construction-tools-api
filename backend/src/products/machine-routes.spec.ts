import { MACHINE_ROUTE_SOURCES, machineRouteFor } from './machine-routes';
import { TAXONOMY_MERGES } from '../parser/categories/taxonomy-merges';

// Real names of «Электрические дрели-шуруповерты» and «Шуруповерты,
// электроотвертки», 2026-12-14.
describe('machineRouteFor', () => {
  it.each([
    [
      'Дрель NORDBERG NE005 (макс Ø сверла 10 мм, 450 Вт)',
      'elektroinstrument/dreli',
    ],
    ['Дрель Milwaukee HDE 13 RQX KIT (4933428550)', 'elektroinstrument/dreli'],
    [
      'Дрель ударная NORDBERG NE009 (макс Ø сверла 13 мм, 910Вт)',
      'elektroinstrument/dreli-udarnye',
    ],
    [
      'Дрель ударная электрическая TECHNICOM TC-EID710 (710 Вт, 220 В)',
      'elektroinstrument/dreli-udarnye',
    ],
  ])('%s → %s', (name, target) => {
    expect(machineRouteFor(name)).toBe(target);
  });

  it.each([
    'Дрель-шуруповерт ударная Milwaukee M18 FPD3-0X FUEL',
    'Дрель аккумуляторная Thorvik BD16136, 13 мм, 16В, 60 Нм',
    'Дрель ударная аккумуляторная Thorvik BDI201312, 13 мм, 20В, 120 Нм',
    'Аккумуляторная безударная дрель-шуруповерт Milwaukee M18 BDD-202C',
    'Шуруповерт аккумуляторный Rock FORCE RF-BT-CD11-A1 12V',
    'Электроотвертка P.I.T. PD03P3.6-006',
    'Дрели для бетона', // not «Дрель …»
    '',
  ])('leaves «%s» in «Шуруповерты»', (name) => {
    expect(machineRouteFor(name)).toBeNull();
  });

  it('sorts exactly the screwdriver hub and the sections merged into it', () => {
    const merged = TAXONOMY_MERGES.filter(
      (m) => !m.asChild && m.into === MACHINE_ROUTE_SOURCES[0],
    ).map((m) => m.from);
    for (const source of MACHINE_ROUTE_SOURCES.slice(1)) {
      expect(merged).toContain(source);
    }
  });
});
