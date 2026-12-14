/**
 * «Смотрите также» on a category page: sections a buyer of this one goes to
 * next, written by hand.
 *
 * The used-equipment pages bring a fifth of the catalogue's search clicks
 * (Search Console 14.11–11.12: «подъемник для гаража б/у» at 7.0, «купить
 * б/у подъемник для сто» at 6.4, «опрокидыватель авто» at 6.7) and hold one
 * or two items — both used lifts were out of stock (14.12). The buyer who
 * came for a used lift is still buying a lift: the new ones are a link away
 * and nothing on the page pointed there. A judgement call per page, so a
 * list and not a rule. A slug that stops resolving (merged, hidden, empty)
 * simply drops out of the block.
 */
export const CATEGORY_SEE_ALSO: Record<string, string[]> = {
  'podemniki-dlya-sto-b-u': [
    'chetyrehstoechnye-podemniki',
    'dvuhstoechnye-podemniki',
    'nozhnichnye-podemniki',
    'kanavnye-avtomobilnye-podemniki',
  ],
  'shinomontazhnoe-oborudovanie-b-u': ['shinomontazhnye-stanki', 'balansirovochnye-stanki'],
  'b-u-oborudovanie-dlya-avtoservisa': [
    'podemnoe-oborudovanie',
    'shinomontazhnoe-oborudovanie',
    'stendy-shod-razval',
  ],
  'oprokidyvatel-avto': [
    'oborudovanie-dlya-kuzovnogo-remonta',
    'stapeli-dlya-kuzovnogo-remonta',
    'podemnoe-oborudovanie',
  ],
}
