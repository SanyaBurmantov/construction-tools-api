import { SCHEME_DIMS, type SchemeDim } from './scheme-dims.ts'
import { schemeSizes } from './scheme-sizes.ts'

/**
 * Схема вместо фото: у прайсов завода и импортёра снимков нет, а карточка с
 * пустым квадратом не говорит, что это за инструмент (владелец, 24.12.2026).
 * Рисунки — scripts/draw-schemes.py. Схема выбирается только по началу
 * названия: «Винты к корпусному сверлу» — не сверло.
 */
const SCHEMES: Array<[RegExp, string]> = [
  [/^рез(ец|цы) отрезн/, 'rezec-otreznoi'],
  [/^рез(ец|цы) подрезн/, 'rezec-podreznoi'],
  [/^рез(ец|цы) проходн\S+ упорн/, 'rezec-prohodnoi-upornyi'],
  [/^резец проходной прям/, 'rezec-prohodnoi-pryamoi'],
  [/^рез(ец|цы) проходн/, 'rezec-prohodnoi-otognutyi'],
  [/^рез(ец|цы) расточн/, 'rezec-rastochnoi'],
  [/^резец резьбовой для внутренн/, 'rezec-rezbovoi-vnutrennii'],
  [/^рез(ец|цы) резьбов/, 'rezec-rezbovoi'],
  [/^рез(ец|цы) чистов/, 'rezec-chistovoi'],
  [/^резцы токарные/, 'rezec-prohodnoi-pryamoi'],
  [/^нож(и)? .*торцовых фрез/, 'nozh-frezy'],

  [/^пластин\S+ твердосплавн\S+ c[a-z]{3}\d/, 'plastina-c'],
  [/^пластин\S+ твердосплавн\S+ d[a-z]{3}\d/, 'plastina-d'],
  [/^пластин\S+ твердосплавн\S+ v[a-z]{3}\d/, 'plastina-v'],
  [/^пластин\S+ твердосплавн\S+ s[a-z]{3}\s?\d/, 'plastina-s'],
  [/^пластин\S+ твердосплавн\S+ t[cnp][a-z]{2}\d/, 'plastina-t'],
  [/^пластин\S+ твердосплавн\S+ w[a-z]{3}\d/, 'plastina-w'],
  [/^пластин\S+ твердосплавн\S+ r[a-z]{3}\d/, 'plastina-r'],
  [/^пластин\S+ твердосплавн\S+ \d\d[a-z]*(?:[er]|n)[\d.g]*(?:\s?iso|un|tr|60)/, 'plastina-rezbovaya'],
  [/^пластин\S+ твердосплавн\S+ (?:mg|td)/, 'plastina-otreznaya'],
  [/^пластины тс\. резьбовые/, 'plastina-rezbovaya'],
  [/^пластины отрезные/, 'plastina-otreznaya'],
  [/^пластины (?:твердосплавные|токарные|для растачивания)$/, 'plastina-c'],
  [/^пластины (?:для св[её]рел|фрезерные)$/, 'plastina-s'],

  [/^держав\S+ (?:токарн\S+ )?[sace]\d\d[a-z]-/, 'derzhavka-rastochnaya'],
  // SNR0020 — круглый стержень для внутренней резьбы.
  [/^держав\S+ токарн\S+ sn[lr]00/, 'derzhavka-rastochnaya'],
  [/^державки для внутреннего/, 'derzhavka-rastochnaya'],
  [/^держав\S+ (?:токарн\S+ )?(?:канав|отрезн|mgeh|tt[ef]|ktkf)/, 'derzhavka-otreznaya'],
  [/^держав\S+ (?:токарн\S+ )?(?:резьбов|se[lr]\d)/, 'derzhavka-rezbovaya'],
  [/^(?:державка токарная (?!cgb)|державки для наружного|токарные державки)/, 'derzhavka'],

  [/^сверл\S+ корпусн/, 'sverlo-korpusnoe'],
  [/^корпусн\S+ сверл/, 'sverlo-korpusnoe'],
  [/^сверл\S+ корончат/, 'sverlo-koronchatoe'],
  [/^сверл\S+ центровочн/, 'sverlo-centrovochnoe'],
  [/^сверл\S+ (?:.*\sк[/]?х(?![а-я])|с коническим)/, 'sverlo-konus'],
  [/^бур sds/, 'bur-sds'],
  [/^сверл[оа](?! (?:перов|ступенч|по бетону|усиленн|pl-)| .*(?:двухсторон|пласт\. вк8))/, 'sverlo'],
  [/^метчик/, 'metchik'],
  [/^плашк/, 'plashka'],
  [/^разв[её]ртк/, 'razvertka'],
  [/^зенковк/, 'zenkovka'],
  [/^борфрез/, 'borfreza'],
  [/^(?:фрез\S+ .*(?:сферич|шаров)|фрезы сферич)/, 'freza-sfericheskaya'],
  [/^фрез\S+ (?:отрезн|дисков|тр[её]хсторонн)/, 'freza-diskovaya'],
  [/^(?:корпусная фреза|фрезы корпусные)/, 'freza-korpusnaya'],
  [/^фрез\S+ (?:твердосплавн|концев|шпоночн|с перем|обдирочн|по алюмин)/, 'freza-koncevaya'],
  [/^фрезы$/, 'freza-koncevaya'],
  [/^коронк\S+ (?:твердосплавн|биметаллическ|вк8|м42)/, 'koronka'],

  [/^(?:патрон\S* цангов)/, 'patron-cangovyi'],
  [/^цанг/, 'canga'],
  [/^оправк\S+ (?:weldon|для сверл, фрез weldon)/, 'opravka-weldon'],
  [/^оправк\S+ для (?:торц|насадн)/, 'opravka-torcevaya'],
  [/^(?:оправк\S+ для (?:сверл|концев|расточн)|патрон\S* с термозажим|патрон\S* гидравл|патрон\S* резьбонарез)/, 'opravka'],
  [/^(?:накручивающаяся )?расточн\S+ (?:головк|систем)/, 'rastochnaya-golovka'],
  [/^патрон\S* (?:токарн\S* .*)?4-х кулачк/, 'patron-tokarnyi-4'],
  [/^патрон\S* (?:токарн|3-х кулачк)/, 'patron-tokarnyi'],
  [/^кулачки/, 'kulachki'],
  [/^патрон\S* (?:пс|сверлильн)/, 'patron-sverlilnyi'],
  [/^втулк\S+ (?:переходн\S+(?: \d\/\d|$)|км-км)/, 'vtulka'],
  [/^втулк\S+ (?:переходн\S+ \d\d-\d\d(?!\d)|цилиндр)/, 'vtulka-cilindr'],
  [/^центр\S* (?:вращ|упорн|станочн|неподвижн)/, 'centr'],
  [/^тиски(?:$| станочн| лекальн)/, 'tiski'],

  [/^металлорежущий инструмент$/, 'freza-koncevaya'],
  [/^станочная оснастка/, 'patron-tokarnyi'],

  [/^штангенциркул/, 'shtangencirkul'],
  [/^микрометр(?!.*внутренн)/, 'mikrometr'],
  [/^индикатор\S* (?:часов|ич)/, 'indikator'],
  [/^угольник\S* поверочн/, 'ugolnik'],
  [/^линейка металлическ/, 'lineika'],
]

export type ToolScheme = {
  src: string
  /** Размеры этого товара и места под них; размера нет в названии — нет и линии. */
  marks: Array<SchemeDim & { text: string }>
}

/** Борфреза F102006-SC: форма — буква, SC — одинарная насечка. Раздел без кода — цилиндр. */
function burrScheme(text: string): string | null {
  const code = /\s([A-Z])\d{6}(-SC)?/.exec(text)
  if (!code) return /\d/.test(text) ? null : 'borfreza-a'
  const file = `borfreza-${code[1]!.toLowerCase()}${code[2] ? '-sc' : ''}`
  return SCHEME_DIMS[file] ? file : null
}

/** Схема для товара или раздела; null — схемы для такого вида нет. */
export function productScheme(name: string | null | undefined): ToolScheme | null {
  const text = (name ?? '').trim()
  const kind = SCHEMES.find(([start]) => start.test(text.toLowerCase()))?.[1]
  const file = kind === 'borfreza' ? burrScheme(text) : kind
  if (!file) return null
  const sizes = schemeSizes(file, text)
  return {
    src: `/schemes/${file}.svg`,
    marks: SCHEME_DIMS[file]!.flatMap((dim) => {
      const value = sizes[dim.key]
      return value ? [{ ...dim, text: value }] : []
    }),
  }
}
