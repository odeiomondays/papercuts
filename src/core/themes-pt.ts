// pt-BR theme banks (debug build, ?lang=pt). Same theme ids as English, so a date gets the same
// theme in both. Words have no accents (Ç→C, Ã→A...), like a crossword: the board has A-Z only.
// All nouns; the boss's own part words come from src/core/art.ts.
import type { Theme } from './themes';

export const PT_THEMES: Theme[] = [
  {
    id: 'kitchen',
    name: 'Cozinha',
    words: [
      'PANELA', 'PRATO', 'XICARA', 'CANECA', 'SAL', 'PIMENTA', 'ACUCAR', 'FARINHA', 'PAO', 'MANTEIGA',
      'OVO', 'CHA', 'CAFE', 'FORNO', 'GARFO', 'COLHER', 'FACA', 'TIGELA', 'POTE', 'TAMPA', 'SOPA',
      'TORTA', 'BOLO', 'GELEIA', 'FATIA', 'MOLHO', 'ARROZ', 'FEIJAO', 'QUEIJO', 'BULE', 'AVENTAL',
      'PIZZA', 'SORVETE', 'MORANGO', 'MACA', 'ALFACE', 'PEIXE', 'TORRADA', 'LIMAO', 'MEL',
    ],
  },
  {
    id: 'space',
    name: 'Espaço',
    words: [
      'ESPACO', 'ESTRELA', 'LUA', 'SOL', 'PLANETA', 'FOGUETE', 'COMETA', 'ORBITA', 'NAVE', 'SONDA',
      'RADAR', 'LAMPADA', 'LUZ', 'MOTOR', 'CRISTAL', 'ROBO', 'LASER', 'METEORO', 'CRATERA', 'GALAXIA',
      'POEIRA', 'ANEL', 'CEU', 'ASTRO', 'LUVA', 'PUNHO', 'CAPSULA', 'ANTENA', 'MAQUINA', 'SINAL',
      'CAPACETE', 'FIO',
    ],
  },
  {
    id: 'garden',
    name: 'Jardim',
    words: [
      'JARDIM', 'SEMENTE', 'RAIZ', 'FOLHA', 'CAULE', 'ROSA', 'FLOR', 'PETALA', 'BROTO', 'ESPINHO',
      'CACTO', 'MORANGO', 'MACA', 'PERA', 'ALFACE', 'BALDE', 'PA', 'CERCA', 'COBRA', 'GALHO',
      'FUNGO', 'MINHOCA', 'LESMA', 'ABELHA', 'FORMIGA', 'ARANHA', 'TEIA', 'TERRA', 'LAMA', 'MATO',
      'CASA', 'SAPO', 'VASO', 'POLEN', 'COLMEIA',
    ],
  },
  {
    id: 'sea',
    name: 'Mar',
    words: [
      'MAR', 'ONDA', 'MARE', 'AREIA', 'CONCHA', 'SIRI', 'PEIXE', 'TUBARAO', 'BALEIA', 'LULA', 'POLVO',
      'CORAL', 'RECIFE', 'PEROLA', 'OSTRA', 'ENGUIA', 'COBRA', 'SAPO', 'ALGA', 'SAL', 'BARCO', 'NAVIO',
      'ANCORA', 'REDE', 'ANZOL', 'ILHA', 'PRAIA', 'ESPUMA', 'CAIS', 'GAIVOTA', 'MOEDA', 'OURO', 'BAU',
      'PIRATA', 'BALDE', 'ATUM',
    ],
  },
];

export const PT_SUFFIXES = ['INHO', 'OLA', 'ENTO', 'UDO', 'ILDA', 'OSO', 'ACO'];
