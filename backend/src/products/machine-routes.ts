/**
 * Plain drills that came into «Шуруповерты» with a merged supplier section,
 * sent on to the drill sections by what their own name says.
 *
 * «Шуруповерты» (`elektroinstrument/shurupoverty`) became the one screwdriver
 * department on 2026-12-14 (owner: «делай», `taxonomy-merges.ts`): ~400
 * screwdrivers had been split over eight sections, and the page Google showed
 * for «шуруповерт» held 24 of them, at position 48–62. Two of the sections
 * merged into it were mixed — «Электрические дрели-шуруповерты» (100: 73
 * drill-drivers, 12 screwdrivers, 15 drills) and «Шуруповерты,
 * электроотвертки» (60) — so the drills would sit on the screwdriver page.
 * The routes below take them out; checked on every name of both sections.
 *
 * Only a name that starts with «Дрель» and does not name a drill-driver
 * moves: «Дрель-шуруповерт…» stays, and so does a cordless «Дрель
 * (ударная) аккумуляторная Thorvik … 60 Нм» — a drill-driver by its torque,
 * whatever the supplier called it.
 *
 * Pure; `ProductCategoryFitService` applies it to products of the sources
 * below (resolved to categories, so an older key still counts), at parse and
 * in the nightly repair.
 */

const HUB = 'elektroinstrument/shurupoverty';

/** The hub and the two mixed sections merged into it (before the merge runs). */
export const MACHINE_ROUTE_SOURCES = [
  HUB,
  'elektroinstrument/elektricheskie-dreli-shurupoverty',
  'elektroinstrument/shurupoverty-elektrootvertki',
];

const DRILLS = 'elektroinstrument/dreli';
const IMPACT_DRILLS = 'elektroinstrument/dreli-udarnye';

/** Every section a route can name. */
export const MACHINE_ROUTE_TARGETS = [DRILLS, IMPACT_DRILLS];

const normalize = (text: string) =>
  text.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();

/**
 * The `pathKey` of the drill section a product of a source belongs in, or
 * null to leave it in «Шуруповерты».
 */
export function machineRouteFor(
  productName: string | null | undefined,
): string | null {
  if (!productName) return null;
  const n = normalize(productName);
  if (!/^дрель[\s,]/.test(n)) return null;
  if (/шуруповерт|винтоверт|аккумулятор|аккум\./.test(n)) return null;
  return /^дрель,? ударн/.test(n) ? IMPACT_DRILLS : DRILLS;
}
