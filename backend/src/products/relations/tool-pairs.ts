/**
 * Что к чему в станочном инструменте: державка ↔ пластины, патрон ER ↔ цанги,
 * корпусное сверло ↔ пластины, метчик ↔ сверло под резьбу. Всё читается из
 * обозначения в названии (других данных в прайсе нет); завод берёт комплектом.
 */
export type ToolPair = {
  key: string;
  /** PART — «к этому товару», TOOL — «куда ставится». */
  role: 'PART' | 'TOOL';
  title: string;
  /** Начало названия и шаблон (POSIX, для Postgres `~`). */
  prefix: string;
  pattern: string;
};

const EXTERNAL = /\s[CDMPSW]([CDVSTWR])[A-Z]([A-Z])[RLN]\d{4}[A-Z](\d{2})/;
const INTERNAL =
  /\s[SACE]\d{2}[A-Z]-[CDMPSW]([CDVSTWR])[A-Z]([A-Z])[RL](\d{2})/;
const THREAD_HOLDER = /\sS([EN])([RL])\d{4}[A-Z](\d{2})/;
const INSERT = /\s([CDVSTWR])([A-Z])[A-Z]{2}\s?(\d{2})[\dT]\d\d{2}/;
const THREAD_INSERT = /\s(\d{2})([EIN])([RL])[\d.]/;
const DRILL_INSERT = /(SP|WC|SO)[A-Z]*0?(\d{2})(?:\(|\s|$)/;
const METRIC = /^(Метчик|Плашка)\D*?\s[МM](\d+(?:[.,]\d+)?)х(\d+(?:[.,]\d+)?)/;

const decimal = (value: number) => {
  const [whole, part] = String(value).split('.');
  return part ? `${whole}[.,]${part}0?` : `${whole}([.,]0)?`;
};

/**
 * Диаметр сверла под метрическую резьбу. У шагов 0,75 и 1,75 таблица округляет
 * вниз, у 0,35 и 0,45 сотые остаются: под М2,5 сверлят 2,05.
 */
export function tapDrill(size: number, pitch: number): number {
  const exact = Math.round((size - pitch) * 1000) / 100;
  if (pitch === 0.35 || pitch === 0.45) return exact / 10;
  return (pitch % 1 === 0.75 ? Math.floor(exact) : Math.round(exact)) / 10;
}

type Rule = [start: RegExp, read: (name: string) => ToolPair[]];

const RULES: Rule[] = [
  [
    /^Державка токарная/,
    (name) => {
      const holder = INTERNAL.exec(name) ?? EXTERNAL.exec(name);
      if (holder) {
        const [, shape, relief, size] = holder;
        return [
          {
            key: 'pair:inserts',
            role: 'PART',
            title: 'Пластины под эту державку',
            prefix: 'Пластина твердосплавная',
            pattern: `\\s${shape}${relief}[A-Z]{2}\\s?${size}[0-9T]`,
          },
        ];
      }
      const thread = THREAD_HOLDER.exec(name);
      if (!thread) return [];
      const [, side, hand, size] = thread;
      return [
        {
          key: 'pair:inserts',
          role: 'PART',
          title: `Резьбовые пластины ${size}${side === 'E' ? 'E' : 'I'}${hand}`,
          prefix: 'Пластина твердосплавная',
          pattern: `\\s${size}${side === 'E' ? 'E' : '[IN]'}${hand}[0-9]`,
        },
      ];
    },
  ],
  [
    /^Пластина твердосплавная/,
    (name) => {
      const thread = THREAD_INSERT.exec(name);
      if (thread) {
        const [, size, side, hand] = thread;
        return [
          {
            key: 'pair:holders',
            role: 'TOOL',
            title: 'Державки под эту пластину',
            prefix: 'Державка токарная',
            pattern: `\\sS${side === 'E' ? 'E' : 'N'}${hand}[0-9]{4}[A-Z]${size}`,
          },
        ];
      }
      const insert = INSERT.exec(name);
      if (!insert) return [];
      const [, shape, relief, size] = insert;
      const pairs: ToolPair[] = [
        {
          key: 'pair:holders',
          role: 'TOOL',
          title: 'Державки под эту пластину',
          prefix: 'Державка токарная',
          pattern: `[CDMPSW]${shape}[A-Z]${relief}([RLN][0-9]{4}[A-Z]|[RL])${size}`,
        },
      ];
      if (['SP', 'WC', 'SO'].includes(shape + relief)) {
        pairs.push({
          key: 'pair:drills',
          role: 'TOOL',
          title: 'Корпусные сверла под эту пластину',
          prefix: 'Сверло корпусное',
          pattern: `${shape}${relief}[A-Z]*0?${size}(\\(|\\s|$)`,
        });
      }
      return pairs;
    },
  ],
  [
    /^Сверло корпусное/,
    (name) => {
      const seat = DRILL_INSERT.exec(name);
      if (!seat) return [];
      const [, kind, size] = seat;
      return [
        {
          key: 'pair:inserts',
          role: 'PART',
          title: `Пластины ${kind}${size}`,
          prefix: 'Пластина твердосплавная',
          pattern: `\\s${kind}[A-Z]{2}\\s?${size}[0-9T]`,
        },
      ];
    },
  ],
  [
    /^Патрон (?:цанговый|резьбонарезной)/,
    (name) => {
      const series = /ER(\d\d)/.exec(name)?.[1];
      return series
        ? [
            {
              key: 'pair:collets',
              role: 'PART',
              title: `Цанги ER${series}`,
              prefix: 'Цанга',
              pattern: `ER${series}([^0-9]|$)`,
            },
          ]
        : [];
    },
  ],
  [
    /^Цанга/,
    (name) => {
      const series = /ER(\d\d)/.exec(name)?.[1];
      return series
        ? [
            {
              key: 'pair:chucks',
              role: 'TOOL',
              title: `Патроны под цанги ER${series}`,
              prefix: 'Патрон цанговый',
              pattern: `ER${series}([^0-9]|$)`,
            },
          ]
        : [];
    },
  ],
  [
    /^Оправка для расточных головок/,
    (name) => {
      const joint = /(CKB\d)/.exec(name)?.[1];
      return joint
        ? [
            {
              key: 'pair:heads',
              role: 'PART',
              title: `Расточные головки ${joint}`,
              prefix: 'Расточная головка',
              pattern: `${joint}-`,
            },
          ]
        : [];
    },
  ],
  [
    /^Расточная головка/,
    (name) => {
      const joint = /(CKB\d)/.exec(name)?.[1];
      return joint
        ? [
            {
              key: 'pair:arbors',
              role: 'PART',
              title: `Оправки ${joint}`,
              prefix: 'Оправка для расточных головок',
              pattern: `${joint}-`,
            },
          ]
        : [];
    },
  ],
  [
    METRIC,
    (name) => {
      const [, kind, sizeText, pitchText] = METRIC.exec(name)!;
      const size = Number(sizeText.replace(',', '.'));
      const pitch = Number(pitchText.replace(',', '.'));
      const thread = `М${size}х${pitch}`.replaceAll('.', ',');
      const same = `[МM]${decimal(size)}х${decimal(pitch)}([^0-9.,]|$)`;
      const left = /\sL[hH](?=\s|$)/.test(name);
      // Левую и правую резьбу не смешиваем: пара к левой есть не всегда.
      if (left) return [];
      if (kind === 'Плашка') {
        return [
          {
            key: 'pair:taps',
            role: 'PART',
            title: `Метчики ${thread}`,
            prefix: 'Метчик',
            pattern: `${same}(?!.*Lh)`,
          },
        ];
      }
      const dies: ToolPair = {
        key: 'pair:dies',
        role: 'PART',
        title: `Плашки ${thread}`,
        prefix: 'Плашка',
        pattern: `${same}(?!.*Lh)`,
      };
      // Раскатнику нужно отверстие больше, чем под нарезку.
      if (/бесструж/i.test(name)) return [dies];
      const drill = tapDrill(size, pitch);
      return [
        {
          key: 'pair:drills',
          role: 'PART',
          title: `Сверла ${String(drill).replace('.', ',')} мм под эту резьбу`,
          prefix: 'Сверло',
          pattern: `^Сверло ${decimal(drill)}мм`,
        },
        dies,
      ];
    },
  ],
];

/**
 * «Державка под CNMG1204», «пластины для MCLNR2525M12»: в названии искомого
 * этого кода нет, зато есть пара. Код пластины без радиуса дополняем — на
 * державку радиус не влияет.
 */
export function searchedPair(term: string): ToolPair | null {
  const wantsHolder = /держав/i.test(term);
  if (!wantsHolder && !/пластин/i.test(term)) return null;
  const code = term.toUpperCase().match(/[A-Z][A-Z\d-]*\d[A-Z\d-]*/)?.[0];
  if (!code) return null;
  if (!wantsHolder) return toolPairs(`Державка токарная ${code}`)[0] ?? null;
  const insert = /^[A-Z]{4}\d{2}[\dT]\d$/.test(code) ? `${code}08` : code;
  return (
    toolPairs(`Пластина твердосплавная ${insert}`).find(
      (pair) => pair.key === 'pair:holders',
    ) ?? null
  );
}

export function toolPairs(name: string): ToolPair[] {
  return RULES.find(([start]) => start.test(name))?.[1](name) ?? [];
}
