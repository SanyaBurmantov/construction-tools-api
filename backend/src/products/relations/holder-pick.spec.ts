import { fitsHolder, holderNeed, insertRank, matchHolder } from './holder-pick';

const need = (name: string) => holderNeed(name)!;

// Названия — как в каталоге.
describe('державка вместо напайного резца', () => {
  it('читает из резца вид, сечение, сторону и сплав', () => {
    expect(
      need(
        'Резец проходной упорный изогнутый 2103-0008 ВК8 левый 25х16х140 ГОСТ 18879',
      ),
    ).toMatchObject({ size: 25, left: true, castIron: true, internal: false });
    // Замены ISO нет: широкий чистовой, трапецеидальная резьба, ножи.
    expect(
      holderNeed('Резец чистовой широкий 2120-0054 ВК8 32х20х170 ГОСТ 18881'),
    ).toBeNull();
    expect(
      holderNeed(
        'Резец резьбовой для наружной трапецеидальной резьбы 2664-0009 ВК8 25х16х140',
      ),
    ).toBeNull();
    expect(
      holderNeed(
        'Нож твердосплавный для торцовых фрез 2020-0003 45° Т5К10 20х14х50',
      ),
    ).toBeNull();
  });

  it('берёт державку того же сечения и стороны', () => {
    const cutter = need(
      'Резец проходной упорный прямой 2101-0013 Т5К10 25х16х120 ГОСТ 18879',
    );
    expect(matchHolder(cutter, 'Державка токарная MCLNR2525M12')).toEqual({
      insert: { shape: 'CN', size: '12' },
      rank: 0,
    });
    expect(matchHolder(cutter, 'Державка токарная MCLNL2525M16')).toBeNull();
    expect(matchHolder(cutter, 'Державка токарная MCLNR2020K12')).toBeNull();
    // K — подрезная, уступ ею не точат.
    expect(matchHolder(cutter, 'Державка токарная MCKNR2525M12')).toBeNull();
  });

  it('расточная — по диаметру, отрезная и резьбовая — по своим кодам', () => {
    const bore = need(
      'Резец расточной для глухих отверстий 2141-0008 ВК8 20х20х170 ГОСТ 18883',
    );
    expect(matchHolder(bore, 'Державка токарная S20R-SDQCR11')?.insert).toEqual(
      { shape: 'DC', size: '11' },
    );
    expect(matchHolder(bore, 'Державка токарная S25S-SCLCR09')).toBeNull();
    const cutoff = need('Резец отрезной 2130-0009 Т5К10 25х16х140 ГОСТ 18884');
    expect(matchHolder(cutoff, 'Державка токарная MGEHR2525-5')).toEqual({
      insert: null,
      rank: 0,
    });
    const thread = need(
      'Резец резьбовой для внутренней резьбы 2662-0007 ВК8 20х20х200 ГОСТ 18885',
    );
    expect(matchHolder(thread, 'Державка токарная SNR0020R16')?.insert).toEqual(
      { shape: 'IR', size: '16' },
    );
  });

  it('пластина должна совпасть формой, задним углом и размером', () => {
    const cn12 = { shape: 'CN', size: '12' };
    expect(
      fitsHolder(cn12, 'Пластина твердосплавная CNMG120408-GT WF8125'),
    ).toBe(true);
    expect(fitsHolder(cn12, 'Пластина твердосплавная CNMG160608-GT')).toBe(
      false,
    );
    expect(fitsHolder(cn12, 'Пластина твердосплавная CCMT120408')).toBe(false);
    expect(
      fitsHolder(
        { shape: 'CC', size: '09' },
        'Пластина твердосплавная CCMT09T308-PF',
      ),
    ).toBe(true);
    expect(
      fitsHolder(
        { shape: 'IR', size: '16' },
        'Пластина твердосплавная 16NR1.25ISO, DM215',
      ),
    ).toBe(true);
    expect(
      fitsHolder(
        { shape: 'ER', size: '16' },
        'Пластина твердосплавная 16NR1.25ISO, DM215',
      ),
    ).toBe(false);
  });

  it('к ВК8 — пластина по чугуну, к Т5К10 — по стали', () => {
    const iron = need('Резец отрезной 2130-0009 ВК8 25х16х140');
    const steel = need('Резец отрезной 2130-0009 Т5К10 25х16х140');
    const k = 'Пластина твердосплавная DNMG150404-KMA ACK20E по чугуну';
    const p = 'Пластина твердосплавная CNMG120408 по стали';
    expect(insertRank(iron, k)).toBeLessThan(insertRank(iron, p));
    expect(insertRank(steel, p)).toBeLessThan(insertRank(steel, k));
  });
});
