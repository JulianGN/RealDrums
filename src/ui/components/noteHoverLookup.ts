import { getDrumPieceMetadata, type DrumPiece } from '../../domain/drum/drumPiece.ts';
import type { ExpectedDrumNote } from '../../domain/score/scoreTimeline.ts';
import type { ScoreVisualLayout } from '../../infrastructure/score/scoreVisualLayout.ts';

export interface NoteHoverTarget {
  readonly noteId: string;
  readonly measureIndex: number;
  readonly piece: DrumPiece;
  readonly label: string;
  readonly defaultKeyLabel: string;
  readonly isGhost: boolean;
  readonly isAccent: boolean;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export type NoteHoverIndexByMeasure = ReadonlyMap<number, readonly NoteHoverTarget[]>;

const MIN_HIT_SIZE_PX = 14;
const HIT_PADDING_PX = 4;

/** Constrói um índice de alvos de hover por compasso combinando timeline e bounds visuais. */
export function buildNoteHoverIndex(
  visualLayout: ScoreVisualLayout | null,
  timeline: { readonly notes: readonly ExpectedDrumNote[] } | null,
): NoteHoverIndexByMeasure {
  const byMeasure = new Map<number, NoteHoverTarget[]>();
  if (!visualLayout || !timeline) {
    return byMeasure;
  }

  for (const note of timeline.notes) {
    if (note.sourceNoteId === undefined) {
      continue;
    }

    const rect = visualLayout.noteBoundsBySourceId.get(note.sourceNoteId);
    if (!rect) {
      continue;
    }

    const metadata = getDrumPieceMetadata(note.piece);
    const target: NoteHoverTarget = {
      noteId: note.id,
      measureIndex: note.measureIndex,
      piece: note.piece,
      label: metadata.label,
      defaultKeyLabel: metadata.defaultKeyLabel,
      isGhost: note.isGhost,
      isAccent: note.isAccent,
      x: rect.x,
      y: rect.y,
      w: rect.w,
      h: rect.h,
    };

    const existing = byMeasure.get(note.measureIndex);
    if (existing) {
      existing.push(target);
    } else {
      byMeasure.set(note.measureIndex, [target]);
    }
  }

  return byMeasure;
}

/** Encontra a nota mais próxima sob a coordenada (x, y) dentro do compasso informado. */
export function findHoveredNoteAtPoint(
  indexByMeasure: NoteHoverIndexByMeasure,
  measureIndex: number,
  pointX: number,
  pointY: number,
): NoteHoverTarget | null {
  const candidates = indexByMeasure.get(measureIndex);
  if (!candidates || candidates.length === 0) {
    return null;
  }

  let bestMatch: NoteHoverTarget | null = null;
  let bestDistanceSq = Number.POSITIVE_INFINITY;

  for (const candidate of candidates) {
    const cx = candidate.x + candidate.w / 2;
    const cy = candidate.y + candidate.h / 2;
    const halfW = Math.max(MIN_HIT_SIZE_PX / 2, candidate.w / 2 + HIT_PADDING_PX);
    const halfH = Math.max(MIN_HIT_SIZE_PX / 2, candidate.h / 2 + HIT_PADDING_PX);

    const dx = pointX - cx;
    const dy = pointY - cy;

    if (Math.abs(dx) <= halfW && Math.abs(dy) <= halfH) {
      const distanceSq = dx * dx + dy * dy;
      if (distanceSq < bestDistanceSq) {
        bestDistanceSq = distanceSq;
        bestMatch = candidate;
      }
    }
  }

  return bestMatch;
}
