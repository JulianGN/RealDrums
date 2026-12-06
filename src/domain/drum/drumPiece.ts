import { z } from 'zod';

export const DRUM_PIECES = [
  'kick',
  'snare',
  'snare_rim',
  'hihat_closed',
  'hihat_open',
  'hihat_pedal',
  'tom_high',
  'tom_mid',
  'tom_low',
  'crash',
  'ride',
  'ride_bell',
] as const;

export const DrumPieceSchema = z.enum(DRUM_PIECES);

export type DrumPiece = z.infer<typeof DrumPieceSchema>;

export type DrumPieceCategory = 'core' | 'cymbal' | 'tom';

export interface DrumPieceMetadata {
  readonly piece: DrumPiece;
  readonly label: string;
  readonly shortLabel: string;
  readonly category: DrumPieceCategory;
  readonly defaultKeyLabel: string;
  readonly defaultKeyCodes: readonly string[];
}

export const DRUM_PIECE_CATALOG: readonly DrumPieceMetadata[] = [
  {
    piece: 'kick',
    label: 'Bumbo',
    shortLabel: 'Bumbo',
    category: 'core',
    defaultKeyLabel: 'Espaço / B',
    defaultKeyCodes: ['Space', 'KeyB'],
  },
  {
    piece: 'snare',
    label: 'Caixa',
    shortLabel: 'Caixa',
    category: 'core',
    defaultKeyLabel: 'F / J',
    defaultKeyCodes: ['KeyF', 'KeyJ'],
  },
  {
    piece: 'snare_rim',
    label: 'Aro da Caixa',
    shortLabel: 'Aro',
    category: 'core',
    defaultKeyLabel: 'G',
    defaultKeyCodes: ['KeyG'],
  },
  {
    piece: 'hihat_closed',
    label: 'Chimbal Fechado',
    shortLabel: 'HH Fech.',
    category: 'cymbal',
    defaultKeyLabel: 'D',
    defaultKeyCodes: ['KeyD'],
  },
  {
    piece: 'hihat_open',
    label: 'Chimbal Aberto',
    shortLabel: 'HH Aberto',
    category: 'cymbal',
    defaultKeyLabel: 'E',
    defaultKeyCodes: ['KeyE'],
  },
  {
    piece: 'hihat_pedal',
    label: 'Chimbal Pedal',
    shortLabel: 'HH Pedal',
    category: 'cymbal',
    defaultKeyLabel: 'C',
    defaultKeyCodes: ['KeyC'],
  },
  {
    piece: 'tom_high',
    label: 'Tom Agudo',
    shortLabel: 'Tom 1',
    category: 'tom',
    defaultKeyLabel: 'R',
    defaultKeyCodes: ['KeyR'],
  },
  {
    piece: 'tom_mid',
    label: 'Tom Médio',
    shortLabel: 'Tom 2',
    category: 'tom',
    defaultKeyLabel: 'T',
    defaultKeyCodes: ['KeyT'],
  },
  {
    piece: 'tom_low',
    label: 'Surdo',
    shortLabel: 'Surdo',
    category: 'tom',
    defaultKeyLabel: 'Y',
    defaultKeyCodes: ['KeyY'],
  },
  {
    piece: 'crash',
    label: 'Prato Crash',
    shortLabel: 'Crash',
    category: 'cymbal',
    defaultKeyLabel: 'U',
    defaultKeyCodes: ['KeyU'],
  },
  {
    piece: 'ride',
    label: 'Prato Ride',
    shortLabel: 'Ride',
    category: 'cymbal',
    defaultKeyLabel: 'I',
    defaultKeyCodes: ['KeyI'],
  },
  {
    piece: 'ride_bell',
    label: 'Cúpula do Ride',
    shortLabel: 'Cúpula',
    category: 'cymbal',
    defaultKeyLabel: 'O',
    defaultKeyCodes: ['KeyO'],
  },
];

const METADATA_BY_PIECE = DRUM_PIECE_CATALOG.reduce(
  (acc, item) => {
    acc[item.piece] = item;
    return acc;
  },
  {} as Record<DrumPiece, DrumPieceMetadata>,
);

/** Retorna os metadados de exibição e atalho padrão de uma peça de bateria. */
export function getDrumPieceMetadata(piece: DrumPiece): DrumPieceMetadata {
  return METADATA_BY_PIECE[piece];
}
