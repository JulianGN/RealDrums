import { memo, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { CountInProgress, CursorFrameListener } from '../../application/usePracticeSession.ts';
import type { ScoreTimeline } from '../../domain/score/scoreTimeline.ts';
import type { NoteEvaluation } from '../../domain/timing/timingEvaluator.ts';
import type { ScoreLayoutMode } from '../../infrastructure/score/alphaTabAdapter.ts';
import {
  findMeasureBoxAtPoint,
  type ScoreVisualLayout,
} from '../../infrastructure/score/scoreVisualLayout.ts';
import {
  buildNoteHoverIndex,
  findHoveredNoteAtPoint,
  type NoteHoverTarget,
} from './noteHoverLookup.ts';

export interface LoopMeasureRange {
  readonly startMeasureIndex: number;
  readonly endMeasureIndex: number;
}

export interface MeasureAnchorRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

interface ScoreOverlayRendererProps {
  readonly visualLayout: ScoreVisualLayout | null;
  readonly timeline: ScoreTimeline | null;
  readonly evaluations: ReadonlyMap<string, NoteEvaluation>;
  readonly evaluationVersion: number;
  readonly loopRange: LoopMeasureRange | null;
  readonly draftRangeStartMeasure?: number | null;
  readonly currentMeasureIndex?: number;
  readonly countInProgress: CountInProgress | null;
  readonly subscribeToCursorFrame: (listener: CursorFrameListener) => () => void;
  readonly isPlaying: boolean;
  readonly layoutMode: ScoreLayoutMode;
  readonly scrollContainerRef?: RefObject<HTMLDivElement | null>;
  readonly onClickMeasure: (measureIndex: number, anchor: MeasureAnchorRect) => void;
  readonly onSelectLoopRange?: (startMeasureIndex: number, endMeasureIndex: number) => void;
}

interface NoteRenderEntry {
  readonly noteId: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

interface MarkerAppearance {
  readonly color: string;
  readonly fill: string;
  readonly isMiss: boolean;
  readonly directionArrow: '<' | '>' | null;
}

interface CachedMarkerNode {
  readonly el: HTMLDivElement;
  signature: string;
}

function getMarkerAppearance(evaluation: NoteEvaluation): MarkerAppearance {
  if (evaluation.status === 'perfect') {
    return {
      color: '#10b981',
      fill: 'rgba(16, 185, 129, 0.22)',
      isMiss: false,
      directionArrow: null,
    };
  }

  if (evaluation.status === 'miss') {
    return {
      color: '#f43f5e',
      fill: 'rgba(244, 63, 94, 0.16)',
      isMiss: true,
      directionArrow: null,
    };
  }

  if (evaluation.withinTolerance) {
    return {
      color: '#f59e0b',
      fill: 'rgba(245, 158, 11, 0.2)',
      isMiss: false,
      directionArrow: null,
    };
  }

  return {
    color: '#ef4444',
    fill: 'rgba(239, 68, 68, 0.2)',
    isMiss: false,
    directionArrow: evaluation.status === 'early' ? '<' : '>',
  };
}

function applyMarkerElementStyle(
  el: HTMLDivElement,
  entry: NoteRenderEntry,
  style: MarkerAppearance,
): void {
  const cx = entry.x + entry.w / 2;
  const cy = entry.y + entry.h / 2;
  const rx = Math.max(7, entry.w * 0.72);
  const ry = Math.max(7, entry.h * 0.72);
  const width = rx * 2;
  const height = ry * 2;
  const left = cx - rx;
  const top = cy - ry;

  el.style.position = 'absolute';
  el.style.left = '0px';
  el.style.top = '0px';
  el.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0)`;
  el.style.width = `${width.toFixed(1)}px`;
  el.style.height = `${height.toFixed(1)}px`;
  el.style.borderRadius = '9999px';
  el.style.border = `1.8px solid ${style.color}`;
  el.style.backgroundColor = style.fill;
  el.style.boxSizing = 'border-box';
  el.style.display = 'flex';
  el.style.alignItems = 'center';
  el.style.justifyContent = 'center';
  el.style.fontSize = '11px';
  el.style.fontWeight = '700';
  el.style.lineHeight = '1';
  el.style.color = style.color;

  el.replaceChildren();

  if (style.isMiss) {
    el.textContent = '×';
    return;
  }

  if (style.directionArrow) {
    const arrow = document.createElement('span');
    arrow.textContent = style.directionArrow;
    arrow.style.position = 'absolute';
    arrow.style.top = '50%';
    arrow.style.transform = 'translateY(-50%)';
    arrow.style.fontSize = '10px';
    arrow.style.fontWeight = '700';
    arrow.style.color = style.color;
    if (style.directionArrow === '<') {
      arrow.style.right = 'calc(100% + 2px)';
    } else {
      arrow.style.left = 'calc(100% + 2px)';
    }
    el.appendChild(arrow);
  }
}

export const ScoreOverlayRenderer = memo(function ScoreOverlayRenderer({
  visualLayout,
  timeline,
  evaluations,
  evaluationVersion,
  loopRange,
  draftRangeStartMeasure = null,
  currentMeasureIndex = 0,
  countInProgress,
  subscribeToCursorFrame,
  isPlaying,
  layoutMode,
  scrollContainerRef,
  onClickMeasure,
  onSelectLoopRange,
}: ScoreOverlayRendererProps) {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const cursorRef = useRef<HTMLDivElement | null>(null);
  const activeMeasureRef = useRef<HTMLDivElement | null>(null);
  const markersLayerRef = useRef<HTMLDivElement | null>(null);
  const countInTrackRef = useRef<HTMLDivElement | null>(null);
  const countInFillRef = useRef<HTMLDivElement | null>(null);
  const countInPillRef = useRef<HTMLDivElement | null>(null);
  const countInPillFillRef = useRef<HTMLDivElement | null>(null);

  const markerNodesRef = useRef<Map<string, CachedMarkerNode>>(new Map());
  const lastActiveMeasureIdxRef = useRef<number>(-1);
  const lastCursorHeightRef = useRef<number>(-1);
  const lastCursorOpacityRef = useRef<string>('');
  const lastScrolledRowYRef = useRef<number>(-1);
  const lastScrolledMeasureRef = useRef<number>(-1);
  const didScrollForCountInRef = useRef<boolean>(false);
  const dragStateRef = useRef<{
    pointerId: number;
    startMeasureIndex: number;
    currentMeasureIndex: number;
    isRangeDrag: boolean;
  } | null>(null);
  const suppressNextClickRef = useRef<boolean>(false);

  const [hoveredNote, setHoveredNote] = useState<NoteHoverTarget | null>(null);
  const [dragPreviewRange, setDragPreviewRange] = useState<LoopMeasureRange | null>(null);

  const noteHoverIndex = useMemo(
    () => buildNoteHoverIndex(visualLayout, timeline),
    [visualLayout, timeline],
  );

  const noteRenderEntries = useMemo<readonly NoteRenderEntry[]>(() => {
    if (!visualLayout || !timeline) {
      return [];
    }

    const entries: NoteRenderEntry[] = [];
    for (const note of timeline.notes) {
      if (note.sourceNoteId === undefined) {
        continue;
      }
      const rect = visualLayout.noteBoundsBySourceId.get(note.sourceNoteId);
      if (!rect) {
        continue;
      }
      entries.push({
        noteId: note.id,
        x: rect.x,
        y: rect.y,
        w: rect.w,
        h: rect.h,
      });
    }
    return entries;
  }, [visualLayout, timeline]);

  const measureBoxByIndex = useMemo(() => {
    const map = new Map<
      number,
      { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
    >();
    if (!visualLayout) {
      return map;
    }
    for (const box of visualLayout.measureBoxes) {
      map.set(box.measureIndex, box);
    }
    return map;
  }, [visualLayout]);

  const activeHighlightRange = dragPreviewRange ?? loopRange;

  const loopBoxes = useMemo(() => {
    if (!visualLayout || !activeHighlightRange) {
      return [];
    }
    return visualLayout.measureBoxes.filter(
      (box) =>
        box.measureIndex >= activeHighlightRange.startMeasureIndex &&
        box.measureIndex <= activeHighlightRange.endMeasureIndex,
    );
  }, [visualLayout, activeHighlightRange]);

  const draftStartBox = useMemo(() => {
    if (
      dragPreviewRange !== null ||
      draftRangeStartMeasure === null ||
      draftRangeStartMeasure === undefined
    ) {
      return null;
    }
    return measureBoxByIndex.get(draftRangeStartMeasure) ?? null;
  }, [dragPreviewRange, draftRangeStartMeasure, measureBoxByIndex]);

  useEffect(() => {
    setHoveredNote(null);
    setDragPreviewRange(null);
    dragStateRef.current = null;
    suppressNextClickRef.current = false;
    lastActiveMeasureIdxRef.current = -1;
    lastCursorHeightRef.current = -1;
    lastCursorOpacityRef.current = '';
    lastScrolledRowYRef.current = -1;
    lastScrolledMeasureRef.current = -1;
    if (markersLayerRef.current) {
      markersLayerRef.current.replaceChildren();
    }
    markerNodesRef.current.clear();
  }, [visualLayout, timeline]);

  useEffect(() => {
    if (isPlaying) {
      setHoveredNote(null);
    }
  }, [isPlaying]);

  useEffect(() => {
    const layerEl = markersLayerRef.current;
    if (!layerEl) {
      return;
    }

    const cachedNodes = markerNodesRef.current;
    const fragment = document.createDocumentFragment();
    let hasAppends = false;

    for (const entry of noteRenderEntries) {
      const evaluation = evaluations.get(entry.noteId);
      const existing = cachedNodes.get(entry.noteId);

      if (!evaluation || evaluation.status === 'pending') {
        if (existing) {
          existing.el.remove();
          cachedNodes.delete(entry.noteId);
        }
        continue;
      }

      const signature = `${evaluation.status}:${evaluation.withinTolerance}`;
      if (existing && existing.signature === signature) {
        continue;
      }

      const style = getMarkerAppearance(evaluation);
      if (existing) {
        applyMarkerElementStyle(existing.el, entry, style);
        existing.signature = signature;
      } else {
        const el = document.createElement('div');
        applyMarkerElementStyle(el, entry, style);
        cachedNodes.set(entry.noteId, { el, signature });
        fragment.appendChild(el);
        hasAppends = true;
      }
    }

    if (hasAppends) {
      layerEl.appendChild(fragment);
    }
  }, [noteRenderEntries, evaluations, evaluationVersion]);

  useEffect(() => {
    const layoutWidth = visualLayout?.width ?? 0;

    return subscribeToCursorFrame((frame) => {
      const overlayEl = overlayRef.current;
      const cursorEl = cursorRef.current;
      const measureEl = activeMeasureRef.current;
      if (!overlayEl || !cursorEl || !measureEl) {
        return;
      }

      const cursor = frame.cursor;
      const countIn = frame.countIn;

      if (!cursor) {
        if (lastCursorOpacityRef.current !== '0') {
          lastCursorOpacityRef.current = '0';
          cursorEl.style.opacity = '0';
        }
        if (lastActiveMeasureIdxRef.current !== -1) {
          lastActiveMeasureIdxRef.current = -1;
          measureEl.style.opacity = '0';
        }
        didScrollForCountInRef.current = false;
        return;
      }

      cursorEl.style.transform = `translate3d(${(cursor.x - 1.25).toFixed(1)}px, ${cursor.y.toFixed(1)}px, 0)`;

      const nextHeight = Math.round(cursor.height);
      if (nextHeight !== lastCursorHeightRef.current) {
        lastCursorHeightRef.current = nextHeight;
        cursorEl.style.height = `${nextHeight}px`;
      }

      const nextOpacity = countIn ? (0.45 + 0.55 * (1 - countIn.beatProgress)).toFixed(2) : '1';
      if (nextOpacity !== lastCursorOpacityRef.current) {
        lastCursorOpacityRef.current = nextOpacity;
        cursorEl.style.opacity = nextOpacity;
      }

      const targetMeasureIdx = countIn ? countIn.targetMeasureIndex : cursor.measureIndex;
      const box = measureBoxByIndex.get(targetMeasureIdx);
      if (targetMeasureIdx !== lastActiveMeasureIdxRef.current) {
        lastActiveMeasureIdxRef.current = targetMeasureIdx;
        if (box) {
          measureEl.style.transform = `translate3d(${box.x.toFixed(1)}px, ${box.y.toFixed(1)}px, 0)`;
          measureEl.style.width = `${box.w.toFixed(1)}px`;
          measureEl.style.height = `${box.h.toFixed(1)}px`;
          measureEl.style.opacity = '1';
        } else {
          measureEl.style.opacity = '0';
        }
      }

      if (countIn) {
        const trackEl = countInTrackRef.current;
        const fillEl = countInFillRef.current;
        const pillEl = countInPillRef.current;
        const pillFillEl = countInPillFillRef.current;

        if (box && trackEl && fillEl) {
          const trackY = Math.max(2, box.y - 8);
          trackEl.style.transform = `translate3d(${box.x.toFixed(1)}px, ${trackY.toFixed(1)}px, 0)`;
          trackEl.style.width = `${box.w.toFixed(1)}px`;
          trackEl.style.opacity = '1';

          fillEl.style.transform = `translate3d(${box.x.toFixed(1)}px, ${trackY.toFixed(1)}px, 0) scaleX(${Math.max(0, Math.min(1, countIn.progress)).toFixed(3)})`;
          fillEl.style.width = `${box.w.toFixed(1)}px`;
          fillEl.style.opacity = '1';
        }

        if (pillEl) {
          const pillWidth = 172;
          const pillX = Math.max(
            4,
            Math.min(Math.max(4, layoutWidth - pillWidth - 4), cursor.x - 14),
          );
          const pillY = Math.max(4, cursor.y - 44);
          pillEl.style.transform = `translate3d(${pillX.toFixed(1)}px, ${pillY.toFixed(1)}px, 0)`;
        }

        if (pillFillEl) {
          pillFillEl.style.transform = `scaleX(${Math.max(0, Math.min(1, countIn.progress)).toFixed(3)})`;
        }
      } else {
        didScrollForCountInRef.current = false;
      }

      const shouldAutoScroll = isPlaying || (countIn !== null && !didScrollForCountInRef.current);
      if (!shouldAutoScroll) {
        lastScrolledRowYRef.current = -1;
        lastScrolledMeasureRef.current = -1;
        return;
      }

      if (countIn !== null) {
        didScrollForCountInRef.current = true;
      }

      if (layoutMode === 'horizontal') {
        const scrollContainer = scrollContainerRef?.current;
        if (scrollContainer && cursor.measureIndex !== lastScrolledMeasureRef.current) {
          lastScrolledMeasureRef.current = cursor.measureIndex;
          const leftBound = scrollContainer.scrollLeft + 80;
          const rightBound = scrollContainer.scrollLeft + scrollContainer.clientWidth - 180;
          if (cursor.x < leftBound || cursor.x > rightBound) {
            scrollContainer.scrollTo({
              left: Math.max(0, cursor.x - scrollContainer.clientWidth * 0.25),
              behavior: 'smooth',
            });
          }
        }
        return;
      }

      const rowY = Math.round(cursor.y);
      if (rowY !== lastScrolledRowYRef.current || countIn !== null) {
        lastScrolledRowYRef.current = rowY;
        const containerRect = overlayEl.getBoundingClientRect();
        const rowTopViewport = containerRect.top + cursor.y;
        const rowBottomViewport = rowTopViewport + cursor.height;
        if (rowTopViewport < 96 || rowBottomViewport > window.innerHeight - 120) {
          window.scrollBy({
            top: rowTopViewport - Math.round(window.innerHeight * 0.28),
            behavior: 'smooth',
          });
        }
      }
    });
  }, [
    subscribeToCursorFrame,
    measureBoxByIndex,
    isPlaying,
    layoutMode,
    scrollContainerRef,
    visualLayout?.width,
  ]);

  if (!visualLayout || visualLayout.width <= 0 || visualLayout.height <= 0) {
    return null;
  }

  const getScoreCoordinates = (
    clientX: number,
    clientY: number,
  ): { readonly x: number; readonly y: number } | null => {
    const overlayEl = overlayRef.current;
    if (!overlayEl) {
      return null;
    }
    const rect = overlayEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return null;
    }
    return {
      x: ((clientX - rect.left) * visualLayout.width) / rect.width,
      y: ((clientY - rect.top) * visualLayout.height) / rect.height,
    };
  };

  const handleInteractionPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!onSelectLoopRange || event.pointerType === 'touch' || event.button !== 0) {
      return;
    }
    const coords = getScoreCoordinates(event.clientX, event.clientY);
    if (!coords) {
      return;
    }
    const box = findMeasureBoxAtPoint(visualLayout.measureBoxes, coords.x, coords.y);
    if (!box) {
      return;
    }

    dragStateRef.current = {
      pointerId: event.pointerId,
      startMeasureIndex: box.measureIndex,
      currentMeasureIndex: box.measureIndex,
      isRangeDrag: false,
    };

    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignora caso o navegador não permita captura para este ponteiro
    }
  };

  const finishDragSelection = (
    event: React.PointerEvent<HTMLDivElement>,
    commit: boolean,
  ): void => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // Ignora caso a captura já tenha sido encerrada
      }
    }

    dragStateRef.current = null;
    setDragPreviewRange(null);

    if (commit && drag.isRangeDrag && drag.startMeasureIndex !== drag.currentMeasureIndex) {
      suppressNextClickRef.current = true;
      const start = Math.min(drag.startMeasureIndex, drag.currentMeasureIndex);
      const end = Math.max(drag.startMeasureIndex, drag.currentMeasureIndex);
      onSelectLoopRange?.(start, end);
    }
  };

  const handleInteractionClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    const coords = getScoreCoordinates(event.clientX, event.clientY);
    if (!coords) {
      return;
    }
    const box = findMeasureBoxAtPoint(visualLayout.measureBoxes, coords.x, coords.y);
    if (!box) {
      return;
    }
    event.stopPropagation();

    if (event.shiftKey && onSelectLoopRange) {
      const anchor = draftRangeStartMeasure ?? loopRange?.startMeasureIndex ?? currentMeasureIndex;
      const start = Math.min(anchor, box.measureIndex);
      const end = Math.max(anchor, box.measureIndex);
      onSelectLoopRange(start, end);
      return;
    }

    onClickMeasure(box.measureIndex, {
      x: box.x,
      y: box.y,
      w: box.w,
      h: box.h,
    });
  };

  const handleInteractionPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (drag && drag.pointerId === event.pointerId) {
      const coords = getScoreCoordinates(event.clientX, event.clientY);
      if (!coords) {
        return;
      }
      const box = findMeasureBoxAtPoint(visualLayout.measureBoxes, coords.x, coords.y);
      if (!box || box.measureIndex === drag.currentMeasureIndex) {
        return;
      }
      drag.currentMeasureIndex = box.measureIndex;
      if (box.measureIndex !== drag.startMeasureIndex) {
        drag.isRangeDrag = true;
      }
      setHoveredNote((prev) => (prev === null ? prev : null));
      setDragPreviewRange({
        startMeasureIndex: Math.min(drag.startMeasureIndex, drag.currentMeasureIndex),
        endMeasureIndex: Math.max(drag.startMeasureIndex, drag.currentMeasureIndex),
      });
      return;
    }

    if (isPlaying || noteHoverIndex.size === 0) {
      return;
    }
    const coords = getScoreCoordinates(event.clientX, event.clientY);
    if (!coords) {
      return;
    }
    const box = findMeasureBoxAtPoint(visualLayout.measureBoxes, coords.x, coords.y);
    if (!box) {
      setHoveredNote((prev) => (prev === null ? prev : null));
      return;
    }
    const match = findHoveredNoteAtPoint(noteHoverIndex, box.measureIndex, coords.x, coords.y);
    setHoveredNote((prev) => {
      if (prev?.noteId === match?.noteId) {
        return prev;
      }
      return match;
    });
  };

  const beatsPerBar = countInProgress?.beatsPerBar ?? 4;
  const activeBeatInBar = countInProgress?.beatInBar ?? 1;
  const dotSpacing = Math.min(18, Math.floor(104 / Math.max(1, beatsPerBar)));

  const hoveredRing = hoveredNote
    ? {
        cx: hoveredNote.x + hoveredNote.w / 2,
        cy: hoveredNote.y + hoveredNote.h / 2,
        rx: Math.max(7, hoveredNote.w * 0.72),
        ry: Math.max(7, hoveredNote.h * 0.72),
      }
    : null;

  const tooltipLeft = hoveredNote
    ? Math.max(48, Math.min(visualLayout.width - 48, hoveredNote.x + hoveredNote.w / 2))
    : 0;
  const placeTooltipBelow = hoveredNote ? hoveredNote.y < 42 : false;
  const tooltipTop = hoveredNote
    ? placeTooltipBelow
      ? hoveredNote.y + hoveredNote.h + 8
      : hoveredNote.y - 8
    : 0;

  const dragPreviewFirstBox = dragPreviewRange ? (loopBoxes[0] ?? null) : null;
  const isRangeLoopActive =
    dragPreviewRange === null &&
    loopRange !== null &&
    loopRange.endMeasureIndex > loopRange.startMeasureIndex;

  return (
    <div
      ref={overlayRef}
      style={{ width: visualLayout.width, height: visualLayout.height }}
      className="pointer-events-none absolute top-0 left-0 z-10"
      aria-hidden="true"
    >
      <div
        role="presentation"
        onPointerDown={handleInteractionPointerDown}
        onPointerMove={handleInteractionPointerMove}
        onPointerUp={(event) => finishDragSelection(event, true)}
        onPointerCancel={(event) => finishDragSelection(event, false)}
        onClick={handleInteractionClick}
        onMouseLeave={() => {
          setHoveredNote(null);
        }}
        className="pointer-events-auto absolute inset-0 cursor-pointer select-none"
      />

      {loopBoxes.map((box) => {
        const isDragPreview = dragPreviewRange !== null;
        const showStartBadge =
          !isDragPreview &&
          isRangeLoopActive &&
          loopRange !== null &&
          box.measureIndex === loopRange.startMeasureIndex;
        const showEndBadge =
          !isDragPreview &&
          isRangeLoopActive &&
          loopRange !== null &&
          box.measureIndex === loopRange.endMeasureIndex;

        return (
          <div
            key={`loop-box-${box.measureIndex}`}
            style={{
              transform: `translate3d(${box.x.toFixed(1)}px, ${box.y.toFixed(1)}px, 0)`,
              width: `${box.w.toFixed(1)}px`,
              height: `${box.h.toFixed(1)}px`,
            }}
            className={
              isDragPreview
                ? 'pointer-events-none absolute top-0 left-0 border-2 border-cyan-600 bg-cyan-500/18'
                : 'pointer-events-none absolute top-0 left-0 border border-dashed border-cyan-700/45 bg-cyan-600/8'
            }
          >
            {showStartBadge ? (
              <span className="absolute -top-2 left-1 rounded bg-cyan-700 px-1 py-0.5 font-mono text-[9px] font-bold leading-none text-white">
                A
              </span>
            ) : null}
            {showEndBadge ? (
              <span className="absolute -top-2 right-1 rounded bg-cyan-700 px-1 py-0.5 font-mono text-[9px] font-bold leading-none text-white">
                B
              </span>
            ) : null}
          </div>
        );
      })}

      {dragPreviewRange && dragPreviewFirstBox ? (
        <div
          style={{
            left: Math.max(4, Math.min(visualLayout.width - 196, dragPreviewFirstBox.x)),
            top: Math.max(4, dragPreviewFirstBox.y - 24),
          }}
          className="pointer-events-none absolute z-20 rounded bg-cyan-700 px-2 py-0.5 font-mono text-[10px] font-semibold whitespace-nowrap text-white shadow"
        >
          Loop: Comp. {dragPreviewRange.startMeasureIndex + 1} a{' '}
          {dragPreviewRange.endMeasureIndex + 1} (
          {dragPreviewRange.endMeasureIndex - dragPreviewRange.startMeasureIndex + 1} comp.)
        </div>
      ) : null}

      {draftStartBox !== null && draftRangeStartMeasure !== null ? (
        <div
          style={{
            transform: `translate3d(${draftStartBox.x.toFixed(1)}px, ${draftStartBox.y.toFixed(1)}px, 0)`,
            width: `${draftStartBox.w.toFixed(1)}px`,
            height: `${draftStartBox.h.toFixed(1)}px`,
          }}
          className="pointer-events-none absolute top-0 left-0 border-2 border-dashed border-amber-500 bg-amber-500/10"
        >
          <span className="absolute -top-2 left-1 rounded bg-amber-500 px-1 py-0.5 font-mono text-[9px] font-bold leading-none text-white">
            A
          </span>
        </div>
      ) : null}

      <div
        ref={activeMeasureRef}
        style={{ opacity: 0, willChange: 'transform' }}
        className="pointer-events-none absolute top-0 left-0 rounded border border-cyan-600/30 bg-cyan-600/6"
      />

      <div
        ref={markersLayerRef}
        className="pointer-events-none absolute inset-0 [contain:layout_style]"
      />

      <div
        ref={cursorRef}
        style={{
          width: 2.5,
          backgroundColor: '#0891b2',
          opacity: 0,
          willChange: 'transform',
        }}
        className="pointer-events-none absolute top-0 left-0 rounded-full"
      />

      {countInProgress ? (
        <>
          <div
            ref={countInTrackRef}
            style={{ height: 5, opacity: 0, willChange: 'transform' }}
            className="pointer-events-none absolute top-0 left-0 rounded-full bg-cyan-600/20"
          />
          <div
            ref={countInFillRef}
            style={{
              height: 5,
              opacity: 0,
              transformOrigin: 'left center',
              willChange: 'transform',
            }}
            className="pointer-events-none absolute top-0 left-0 rounded-full bg-cyan-600"
          />
          <div
            ref={countInPillRef}
            style={{ width: 172, height: 34, willChange: 'transform' }}
            className="pointer-events-none absolute top-0 left-0 flex flex-col justify-between rounded-[10px] border-[1.5px] border-cyan-500 bg-neutral-900 px-3 py-1.5 shadow-md"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-1">
                <span className="font-mono text-[13px] font-bold leading-none text-cyan-400">
                  {activeBeatInBar}
                </span>
                <span className="text-[10px] leading-none text-neutral-300">
                  /{beatsPerBar} ({countInProgress.remainingSeconds.toFixed(1)}s)
                </span>
              </div>
              <div className="flex items-center" style={{ gap: Math.max(3, dotSpacing - 9) }}>
                {Array.from({ length: beatsPerBar }, (_, idx) => {
                  const beatNum = idx + 1;
                  const isPastOrCurrent = beatNum <= activeBeatInBar;
                  const isCurrent = beatNum === activeBeatInBar;
                  return (
                    <span
                      key={`count-dot-${beatNum}`}
                      style={{
                        width: isCurrent ? 9 : 7,
                        height: isCurrent ? 9 : 7,
                        backgroundColor: isCurrent
                          ? '#06b6d4'
                          : isPastOrCurrent
                            ? '#0891b2'
                            : '#404040',
                      }}
                      className="inline-block rounded-full"
                    />
                  );
                })}
              </div>
            </div>
            <div className="h-[3px] w-full overflow-hidden rounded-full bg-neutral-800">
              <div
                ref={countInPillFillRef}
                style={{ transformOrigin: 'left center', willChange: 'transform' }}
                className="h-full w-full bg-cyan-500"
              />
            </div>
          </div>
        </>
      ) : null}

      {hoveredRing ? (
        <div
          style={{
            transform: `translate3d(${(hoveredRing.cx - hoveredRing.rx).toFixed(1)}px, ${(hoveredRing.cy - hoveredRing.ry).toFixed(1)}px, 0)`,
            width: `${(hoveredRing.rx * 2).toFixed(1)}px`,
            height: `${(hoveredRing.ry * 2).toFixed(1)}px`,
          }}
          className="pointer-events-none absolute top-0 left-0 rounded-full border-[1.6px] border-cyan-600 bg-cyan-600/15"
        />
      ) : null}

      {hoveredNote ? (
        <div
          role="tooltip"
          style={{
            left: tooltipLeft,
            top: tooltipTop,
            transform: placeTooltipBelow ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
          }}
          className="pointer-events-none absolute z-20 flex items-center gap-1.5 rounded-md border border-neutral-700 bg-neutral-900/95 px-2.5 py-1 text-xs whitespace-nowrap text-white shadow-md"
        >
          <span className="font-medium">{hoveredNote.label}</span>
          {hoveredNote.isGhost ? (
            <span className="rounded bg-neutral-700 px-1 py-0.5 text-[10px] text-neutral-200">
              Ghost
            </span>
          ) : null}
          {hoveredNote.isAccent ? (
            <span className="rounded bg-amber-500/20 px-1 py-0.5 text-[10px] text-amber-300">
              Acento
            </span>
          ) : null}
          <span className="font-mono text-[10px] text-cyan-300">{hoveredNote.defaultKeyLabel}</span>
        </div>
      ) : null}
    </div>
  );
});
