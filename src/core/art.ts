// What each piece of boss art depicts, and the words that point at it. A part's word is never
// the picture's plain name: it is a clue, a synonym or something the picture calls up (an antenna
// is SIGNAL, a teapot is BREW), one drawn from `en` / `pt` each game. The boss is named after its
// head's clue. `name` is only for people reading this table.
// `n` is the file number in public/art/kit/<kind>/<n>.webp. `themes` are the theme ids
// (themes.ts) the piece calls up. Only the head has to match the day's theme; the other parts are
// drawn from all the art (a part that happens to match also counts as a theme word).
// Clues are nouns, A-Z only. A part's word is 4-6 letters (daily.ts PART_WORD): every piece needs
// a few clues in that range, in both languages.
// Add art: drop the file in the kit, run `npm run kit`, then add its line here.

export type ArtKind = 'head' | 'body' | 'arm' | 'feet';

export interface ArtLabel {
  n: number;
  name: string;
  en: string[];
  pt: string[];
  themes: string[];
}

export const ART: Record<ArtKind, ArtLabel[]> = {
  head: [
    { n: 1, name: 'teapot', en: ['BREW', 'STEAM', 'SPOUT'], pt: ['VAPOR', 'BICO', 'INFUSAO'], themes: ['kitchen'] },
    { n: 2, name: 'light bulb', en: ['IDEA', 'SPARK', 'WATT'], pt: ['IDEIA', 'FAISCA', 'WATT'], themes: ['space'] },
    { n: 3, name: 'lamp', en: ['GLOW', 'BEAM', 'FLARE'], pt: ['BRILHO', 'FEIXE', 'CLARAO'], themes: ['space'] },
    { n: 4, name: 'gold coin', en: ['CASH', 'PENNY', 'TOKEN', 'LOOT'], pt: ['TROCO', 'GRANA', 'OURO'], themes: ['sea'] },
    { n: 5, name: 'space capsule', en: ['LAUNCH', 'CREW', 'HATCH'], pt: ['MISSAO', 'NAVE'], themes: ['space'] },
    { n: 6, name: 'pizza slice', en: ['CRUST', 'CHEESE', 'SLICE'], pt: ['QUEIJO', 'MASSA', 'FATIA'], themes: ['kitchen'] },
    { n: 7, name: 'planet', en: ['ORBIT', 'COSMOS', 'RING'], pt: ['ORBITA', 'COSMO', 'ANEL'], themes: ['space'] },
    { n: 8, name: 'house', en: ['HOME', 'ROOF', 'PORCH'], pt: ['LAR', 'TELHADO', 'VARANDA', 'ABRIGO', 'PORTA', 'NINHO'], themes: ['garden'] },
    { n: 9, name: 'sea shell', en: ['SPIRAL', 'BEACH', 'CONCH'], pt: ['ESPIRAL', 'PRAIA', 'AREIA', 'PEROLA'], themes: ['sea'] },
    { n: 10, name: 'strawberry', en: ['JAM', 'FRUIT', 'SEED'], pt: ['GELEIA', 'FRUTA', 'SEMENTE'], themes: ['garden', 'kitchen'] },
    { n: 11, name: 'ice cream', en: ['SCOOP', 'SUNDAE', 'TREAT'], pt: ['BOLA', 'DOCE', 'GELADO'], themes: ['kitchen'] },
    { n: 12, name: 'bucket', en: ['PAIL', 'WELL', 'WATER'], pt: ['AGUA', 'POCO'], themes: ['garden', 'sea'] },
    { n: 13, name: 'frying pan', en: ['GRILL', 'IRON', 'FRY'], pt: ['FERRO', 'CHAPA', 'FRITURA'], themes: ['kitchen'] },
    { n: 14, name: 'cactus', en: ['THORN', 'DESERT', 'SPINE'], pt: ['ESPINHO', 'DESERTO', 'SECA', 'DUNA', 'SERTAO'], themes: ['garden'] },
    { n: 15, name: 'radar dish', en: ['SIGNAL', 'WAVE', 'DISH'], pt: ['SINAL', 'ONDA'], themes: ['space'] },
    { n: 16, name: 'fish head', en: ['GILL', 'FIN', 'SCALE'], pt: ['GUELRA', 'ESCAMA'], themes: ['sea'] },
  ],
  body: [
    { n: 1, name: 'moon', en: ['CRATER', 'TIDE', 'NIGHT'], pt: ['CRATERA', 'NOITE', 'MARE'], themes: ['space'] },
    { n: 2, name: 'toast', en: ['CRUMB', 'BREAD', 'CRUST'], pt: ['MIGALHA', 'PAO', 'FARELO', 'CAFE'], themes: ['kitchen'] },
    { n: 3, name: 'crystal', en: ['JEWEL', 'STONE', 'ROCK'], pt: ['JOIA', 'PEDRA'], themes: ['space'] },
    { n: 4, name: 'vase', en: ['URN', 'CLAY', 'JUG', 'KILN', 'GLAZE'], pt: ['BARRO', 'URNA', 'JARRO'], themes: ['garden'] },
    { n: 5, name: 'lettuce', en: ['LEAF', 'GREENS', 'SALAD'], pt: ['FOLHA', 'VERDURA', 'SALADA'], themes: ['garden', 'kitchen'] },
    { n: 6, name: 'coral', en: ['REEF', 'POLYP', 'LAGOON'], pt: ['RECIFE', 'LAGOA'], themes: ['sea'] },
    { n: 7, name: 'bumblebee', en: ['HONEY', 'HIVE', 'BUZZ', 'STING'], pt: ['MEL', 'COLMEIA', 'FERRAO', 'FAVO', 'POLEN'], themes: ['garden'] },
    { n: 8, name: 'sunflower', en: ['PETAL', 'BLOOM', 'POLLEN'], pt: ['PETALA', 'POLEN', 'BROTO'], themes: ['garden'] },
    { n: 9, name: 'apple', en: ['CORE', 'CIDER', 'PIE'], pt: ['CIDRA', 'FRUTA', 'POMAR'], themes: ['garden', 'kitchen'] },
    { n: 10, name: 'engine', en: ['PISTON', 'GEAR', 'STEAM'], pt: ['PISTAO', 'MOTOR', 'VAPOR'], themes: ['space'] },
  ],
  arm: [
    { n: 1, name: 'coral snake', en: ['VENOM', 'FANG', 'COIL'], pt: ['VENENO', 'PRESA', 'BOTE'], themes: ['garden', 'sea'] },
    { n: 2, name: 'cartoon glove', en: ['HAND', 'MITT', 'PALM'], pt: ['MAO', 'PALMA', 'DEDO'], themes: ['space'] },
    { n: 3, name: 'cartoon fist', en: ['PUNCH', 'BLOW', 'JAB'], pt: ['SOCO', 'MURRO'], themes: ['space'] },
    { n: 4, name: 'flower sprig', en: ['TWIG', 'STEM', 'BOUGH'], pt: ['GRAVETO', 'RAMO', 'CAULE'], themes: ['garden'] },
    { n: 5, name: 'fish', en: ['SUSHI', 'BAIT', 'CATCH'], pt: ['SUSHI', 'ISCA', 'PESCA'], themes: ['sea', 'kitchen'] },
    { n: 6, name: 'engraved arm', en: ['ELBOW', 'WRIST', 'HUG'], pt: ['PULSO', 'ABRACO'], themes: [] },
    { n: 7, name: 'muscle arm', en: ['BICEPS', 'FLEX', 'POWER'], pt: ['FORCA', 'BICEPS'], themes: [] },
    { n: 8, name: 'toadstool', en: ['SPORE', 'MOLD', 'CAP'], pt: ['ESPORO', 'MOFO'], themes: ['garden', 'kitchen'] },
  ],
  feet: [
    { n: 1, name: 'satellite', en: ['ORBIT', 'SPACE', 'SIGNAL'], pt: ['ORBITA', 'ESPACO', 'SINAL'], themes: ['space'] },
    { n: 2, name: 'roller skates', en: ['WHEEL', 'RINK', 'DISCO'], pt: ['RODA', 'PISTA'], themes: [] },
    { n: 3, name: 'radial engine', en: ['GEAR', 'PROP', 'ROTOR'], pt: ['HELICE', 'PISTAO'], themes: ['space'] },
    { n: 4, name: 'rocket burners', en: ['LAUNCH', 'FLAME', 'THRUST'], pt: ['CHAMA', 'FOGO', 'JATO'], themes: ['space'] },
    { n: 5, name: 'legs', en: ['KNEE', 'STEP', 'STRIDE'], pt: ['JOELHO', 'PASSO'], themes: [] },
    { n: 6, name: 'octopus', en: ['INK', 'SQUID', 'KRAKEN'], pt: ['TINTA', 'LULA'], themes: ['sea'] },
    { n: 7, name: 'cartoon shoes', en: ['LACE', 'SOLE', 'HEEL'], pt: ['SOLA', 'CADARCO', 'SALTO'], themes: [] },
    { n: 8, name: 'tarantula', en: ['WEB', 'SILK', 'FANG'], pt: ['TEIA', 'SEDA'], themes: ['garden'] },
  ],
};
