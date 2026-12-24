/**
 * Размеры на схеме — числа из названия товара. Ключи — те же, что у мест под
 * подписи в scripts/draw-schemes.py. Чего в названии нет, того не рисуем.
 */
type Sizes = Record<string, string | undefined>

const num = (text?: string) =>
  text?.replace(',', '.').replace(/^0+(?=\d)/, '').replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '').replace('.', ',')
const dia = (text?: string) => text && `Ø${num(text)}`
const find = (name: string, pattern: RegExp) => pattern.exec(name)?.[1]
const morse = (text?: string) => text && `КМ${text}`

/** Длина державки по букве ISO 5608. */
const HOLDER_LENGTH: Record<string, string> = {
  D: '60', E: '70', F: '80', H: '100', J: '110', K: '125', L: '140', M: '150', N: '160',
  P: '170', Q: '180', R: '200', S: '250', T: '300', U: '350', V: '400',
}
/** Толщина пластины по коду ISO 1832. */
const INSERT_THICKNESS: Record<string, string> = {
  '01': '1,59', '02': '2,38', T2: '2,78', '03': '3,18', T3: '3,97', '04': '4,76', '05': '5,56', '06': '6,35', '07': '7,94',
}

/** Первый диаметр в названии: «Сверло 6.8мм», «12х55мм», «Ф8x310». */
const diameter = (name: string) => find(name, /[\sФ](\d+(?:[.,]\d+)?)(?=мм|[хxXХ*]\d)/)

function cutter(name: string): Sizes {
  const [, H, B, L] = /(\d+(?:,\d+)?)х(\d+(?:,\d+)?)х(\d+(?:,\d+)?)/.exec(name) ?? []
  return { H: num(H), B: num(B), L: num(L) }
}

function insert(name: string): Sizes {
  const [, shape, edge, thick, radius] = /\s([A-Z])[A-Z]{3}\s?(\d\d)([\dT]\d)(\d\d|MO)?/.exec(name) ?? []
  if (!edge) return {}
  const thickness = INSERT_THICKNESS[thick!]
  return {
    D: shape === 'R' ? dia(edge) : undefined,
    plate: [shape !== 'R' && `кромка ${num(edge)}`, thickness && `толщина ${thickness}`].filter(Boolean).join(', '),
    R: Number(radius) ? `R${num(String(Number(radius) / 10))}` : undefined,
  }
}

function holder(name: string): Sizes {
  const [, H, B, length] = /[RLN](?!00)(\d\d)(\d\d)([A-Z](?![A-Z]))?/.exec(name) ?? []
  const width = find(name, /(?:MGEH|TTE)[RL]\d{4}-([\d.]+)/)
  return { H: num(H), B: num(B), L: HOLDER_LENGTH[length ?? ''], width: width && `паз ${num(width)}` }
}

function boringBar(name: string): Sizes {
  const [, d, length] = /\s[SACE](\d\d)([A-Z])-/.exec(name)
    ?? /\sSN[RL]00(\d\d)([A-Z])/.exec(name) ?? []
  return { d: dia(d), L: length && HOLDER_LENGTH[length] }
}

function drill(name: string): Sizes {
  const [, , l, L] = /\s([\d.]+)х(\d+)х(\d+)мм/.exec(name) ?? []
  return {
    D: dia(diameter(name)),
    d: dia(find(name, /проточенным хв\.?\s?(\d+(?:[.,]\d+)?)/)),
    l: l ?? find(name, /[lI]=(\d+)/),
    L: L ?? find(name, /L=(\d+)/),
    cone: morse(find(name, /(?:КМ|MS)\s?(\d)/)),
  }
}

function mill(name: string): Sizes {
  // 6*6*15*50 — диаметр, хвостовик, рабочая длина, общая длина.
  const [, D, d, l, L] = /\s([\d.]+)\*([\d.]+)\*([\d.]+)\*([\d.]+)/.exec(name) ?? []
  return {
    D: dia(D ?? diameter(name)),
    d: dia(d ?? find(name, /хв=(\d+)/)),
    l: num(l ?? find(name, /[\s,(]l=(\d+)/)),
    L: num(L ?? find(name, /L=(\d+)/)),
    cone: morse(find(name, /КМ\s?(\d)/)),
  }
}

const thread = (name: string) =>
  find(name, /\s((?:М|M|Tr)\d+(?:[.,]\d+)?[хx]\d+(?:[.,]\d+)?)/)?.replace(/[\d.,]+/g, (size) => num(size)!)
  ?? find(name, /\s((?:G|Rc|K|R)\s?(?:\d+\s)?\d+(?:\/\d+)?)(?=["\s])/)
  // UNC 2-4 1/2 и 1/2"-13 UNC; в прайсе последняя С бывает русской.
  ?? find(name, /\s(UN[CFС]\s[№\d][\d/ ]*"?-\s?\d+(?:\s\d\/\d)?)/)
  ?? find(name, /\s((?:№\s?)?\d[\d/ ]*"?-\s?\d+\sUN[FCС])/)

/** Оснастка: BT40-ER32-70 — конус, посадка инструмента, вылет. */
function toolHolder(name: string): Sizes {
  const [cone, kind, size] = /(BBT|BT|HSK|SK|NT|MTA|MTB)\s?(\d+[A-F]?)/.exec(name) ?? []
  if (!cone) return {}
  const rest = name.slice(name.indexOf(cone) + cone.length)
  const [, seat, seatSize] = /^[-\s]([A-Z]+)(\d+)/.exec(rest) ?? []
  return {
    cone: kind!.startsWith('MT') ? morse(size) : cone,
    seat: !seat
      ? undefined
      : /^MT[AB]$/.test(seat)
        ? morse(seatSize)
        : /^(?:SLA|T?SF[A-Z]*|HY|DC|FMB|SEMC)$/.test(seat) ? dia(seatSize) : seat + seatSize,
    L: num(find(rest, /^[-\s][A-Z]+\d+[A-Z]*-(\d+(?:[.,]\d+)?)/)),
  }
}

function boringHead(name: string): Sizes {
  const [, from, to] = /[ET]WN(\d\d)(\d\d)/.exec(name) ?? /-D(\d+)-(\d+)/.exec(name) ?? []
  return { range: from && `Ø${from}–${to}`, seat: find(name, /\s(CKB\d|M\d+)-/) }
}

function measuring(name: string): Sizes {
  const caliper = find(name, /ШЦ\S*?-\s?(\d{3,4})-0/)
  const indicator = find(name, /ИЧ\s?(\d+)/)
  const micrometer = Number(find(name, /\sМ\S+\s(\d+)/))
  return {
    range: caliper
      ? `0–${caliper}`
      : indicator ? `0–${num(indicator)} мм` : micrometer ? `${micrometer - 25}–${micrometer}` : undefined,
  }
}

const READERS: Array<[RegExp, (name: string) => Sizes]> = [
  [/^(?:rezec|nozh)/, cutter],
  [/^plastina-rezbovaya/, (name) => {
    const pitch = find(name, /\s\d\d[A-Z]+([\d.]+)\s?(?:ISO|TR)/)
    const threads = find(name, /\s\d\d[A-Z]+(\d+)UN/)
    return { pitch: pitch ? `шаг ${num(pitch)} мм` : threads && `${threads} ниток на дюйм` }
  }],
  [/^plastina-otreznaya/, (name) => {
    const hundredths = find(name, /\sMG[A-Z]{2}(\d{3})/)
    return { width: hundredths ? num(String(Number(hundredths) / 100)) : find(name, /\sTD[A-Z]+\s?(\d)/) }
  }],
  [/^plastina/, insert],
  [/^derzhavka-rastochnaya/, boringBar],
  [/^derzhavka/, holder],
  [/^sverlo-centrovochnoe/, (name) => ({ D: dia(diameter(name)), d: dia(find(name, /D-([\d.]+)/)) })],
  [/^sverlo-koronchatoe/, (name) => ({ D: dia(diameter(name)), l: find(name, /\d[хx](\d+)мм/) })],
  [/^sverlo-korpusnoe/, (name) => ({
    D: dia(diameter(name)),
    l: find(name, /[-_](\dD)(?=[\s\d])/),
    d: dia(find(name, /[\s_]F?C(\d\d)[-_]/)),
    plate: find(name, /((?:SP|WC|SO)\d\d)(?!\d)/),
  })],
  [/^sverlo/, drill],
  [/^bur/, (name) => ({ D: dia(diameter(name)), L: find(name, /\d[XxхХ](\d+)/) })],
  [/^metchik/, (name) => ({ thread: thread(name) })],
  [/^plashka/, (name) => ({ thread: thread(name), D: dia(find(name, /\((?:D=|Ф)(\d+)/)) })],
  [/^razvertka/, (name) => ({ D: dia(find(name, /\s([\d.]+)[НH]\d/)) })],
  [/^zenkovka/, (name) => ({
    D: dia(diameter(name)),
    angle: find(name, /\s(\d+°)/),
    cone: morse(find(name, /КМ\s?(\d)/)),
  })],
  [/^borfreza/, (name) => {
    const [, D, l, d] = /\s[A-N](\d\d)(\d\d)(\d\d)/.exec(name) ?? []
    return { D: dia(D), l: num(l), d: dia(d) }
  }],
  [/^freza-diskovaya/, (name) => {
    const [, D, second, third] = /(\d+)х([\d.]+)х([\d.]+)/.exec(name) ?? []
    // Отрезная — диаметр×ширина×посадка, трёхсторонняя — диаметр×посадка×ширина.
    const [width, hole] = /дисков/i.test(name) ? [third, second] : [second, third]
    return { D: dia(D), d: dia(hole), width: width && `ширина ${num(width)}` }
  }],
  [/^freza-korpusnaya/, (name) => {
    const [, D, d] = /\s(?:\d?R)?(\d{2,3})-(\d\d)-\d+T/.exec(name) ?? []
    return { D: dia(D ?? find(name, /\sC\d\d-(\d+)-/)), d: dia(d) }
  }],
  [/^freza/, mill],
  [/^koronka/, (name) => ({ D: dia(diameter(name)) })],
  [/^(?:patron-cangovyi|opravka)/, toolHolder],
  [/^rastochnaya/, boringHead],
  [/^canga/, (name) => ({
    seat: find(name, /\s((?:ERS?|HY)\d\d)/),
    d: find(name, /-([МM]\d+)/) ?? dia(find(name, /\s(?:ERS?|HY)\d\d[-\s]+(\d+(?:\.\d+)?)(?!\d*\s?шт)/)),
  })],
  [/^patron-tokarnyi/, (name) => ({ D: dia(diameter(name)) })],
  [/^patron-sverlilnyi/, (name) => {
    const range = find(name, /\(([\d,]+-\d+)мм\)/)
    return { cone: find(name, /\s([ВB]\d\d)\s/), range: range && `Ø${range.replace('-', '–')}` }
  }],
  [/^kulachki/, (name) => {
    const size = diameter(name)
    return { chuck: size && `к патрону Ø${size}` }
  }],
  [/^vtulka-cilindr/, (name) => {
    const [, D, d] = /\s(\d\d)-(\d\d)/.exec(name) ?? []
    return { D: dia(D), d: dia(d) }
  }],
  [/^vtulka/, (name) => {
    const [, outer, inner] = /\s(\d)\/(\d)/.exec(name) ?? []
    return { cone: outer && `КМ${outer} → КМ${inner}`, L: find(name, /\((\d+)мм\)/) }
  }],
  [/^centr/, (name) => ({ D: dia(find(name, /\sD(\d+)мм/)), cone: morse(find(name, /(?:A-\d-|DS)(\d)/)) })],
  [/^tiski/, (name) => {
    const jaw = diameter(name)
    return { jaw: jaw && `губки ${jaw} мм` }
  }],
  [/^ugolnik/, (name) => {
    const [, H, L] = /\((\d+)х(\d+)/.exec(name) ?? []
    return { H, L }
  }],
  [/^lineika/, (name) => ({ L: diameter(name) })],
  [/^(?:shtangencirkul|mikrometr|indikator)/, measuring],
]

export function schemeSizes(file: string, name: string): Sizes {
  return READERS.find(([kind]) => kind.test(file))?.[1](name) ?? {}
}
