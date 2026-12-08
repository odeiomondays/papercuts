// Language packs: what the board deals and what the day's creature is made of. English is the
// game; pt-BR is a debug build (?lang=pt) for playtesting in Portuguese.
import { THEMES, type Theme } from './themes';
import { PT_SUFFIXES, PT_THEMES } from './themes-pt';

export type LangId = 'en' | 'pt';

export interface LangPack {
  id: LangId;
  /** Loose letters are drawn from this string (letters repeat by frequency). Q comes as QU. */
  freq: string;
  /** Letter groups a clipping may keep as one piece. */
  syllables: Set<string>;
  /** Syllable pieces that can drop on their own. */
  loose: string[];
  themes: Theme[];
  suffixes: string[];
  /** Dictionary file under public/. */
  dict: string;
}

export const LANGS: Record<LangId, LangPack> = {
  en: {
    id: 'en',
    freq: 'EEEEEEEEEEEETTTTTTTTTAAAAAAAAOOOOOOOIIIIIIINNNNNNNSSSSSSHHHHHHRRRRRRDDDDLLLLCCCUUUMMMWWFFGGYYPPBBVKJXQZ',
    syllables: new Set(['ING', 'TH', 'CH', 'SH', 'ST', 'ER', 'ED', 'EN', 'RE', 'OU', 'CK', 'LL', 'EE', 'OO', 'AR', 'OR', 'QU']),
    loose: ['ING', 'ER', 'ED', 'TH', 'ST', 'RE', 'SH', 'CH'],
    themes: THEMES,
    suffixes: ['INGTON', 'WICK', 'BOTTOM', 'STER', 'ELLA', 'O', 'WORTH'],
    dict: 'dict.txt',
  },
  pt: {
    id: 'pt',
    // Portuguese letter frequency, rounded to ~100 draws
    freq: 'AAAAAAAAAAAAAAAEEEEEEEEEEEEEOOOOOOOOOOOSSSSSSSSRRRRRRRIIIIIINNNNNDDDDDMMMMMUUUUUTTTTCCCCLLLPPPVVGHQBFZJX',
    syllables: new Set(['QU', 'NH', 'LH', 'CH', 'AO', 'CAO', 'AR', 'ER', 'OR', 'ES', 'AS', 'OS', 'EM', 'RR', 'SS', 'DE', 'RA']),
    loose: ['AO', 'ES', 'AR', 'OS', 'AS', 'NH', 'CAO', 'DO'],
    themes: PT_THEMES,
    suffixes: PT_SUFFIXES,
    dict: 'dict-pt.txt',
  },
};
