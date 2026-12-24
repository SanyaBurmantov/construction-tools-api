/**
 * Чем заменить напайной резец: державка ISO того же сечения и пластины к ней.
 * Владелец, 2026-12-24: на резцах зарабатываем мало, державки и пластины
 * возим сами — карточка резца должна сразу показывать, на что перейти.
 */

export type HolderNeed = {
  /** Наружная державка — квадрат с высотой резца, расточная — круг. */
  internal: boolean;
  size: number;
  left: boolean;
  /** Буквы угла в плане (ISO 5608 / 6261), лучшие первыми. */
  styles: string;
  /** Отрезные и резьбовые державки обозначаются не по ISO 5608. */
  special: 'cutoff' | 'thread' | null;
  /** ВК8 — по чугуну, Т15К6 и Т5К10 — по стали. */
  castIron: boolean;
};

type Kind = Pick<HolderNeed, 'internal' | 'styles' | 'special'>;

/** Чистового широкого и трапецеидального здесь нет: ISO-замены им нет. */
const KINDS: Array<[RegExp, Kind]> = [
  [/^Резец отрезной/, { internal: false, styles: '', special: 'cutoff' }],
  [/^Резец подрезной/, { internal: false, styles: 'LKF', special: null }],
  [
    /^Резец проходной упорный/,
    { internal: false, styles: 'LJG', special: null },
  ],
  [/^Резец проходной/, { internal: false, styles: 'SDBL', special: null }],
  [
    /^Резец расточной для глухих/,
    { internal: true, styles: 'LQUX', special: null },
  ],
  [/^Резец расточной/, { internal: true, styles: 'KLFQU', special: null }],
  [
    /^Резец резьбовой для внутренней/,
    { internal: true, styles: '', special: 'thread' },
  ],
  [
    /^Резец резьбовой для наружной резьбы/,
    { internal: false, styles: '', special: 'thread' },
  ],
];

export function holderNeed(name: string): HolderNeed | null {
  const kind = KINDS.find(([start]) => start.test(name))?.[1];
  const size = /\s(\d{2})х\d{2}х\d{2,3}(?:\s|$)/.exec(name)?.[1];
  if (!kind || !size) return null;
  return {
    ...kind,
    size: Number(size),
    left: /\sлевый(?:\s|$)/.test(name),
    castIron: /\sВК8(?:\s|$)/.test(name),
  };
}

type Holder = {
  /** Форма, задний угол и размер пластины: «CN» + «12». */
  insert: { shape: string; size: string } | null;
  /** Меньше — ближе к резцу. */
  rank: number;
};

const EXTERNAL = /\s([CDMPSW])([A-Z])([A-Z])([A-Z])([RLN])(\d{4})[A-Z](\d{2})/;
const INTERNAL =
  /\s[SACE](\d{2})[A-Z]-([CDMPSW])([A-Z])([A-Z])([A-Z])([RL])(\d{2})/;
const CUTOFF = /\s(?:MGEH|TTE)([RL])(\d{4})/;
const THREAD_EXTERNAL = /\sSE([RL])(\d{4})[A-Z](\d{2})/;
const THREAD_INTERNAL = /\sSN([RL])00(\d{2})[A-Z](\d{2})/;

/** Подходит ли державка под резец и какая пластина в неё ставится. */
export function matchHolder(need: HolderNeed, name: string): Holder | null {
  const hand = need.left ? 'L' : 'R';
  const square = `${need.size}${need.size}`;

  if (need.special === 'cutoff') {
    const match = CUTOFF.exec(name);
    return match && match[1] === hand && match[2] === square
      ? { insert: null, rank: 0 }
      : null;
  }
  if (need.special === 'thread') {
    const match = (need.internal ? THREAD_INTERNAL : THREAD_EXTERNAL).exec(
      name,
    );
    const size = need.internal ? String(need.size) : square;
    return match && match[1] === hand && match[2] === size
      ? {
          insert: { shape: need.internal ? 'IR' : 'ER', size: match[3] },
          rank: 0,
        }
      : null;
  }

  let parts: { shape: string; style: string; relief: string; hand: string };
  let size: string;
  if (need.internal) {
    const match = INTERNAL.exec(name);
    if (!match || Number(match[1]) !== need.size) return null;
    parts = {
      shape: match[3],
      style: match[4],
      relief: match[5],
      hand: match[6],
    };
    size = match[7];
  } else {
    const match = EXTERNAL.exec(name);
    if (!match || match[6] !== square) return null;
    parts = {
      shape: match[2],
      style: match[3],
      relief: match[4],
      hand: match[5],
    };
    size = match[7];
  }
  const rank = need.styles.indexOf(parts.style);
  // Круглой пластиной (R) уступ и торец не точат.
  if (rank < 0 || parts.shape === 'R') return null;
  if (parts.hand !== hand && parts.hand !== 'N') return null;
  return { insert: { shape: parts.shape + parts.relief, size }, rank };
}

/** Ставится ли пластина в державку. */
export function fitsHolder(
  insert: NonNullable<Holder['insert']>,
  name: string,
): boolean {
  const { shape, size } = insert;
  const code =
    shape === 'IR' || shape === 'ER'
      ? // «16NR» — тот же внутренний профиль у части производителей.
        // ISO — метрическая резьба: без него канавочные и трапецеидальные.
        `${size}${shape === 'IR' ? '[IN]R' : 'ER'}[\\d.]+\\s?ISO`
      : `${shape}[A-Z]{2}${size}(?=\\d|T)`;
  return new RegExp(`\\s${code}`).test(name);
}

/** Меньше — лучше: сплав под тот же материал, что у резца. */
export function insertRank(need: HolderNeed, name: string): number {
  const castIron = /чугун/i.test(name) || /\s[A-Z]{2}MA\d/.test(name);
  const steel = /стал/i.test(name) && !/нерж|жаропроч/i.test(name);
  if (need.castIron) return castIron ? 0 : 1;
  if (castIron && !steel) return 2;
  return steel ? 0 : 1;
}
