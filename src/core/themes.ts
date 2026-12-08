// Theme banks, built around the boss art (src/core/art.ts): each theme is a family of the kit's
// pictures, and its words are nouns from the same world. The day's boss is made of art from its
// theme and named after its head, so the name, the parts and the theme words all belong together.
// Words are English, uppercase, A-Z.

export type Slot = 'head' | 'body' | 'arm' | 'leg' | 'accessory';
export const SLOTS: readonly Slot[] = ['head', 'body', 'arm', 'leg', 'accessory'];

export interface Theme {
  id: string;
  name: string;
  /** Words that deal double damage on this theme's day. All nouns. */
  words: string[];
}

export const THEMES: Theme[] = [
  {
    id: 'kitchen',
    name: 'Kitchen',
    words: [
      'PAN', 'POT', 'PLATE', 'CUP', 'MUG', 'SALT', 'PEPPER', 'SUGAR', 'FLOUR', 'BREAD', 'BUTTER',
      'EGG', 'TEA', 'OVEN', 'FORK', 'SPOON', 'KNIFE', 'BOWL', 'JAR', 'LID', 'SOUP', 'PIE', 'CAKE',
      'TOAST', 'JAM', 'CHEF', 'DISH', 'SLICE', 'BUN', 'TEAPOT', 'KETTLE', 'WHISK', 'LADLE', 'APRON',
      'PIZZA', 'CHEESE', 'CONE', 'BERRY', 'APPLE', 'SALAD', 'FISH', 'MELON', 'LEMON', 'HONEY',
    ],
  },
  {
    id: 'space',
    name: 'Space',
    words: [
      'SPACE', 'STAR', 'MOON', 'SUN', 'PLANET', 'ROCKET', 'COMET', 'ORBIT', 'ALIEN', 'PROBE',
      'RADAR', 'BULB', 'LAMP', 'POD', 'ENGINE', 'MOTOR', 'GEM', 'ROBOT', 'LASER', 'NOVA', 'METEOR',
      'CRATER', 'GALAXY', 'NEBULA', 'SHIP', 'CREW', 'FUEL', 'DUST', 'RING', 'SKY', 'VOID', 'GLOVE',
      'HELMET', 'SIGNAL', 'WIRE', 'BOLT',
    ],
  },
  {
    id: 'garden',
    name: 'Garden',
    words: [
      'GARDEN', 'SEED', 'ROOT', 'LEAF', 'STEM', 'ROSE', 'TULIP', 'DAISY', 'WEED', 'SOIL', 'MUD',
      'WORM', 'SNAIL', 'BEE', 'ANT', 'SPIDER', 'WEB', 'MOTH', 'FLOWER', 'PETAL', 'BUD', 'THORN',
      'CACTUS', 'BERRY', 'APPLE', 'PEAR', 'SALAD', 'BUCKET', 'SPADE', 'RAKE', 'HOSE', 'FENCE',
      'SNAKE', 'BRANCH', 'FUNGUS', 'TWIG', 'POLLEN', 'HIVE', 'HOUSE', 'TOAD', 'VASE',
    ],
  },
  {
    id: 'sea',
    name: 'Sea',
    words: [
      'SEA', 'WAVE', 'TIDE', 'SAND', 'SHELL', 'CRAB', 'FISH', 'SHARK', 'WHALE', 'SQUID', 'KRAKEN',
      'CORAL', 'REEF', 'PEARL', 'OYSTER', 'CLAM', 'EEL', 'SNAKE', 'TOAD', 'KELP', 'SALT', 'BOAT',
      'SHIP', 'ANCHOR', 'NET', 'HOOK', 'GULL', 'DOCK', 'ISLAND', 'STORM', 'FOAM', 'SHORE', 'COIN',
      'GOLD', 'CHEST', 'PIRATE', 'BUCKET', 'TUNA',
    ],
  },
];

export function themeById(id: string): Theme {
  const t = THEMES.find((x) => x.id === id);
  if (!t) throw new Error(`unknown theme ${id}`);
  return t;
}
