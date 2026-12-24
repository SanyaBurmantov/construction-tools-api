/**
 * Прайс завода на резцы и ножи: «Резец отрезной ГОСТ 18884» — раздел,
 * «2130-0001 ВК8 16х10х100» — строка. Из них собирается полное название.
 */

/** Владелец, 2026-12-24: надпись на каждой позиции резца. */
export const CUTTER_NOTE =
  'Цена сохраняется при общем объёме резцов от 100 штук любых';

const ROOT = 'Металлорежущий инструмент';

const ABBREVIATIONS: Array<[RegExp, string]> = [
  [/рифлен\.\s*/i, 'рифленый '],
  [/тверд сплава/i, 'твердого сплава'],
  [/для торц\.$/i, 'для торцовых фрез'],
  [/подр\.\s*/i, 'подрезной '],
  [/отогн\.\s*/i, 'отогнутый '],
  [/прох\.\s*/i, 'проходной '],
  [/упорн?\.\s*/i, 'упорный '],
  [/изогн\.\s*/i, 'изогнутый '],
  [/прям\.\s*/i, 'прямой '],
  [/расточ\.\s*/i, 'расточной '],
  [/сквоз\.\s*/i, 'сквозных '],
  [/отв\.\s*/i, 'отверстий '],
  [/резьб\.\s*/i, 'резьбовой '],
  [/внутр\.\s*/i, 'внутренней '],
  [/наруж\.\s*/i, 'наружной '],
  [/трапец\.\s*/i, 'трапецеидальной '],
  [/чист\.\s*/i, 'чистовой '],
  [/шир\.\s*/i, 'широкий '],
  [/Резьбы$/, 'резьбы'],
];

/** Начало названия → раздел. Порядок важен: упорные — тоже «проходные». */
const SECTIONS: Array<[RegExp, string[]]> = [
  [/^Нож/, [ROOT, 'Фрезы', 'Ножи для торцовых фрез']],
  [/^Резец отрезной/, [ROOT, 'Резцы токарные', 'Резцы отрезные']],
  [/^Резец подрезной/, [ROOT, 'Резцы токарные', 'Резцы подрезные']],
  [
    /^Резец проходной упорный/,
    [ROOT, 'Резцы токарные', 'Резцы проходные упорные'],
  ],
  [/^Резец проходной/, [ROOT, 'Резцы токарные', 'Резцы проходные']],
  [/^Резец расточной/, [ROOT, 'Резцы токарные', 'Резцы расточные']],
  [/^Резец резьбовой/, [ROOT, 'Резцы токарные', 'Резцы резьбовые']],
  [/^Резец чистовой/, [ROOT, 'Резцы токарные', 'Резцы чистовые']],
];

const collapse = (text: string) => text.replace(/\s+/g, ' ').trim();

function expandSection(section: string) {
  const gost = /ГОСТ\s*(\d+)/i.exec(section)?.[1];
  const title = ABBREVIATIONS.reduce(
    (text, [from, to]) => text.replace(from, to),
    collapse(section.replace(/ГОСТ\s*\d+/i, '')),
  );
  return { title: collapse(title), gost: gost ? `ГОСТ ${gost}` : null };
}

export type Cutter = {
  sku: string;
  name: string;
  branch: string[];
  specs: Array<{ name: string; value: string }>;
  note: string | null;
};

export function cutterFrom(section: string, row: string): Cutter {
  const { title, gost } = expandSection(section);
  // «2103-0011ВК8», «60*ВК8», «лев», латинская «x» между размерами.
  const line = collapse(
    row
      .replace(/^(\d{4}-\d{4})/, '$1 ')
      .replace(/(\d)\*\s*/g, '$1° ')
      .replace(/(?<!\p{L})лев(?:\.|(?!\p{L}))/giu, 'левый')
      .replace(/(\d)\s*[xх]\s*(?=\d)/gi, '$1х'),
  );
  const size = /\d+(?:,\d+)?(?:х\d+(?:,\d+)?){2}/.exec(line)?.[0];
  const grade = /(?<!\p{L})(?:ВК|Т\d+К)\d+/u.exec(line)?.[0];
  const isCutter = title.startsWith('Резец');
  return {
    // Обозначение по ГОСТ и марка сплава — по ним резец и заказывают.
    sku: collapse(size ? line.replace(size, '') : line),
    name: collapse([title, line, gost].filter(Boolean).join(' ')),
    branch: SECTIONS.find(([start]) => start.test(title))?.[1] ?? [
      ROOT,
      isCutter ? 'Резцы токарные' : 'Прочий режущий инструмент',
    ],
    specs: [
      { name: 'Твердый сплав', value: grade },
      { name: isCutter ? 'Размер (HхBхL), мм' : 'Размер, мм', value: size },
      { name: 'Стандарт', value: gost },
    ].filter((spec): spec is { name: string; value: string } =>
      Boolean(spec.value),
    ),
    note: isCutter ? CUTTER_NOTE : null,
  };
}
