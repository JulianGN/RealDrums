export interface OverlayRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface BeatVisualAnchor {
  readonly tick: number;
  readonly endTick: number;
  readonly measureIndex: number;
  readonly systemIndex: number;
  readonly onNotesX: number;
  readonly y: number;
  readonly height: number;
  readonly barEndX: number;
}

export interface MeasureVisualBox {
  readonly measureIndex: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface ScoreVisualLayout {
  readonly width: number;
  readonly height: number;
  readonly noteBoundsBySourceId: ReadonlyMap<number, OverlayRect>;
  readonly beatAnchors: readonly BeatVisualAnchor[];
  readonly measureBoxes: readonly MeasureVisualBox[];
}

export interface CursorGeometry {
  readonly x: number;
  readonly y: number;
  readonly height: number;
  readonly measureIndex: number;
}

export interface BoundsLike {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface NoteBoundsLike {
  readonly note: { readonly id: number };
  readonly noteHeadBounds: BoundsLike;
}

export interface BeatBoundsLike {
  readonly onNotesX: number;
  readonly beat: {
    readonly absolutePlaybackStart: number;
    readonly playbackDuration: number;
  };
  readonly notes: readonly NoteBoundsLike[] | null;
}

export interface BarBoundsLike {
  readonly visualBounds: BoundsLike;
  readonly beats: readonly BeatBoundsLike[];
}

export interface MasterBarBoundsLike {
  readonly index: number;
  readonly visualBounds: BoundsLike;
  readonly lineAlignedBounds?: BoundsLike;
  readonly bars: readonly BarBoundsLike[];
}

export interface StaffSystemBoundsLike {
  readonly visualBounds: BoundsLike;
  readonly realBounds: BoundsLike;
  readonly bars: readonly MasterBarBoundsLike[];
}

export interface BoundsLookupLike {
  readonly staffSystems: readonly StaffSystemBoundsLike[];
}

function toRect(bounds: BoundsLike): OverlayRect {
  return {
    x: bounds.x,
    y: bounds.y,
    w: bounds.w,
    h: bounds.h,
  };
}

/** Constrói um índice imutável de coordenadas de compassos, tempos e cabeças de nota. */
export function buildScoreVisualLayout(
  boundsLookup: BoundsLookupLike | null,
): ScoreVisualLayout | null {
  if (!boundsLookup || boundsLookup.staffSystems.length === 0) {
    return null;
  }

  const noteBoundsBySourceId = new Map<number, OverlayRect>();
  const measureBoxes: MeasureVisualBox[] = [];
  const anchorByTick = new Map<number, BeatVisualAnchor>();

  let maxWidth = 0;
  let maxHeight = 0;

  for (let systemIndex = 0; systemIndex < boundsLookup.staffSystems.length; systemIndex += 1) {
    const system = boundsLookup.staffSystems[systemIndex];
    if (!system) {
      continue;
    }

    maxWidth = Math.max(
      maxWidth,
      system.realBounds.x + system.realBounds.w,
      system.visualBounds.x + system.visualBounds.w,
    );
    maxHeight = Math.max(
      maxHeight,
      system.realBounds.y + system.realBounds.h,
      system.visualBounds.y + system.visualBounds.h,
    );

    for (const masterBarBounds of system.bars) {
      const boxBounds = masterBarBounds.lineAlignedBounds ?? masterBarBounds.visualBounds;
      measureBoxes.push({
        measureIndex: masterBarBounds.index,
        ...toRect(boxBounds),
      });

      for (const barBounds of masterBarBounds.bars) {
        const barEndX = barBounds.visualBounds.x + barBounds.visualBounds.w;
        const barY = barBounds.visualBounds.y;
        const barHeight = Math.max(16, barBounds.visualBounds.h);

        for (const beatBounds of barBounds.beats) {
          const tick = Math.max(0, beatBounds.beat.absolutePlaybackStart);
          const duration = Math.max(1, beatBounds.beat.playbackDuration);

          if (!anchorByTick.has(tick)) {
            anchorByTick.set(tick, {
              tick,
              endTick: tick + duration,
              measureIndex: masterBarBounds.index,
              systemIndex,
              onNotesX: beatBounds.onNotesX,
              y: barY,
              height: barHeight,
              barEndX,
            });
          }

          if (beatBounds.notes) {
            for (const noteBounds of beatBounds.notes) {
              noteBoundsBySourceId.set(noteBounds.note.id, toRect(noteBounds.noteHeadBounds));
            }
          }
        }
      }
    }
  }

  const beatAnchors = Array.from(anchorByTick.values()).sort((a, b) => a.tick - b.tick);
  measureBoxes.sort((a, b) => a.measureIndex - b.measureIndex);

  return {
    width: Math.ceil(maxWidth),
    height: Math.ceil(maxHeight),
    noteBoundsBySourceId,
    beatAnchors,
    measureBoxes,
  };
}

/** Normaliza e limita um intervalo de compassos (0-based) para seleção de loop. */
export function normalizeLoopMeasureRange(
  startMeasureIndex: number,
  endMeasureIndex: number,
  totalMeasures: number,
): { readonly startMeasureIndex: number; readonly endMeasureIndex: number } | null {
  if (!Number.isFinite(totalMeasures) || totalMeasures <= 0) {
    return null;
  }

  const maxIndex = Math.floor(totalMeasures) - 1;
  if (maxIndex < 0) {
    return null;
  }

  const safeStart = Number.isFinite(startMeasureIndex) ? Math.round(startMeasureIndex) : 0;
  const safeEnd = Number.isFinite(endMeasureIndex) ? Math.round(endMeasureIndex) : safeStart;
  const clampedStart = Math.min(maxIndex, Math.max(0, safeStart));
  const clampedEnd = Math.min(maxIndex, Math.max(0, safeEnd));

  return {
    startMeasureIndex: Math.min(clampedStart, clampedEnd),
    endMeasureIndex: Math.max(clampedStart, clampedEnd),
  };
}

/** Retorna a caixa visual do compasso que contém a coordenada (x, y), ou null. */
export function findMeasureBoxAtPoint(
  measureBoxes: readonly MeasureVisualBox[],
  x: number,
  y: number,
): MeasureVisualBox | null {
  for (const box of measureBoxes) {
    if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) {
      return box;
    }
  }
  return null;
}

/** Calcula a posição X/Y/altura do cursor interpolada suavemente pelo tick atual. */
export function computeCursorGeometry(
  layout: ScoreVisualLayout | null,
  currentTick: number,
): CursorGeometry | null {
  if (!layout || layout.beatAnchors.length === 0) {
    return null;
  }

  const anchors = layout.beatAnchors;
  const firstAnchor = anchors[0];
  if (!firstAnchor) {
    return null;
  }

  if (currentTick <= firstAnchor.tick) {
    return {
      x: firstAnchor.onNotesX,
      y: firstAnchor.y,
      height: firstAnchor.height,
      measureIndex: firstAnchor.measureIndex,
    };
  }

  let low = 0;
  let high = anchors.length - 1;
  let activeIndex = 0;
  while (low <= high) {
    const mid = (low + high) >>> 1;
    const candidate = anchors[mid];
    if (candidate && candidate.tick <= currentTick) {
      activeIndex = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  const anchor = anchors[activeIndex];
  if (!anchor) {
    return null;
  }

  const nextAnchor = anchors[activeIndex + 1];
  const sameLineAndBar =
    nextAnchor !== undefined &&
    nextAnchor.measureIndex === anchor.measureIndex &&
    nextAnchor.systemIndex === anchor.systemIndex &&
    nextAnchor.tick > anchor.tick;

  const targetX = sameLineAndBar ? nextAnchor.onNotesX : Math.max(anchor.onNotesX, anchor.barEndX);
  const spanTicks = sameLineAndBar
    ? nextAnchor.tick - anchor.tick
    : Math.max(1, anchor.endTick - anchor.tick);

  const rawProgress = (currentTick - anchor.tick) / spanTicks;
  const clampedProgress = Math.min(1, Math.max(0, rawProgress));

  return {
    x: anchor.onNotesX + clampedProgress * (targetX - anchor.onNotesX),
    y: anchor.y,
    height: anchor.height,
    measureIndex: anchor.measureIndex,
  };
}
