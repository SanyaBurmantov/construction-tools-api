import { fromLatinLayout } from './keyboard-layout';

describe('fromLatinLayout', () => {
  it.each([
    ['jndthnrf', 'отвертка'],
    ['ybdtkbh', 'нивелир'],
    ['gfzkmyfz cnfyw', 'паяльная станц'],
    ['Rhtgt;', 'крепеж'],
    ['cdthkj 8', 'сверло 8'],
  ])('%s → %s', (typed, meant) => {
    expect(fromLatinLayout(typed)).toBe(meant);
  });

  it.each(['отвертка', 'ct-3125', 'smz1-94635-10', '4813330000857', ''])(
    'не трогает «%s»',
    (term) => expect(fromLatinLayout(term)).toBeNull(),
  );
});
