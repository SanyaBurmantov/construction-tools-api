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
 *
 * The paired sections (30.12) are what one order needs together: a bolt and
 * its nut, a holder and its inserts. Not a pair: taps and dies (one cuts the
 * inside thread, the other the outside), steel next to stainless fasteners.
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
  'bolt-shestigrannyi-din-933-prochnost-5-8': [
    'gaika-shestigrannaya-din-934-prochnost-6',
    'shaiba-ploskaya-din-125',
    'shaiba-grover-din-127',
  ],
  'bolt-shestigrannyi-din-933-prochnost-8-8': [
    'gaika-shestigrannaya-din-934-prochnost-8',
    'shaiba-ploskaya-din-125',
    'shaiba-grover-din-127',
  ],
  'bolt-shestigrannyi-din-933-a2': ['gaika-shestigrannaya-din-934-a2', 'shaiba-ploskaya-din-125-a2'],
  'gaika-shestigrannaya-din-934-prochnost-6': ['bolt-shestigrannyi-din-933-prochnost-5-8', 'shaiba-ploskaya-din-125'],
  'gaika-shestigrannaya-din-934-prochnost-8': ['bolt-shestigrannyi-din-933-prochnost-8-8', 'shaiba-ploskaya-din-125'],
  'gaika-shestigrannaya-din-934-a2': ['bolt-shestigrannyi-din-933-a2', 'shaiba-ploskaya-din-125-a2'],
  'shpilka-rezbovaya-din-975': ['gaika-shestigrannaya-din-934-prochnost-6', 'shaiba-ploskaya-din-125'],
  'plastiny-tverdosplavnye': ['tokarnye-derzhavki', 'sverla-korpusnye'],
  'tokarnye-derzhavki': ['plastiny-tverdosplavnye'],
  'sverla-korpusnye': ['plastiny-dlya-sverel'],
  'plastiny-dlya-sverel': ['sverla-korpusnye'],
  'cangi': ['patrony-cangovye'],
  'patrony-cangovye': ['cangi'],
  'metchiki': ['sverla-po-metallu', 'metallorezhushchii-instrument-sverla'],
  'dinamometricheskie-klyuchi': ['dinamometricheskie-nasadki', 'torcevye-golovki'],
  'dinamometricheskie-nasadki': ['dinamometricheskie-klyuchi'],
}
