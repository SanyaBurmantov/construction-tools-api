/**
 * Default category filters, kept in a dependency-free module.
 *
 * They are configuration, not logic, and both the parsers and the settings
 * registry need them — putting them in either would make the two import each
 * other. Every value here is only a fallback: a `ParserSetting` row written
 * from /admin/parsing wins, and the matching env var wins over the constant.
 *
 * The shop sells whatever its suppliers carry — car accessories, garden,
 * household goods, cosmetics (owner, 2026-11-05). The old exclude lists kept
 * ~7.7k products out of the catalogue, and the hidden cards answered
 * «Страница не найдена» to visitors who had found them before. The one
 * exception is footwear (below). A filter can still be set per source in
 * /admin/parsing — but a row saved there replaces the default, footwear
 * included, so keep this pattern in it.
 */

/**
 * Footwear, work boots included — every source (owner, 2026-12-03: «убрать
 * полностью обувь с сайта»). Matched as a whole breadcrumb segment, so
 * «Обувь», «Обувь / Галоши из ЭВА» and «Спецодежда, защита / Обувь» go,
 * while «Рожки для обуви», shoe racks and shoe brushes stay. Our own
 * category tree uses the same rule for the 301 of the old addresses
 * (`categories/removed-sections.ts`).
 */
export const FOOTWEAR_EXCLUDE_REGEX = '(^|/ )(обувь|спецобувь)( /|$)';

/** th-tool.by: everything but footwear. */
export const TH_TOOLS_DEFAULT_EXCLUDE_REGEX = FOOTWEAR_EXCLUDE_REGEX;

/** tools.by: everything but footwear. */
export const TOOLS_BY_DEFAULT_EXCLUDE_REGEX = FOOTWEAR_EXCLUDE_REGEX;

/** dukon.by: everything but footwear. */
export const DUKON_DEFAULT_EXCLUDE_REGEX = FOOTWEAR_EXCLUDE_REGEX;

/** b2bit.by: footwear out of what the include lets through. */
export const B2BIT_DEFAULT_EXCLUDE_REGEX = FOOTWEAR_EXCLUDE_REGEX;

/**
 * b2bit.by: only the «Стройка и ремонт» department (owner, 2026-11-17). The
 * portal also sells computers, phones, appliances and furniture — not ours.
 * The filter is matched against the full b2bit chain, department included,
 * and discovery walks only the leaves it lets through.
 */
export const B2BIT_DEFAULT_INCLUDE_REGEX = '^Стройка и ремонт( /|$)';
