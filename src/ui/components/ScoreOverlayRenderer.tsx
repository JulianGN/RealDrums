import { useEffect, useMemo, useRef, useState } from 'react';
import type { CountInProgress, CursorFrameListener } from '../../application/usePracticeSession.ts';
import type { ScoreTimeline } from '../../domain/score/scoreTimeline.ts';
import type { NoteEvaluation } from '../../domain/timing/timingEvaluator.ts';
import type { ScoreVisualLayout } from '../../infrastructure/score/scoreVisualLayout.ts';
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
  readonly countInProgress: CountInProgress | null;
  readonly subscribeToCursorFrame: (listener: CursorFrameListener) => () => void;
  readonly isPlaying: boolean;
  readonly onClickMeasure: (measureIndex: number, anchor: MeasureAnchorRect) => void;
}

interface EvaluatedNoteMarker {
  readonly noteId: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly color: string;
  readonly fill: string;
  readonly isMiss: boolean;
  readonly directionArrow: '<' | '>' | null;
}

function getMarkerAppearance(evaluation: NoteEvaluation): {
  readonly color: string;
  readonly fill: string;
  readonly isMiss: boolean;
  readonly directionArrow: '<' | '>' | null;
} {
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

export function ScoreOverlayRenderer({
  visualLayout,
  timeline,
  evaluations,
  evaluationVersion,
  loopRange,
  countInProgress,
  subscribeToCursorFrame,
  isPlaying,
  onClickMeasure,
}: ScoreOverlayRendererProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const cursorLineRef = useRef<SVGLineElement | null>(null);
  const activeMeasureRectRef = useRef<SVGRectElement | null>(null);
  const countInGroupRef = useRef<SVGGElement | null>(null);
  const countInMeasureTrackRef = useRef<SVGRectElement | null>(null);
  const countInMeasureFillRef = useRef<SVGRectElement | null>(null);
  const countInPillGroupRef = useRef<SVGGElement | null>(null);
  const countInPillFillRef = useRef<SVGRectElement | null>(null);
  const lastScrolledKeyRef = useRef<string>('');
  const didScrollForCountInRef = useRef<boolean>(false);
  const [hoveredNote, setHoveredNote] = useState<NoteHoverTarget | null>(null);

  const noteHoverIndex = useMemo(
    () => buildNoteHoverIndex(visualLayout, timeline),
    [visualLayout, timeline],
  );

  useEffect(() => {
    setHoveredNote(null);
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

  const markers = useMemo<readonly EvaluatedNoteMarker[]>(() => {
    if (!visualLayout || !timeline) {
      return [];
    }

    const result: EvaluatedNoteMarker[] = [];
    for (const note of timeline.notes) {
      if (note.sourceNoteId === undefined) {
        continue;
      }

      const evaluation = evaluations.get(note.id);
      if (!evaluation || evaluation.status === 'pending') {
        continue;
      }

      const rect = visualLayout.noteBoundsBySourceId.get(note.sourceNoteId);
      if (!rect) {
        continue;
      }

      const style = getMarkerAppearance(evaluation);
      result.push({
        noteId: note.id,
        x: rect.x,
        y: rect.y,
        w: rect.w,
        h: rect.h,
        color: style.color,
        fill: style.fill,
        isMiss: style.isMiss,
        directionArrow: style.directionArrow,
      });
    }

    return result;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visualLayout, timeline, evaluations, evaluationVersion]);

  useEffect(() => {
    const svgWidth = visualLayout?.width ?? 0;

    return subscribeToCursorFrame((frame) => {
      const cursorEl = cursorLineRef.current;
      const measureEl = activeMeasureRectRef.current;
      const countInGroupEl = countInGroupRef.current;
      const countInTrackEl = countInMeasureTrackRef.current;
      const countInFillEl = countInMeasureFillRef.current;
      const countInPillEl = countInPillGroupRef.current;
      const countInPillFillEl = countInPillFillRef.current;

      const cursor = frame.cursor;
      const countIn = frame.countIn;

      if (!cursorEl || !measureEl) {
        return;
      }

      if (!cursor) {
        cursorEl.style.opacity = '0';
        measureEl.style.opacity = '0';
        if (countInGroupEl) {
          countInGroupEl.style.opacity = '0';
        }
        didScrollForCountInRef.current = false;
        return;
      }

      cursorEl.setAttribute('x1', cursor.x.toFixed(1));
      cursorEl.setAttribute('x2', cursor.x.toFixed(1));
      cursorEl.setAttribute('y1', cursor.y.toFixed(1));
      cursorEl.setAttribute('y2', (cursor.y + cursor.height).toFixed(1));
      cursorEl.style.opacity = countIn
        ? (0.45 + 0.55 * (1 - countIn.beatProgress)).toFixed(2)
        : '1';

      const targetMeasureIdx = countIn ? countIn.targetMeasureIndex : cursor.measureIndex;
      const box = measureBoxByIndex.get(targetMeasureIdx);
      if (box) {
        measureEl.setAttribute('x', box.x.toFixed(1));
        measureEl.setAttribute('y', box.y.toFixed(1));
        measureEl.setAttribute('width', box.w.toFixed(1));
        measureEl.setAttribute('height', box.h.toFixed(1));
        measureEl.style.opacity = '1';
      } else {
        measureEl.style.opacity = '0';
      }

      if (countIn && countInGroupEl && countInTrackEl && countInFillEl && countInPillEl) {
        countInGroupEl.style.opacity = '1';

        if (box) {
          const trackY = Math.max(2, box.y - 8);
          countInTrackEl.setAttribute('x', box.x.toFixed(1));
          countInTrackEl.setAttribute('y', trackY.toFixed(1));
          countInTrackEl.setAttribute('width', box.w.toFixed(1));

          countInFillEl.setAttribute('x', box.x.toFixed(1));
          countInFillEl.setAttribute('y', trackY.toFixed(1));
          countInFillEl.setAttribute('width', Math.max(0, box.w * countIn.progress).toFixed(1));
        }

        const pillWidth = 172;
        const pillX = Math.max(4, Math.min(Math.max(4, svgWidth - pillWidth - 4), cursor.x - 14));
        const pillY = Math.max(4, cursor.y - 44);
        countInPillEl.setAttribute(
          'transform',
          `translate(${pillX.toFixed(1)}, ${pillY.toFixed(1)})`,
        );

        if (countInPillFillEl) {
          const innerBarMaxWidth = 152;
          countInPillFillEl.setAttribute(
            'width',
            Math.max(0, innerBarMaxWidth * countIn.progress).toFixed(1),
          );
        }

        if (!didScrollForCountInRef.current) {
          didScrollForCountInRef.current = true;
          cursorEl.scrollIntoView({
            behavior: 'smooth',
            block: 'nearest',
            inline: 'center',
          });
        }
      } else {
        didScrollForCountInRef.current = false;
        if (countInGroupEl) {
          countInGroupEl.style.opacity = '0';
        }
      }

      if (isPlaying) {
        const scrollKey = `${cursor.measureIndex}:${Math.round(cursor.y)}`;
        if (scrollKey !== lastScrolledKeyRef.current) {
          lastScrolledKeyRef.current = scrollKey;
          cursorEl.scrollIntoView({
            behavior: 'smooth',
            block: 'nearest',
            inline: 'center',
          });
        }
      } else {
        lastScrolledKeyRef.current = '';
      }
    });
  }, [subscribeToCursorFrame, measureBoxByIndex, isPlaying, visualLayout?.width]);

  if (!visualLayout || visualLayout.width <= 0 || visualLayout.height <= 0) {
    return null;
  }

  const beatsPerBar = countInProgress?.beatsPerBar ?? 4;
  const activeBeatInBar = countInProgress?.beatInBar ?? 1;
  const dotSpacing = Math.min(18, Math.floor(104 / Math.max(1, beatsPerBar)));

  const handleMeasureMouseMove = (
    measureIndex: number,
    event: React.MouseEvent<SVGRectElement>,
  ) => {
    const svg = svgRef.current;
    if (!svg || noteHoverIndex.size === 0) {
      return;
    }

    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }

    const svgX = ((event.clientX - rect.left) * visualLayout.width) / rect.width;
    const svgY = ((event.clientY - rect.top) * visualLayout.height) / rect.height;
    const match = findHoveredNoteAtPoint(noteHoverIndex, measureIndex, svgX, svgY);

    setHoveredNote((prev) => {
      if (prev?.noteId === match?.noteId) {
        return prev;
      }
      return match;
    });
  };

  const tooltipLeft = hoveredNote
    ? Math.max(48, Math.min(visualLayout.width - 48, hoveredNote.x + hoveredNote.w / 2))
    : 0;
  const placeTooltipBelow = hoveredNote ? hoveredNote.y < 42 : false;
  const tooltipTop = hoveredNote
    ? placeTooltipBelow
      ? hoveredNote.y + hoveredNote.h + 8
      : hoveredNote.y - 8
    : 0;

  return (
    <>
      <svg
        ref={svgRef}
        width={visualLayout.width}
        height={visualLayout.height}
        viewBox={`0 0 ${visualLayout.width} ${visualLayout.height}`}
        className="pointer-events-none absolute top-0 left-0 z-10 overflow-visible"
        aria-hidden="true"
        onMouseLeave={() => {
          setHoveredNote(null);
        }}
      >
        {visualLayout.measureBoxes.map((box) => {
          const isInLoop =
            loopRange !== null &&
            box.measureIndex >= loopRange.startMeasureIndex &&
            box.measureIndex <= loopRange.endMeasureIndex;

          return (
            <rect
              key={`measure-hit-${box.measureIndex}`}
              x={box.x}
              y={box.y}
              width={box.w}
              height={box.h}
              fill={isInLoop ? 'rgba(8, 145, 178, 0.08)' : 'transparent'}
              stroke={isInLoop ? 'rgba(14, 116, 144, 0.45)' : 'none'}
              strokeDasharray={isInLoop ? '4 3' : undefined}
              strokeWidth={isInLoop ? 1.2 : 0}
              className="pointer-events-auto cursor-pointer transition-colors hover:fill-cyan-500/5"
              onMouseMove={(event) => handleMeasureMouseMove(box.measureIndex, event)}
              onMouseLeave={() => {
                setHoveredNote((prev) => (prev?.measureIndex === box.measureIndex ? null : prev));
              }}
              onClick={(event) => {
                event.stopPropagation();
                onClickMeasure(box.measureIndex, {
                  x: box.x,
                  y: box.y,
                  w: box.w,
                  h: box.h,
                });
              }}
            >
              {hoveredNote?.measureIndex === box.measureIndex ? null : (
                <title>{`Opções do compasso ${box.measureIndex + 1}`}</title>
              )}
            </rect>
          );
        })}

        <rect
          ref={activeMeasureRectRef}
          x={0}
          y={0}
          width={0}
          height={0}
          rx={4}
          fill="rgba(8, 145, 178, 0.06)"
          stroke="rgba(8, 145, 178, 0.28)"
          strokeWidth={1}
          style={{ opacity: 0 }}
        />

        {markers.map((marker) => {
          const cx = marker.x + marker.w / 2;
          const cy = marker.y + marker.h / 2;
          const rx = Math.max(7, marker.w * 0.72);
          const ry = Math.max(7, marker.h * 0.72);

          return (
            <g key={marker.noteId}>
              <ellipse
                cx={cx}
                cy={cy}
                rx={rx}
                ry={ry}
                fill={marker.fill}
                stroke={marker.color}
                strokeWidth={1.8}
              />
              {marker.isMiss ? (
                <>
                  <line
                    x1={cx - 4}
                    y1={cy - 4}
                    x2={cx + 4}
                    y2={cy + 4}
                    stroke={marker.color}
                    strokeWidth={1.8}
                    strokeLinecap="round"
                  />
                  <line
                    x1={cx + 4}
                    y1={cy - 4}
                    x2={cx - 4}
                    y2={cy + 4}
                    stroke={marker.color}
                    strokeWidth={1.8}
                    strokeLinecap="round"
                  />
                </>
              ) : null}
              {marker.directionArrow ? (
                <text
                  x={marker.directionArrow === '<' ? cx - rx - 6 : cx + rx + 6}
                  y={cy + 3}
                  textAnchor="middle"
                  fontSize={10}
                  fontWeight="bold"
                  fill={marker.color}
                >
                  {marker.directionArrow}
                </text>
              ) : null}
            </g>
          );
        })}

        <line
          ref={cursorLineRef}
          x1={0}
          y1={0}
          x2={0}
          y2={0}
          stroke="#0891b2"
          strokeWidth={2.5}
          strokeLinecap="round"
          style={{ opacity: 0 }}
        />

        <g ref={countInGroupRef} style={{ opacity: 0 }}>
          <rect
            ref={countInMeasureTrackRef}
            x={0}
            y={0}
            width={0}
            height={5}
            rx={2.5}
            fill="rgba(8, 145, 178, 0.2)"
          />
          <rect
            ref={countInMeasureFillRef}
            x={0}
            y={0}
            width={0}
            height={5}
            rx={2.5}
            fill="#0891b2"
          />

          <g ref={countInPillGroupRef} transform="translate(0, 0)">
            <rect
              x={0}
              y={0}
              width={172}
              height={34}
              rx={10}
              fill="#171717"
              stroke="#06b6d4"
              strokeWidth={1.5}
            />
            <text
              x={14}
              y={19}
              fontSize={13}
              fontWeight="bold"
              fill="#22d3ee"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            >
              {activeBeatInBar}
            </text>
            <text x={28} y={18} fontSize={10} fill="#d4d4d4">
              {countInProgress
                ? `/${beatsPerBar} (${countInProgress.remainingSeconds.toFixed(1)}s)`
                : ''}
            </text>

            {Array.from({ length: beatsPerBar }, (_, idx) => {
              const beatNum = idx + 1;
              const isPastOrCurrent = beatNum <= activeBeatInBar;
              const isCurrent = beatNum === activeBeatInBar;
              return (
                <circle
                  key={`count-dot-${beatNum}`}
                  cx={92 + idx * dotSpacing}
                  cy={14}
                  r={isCurrent ? 4.5 : 3.5}
                  fill={isCurrent ? '#06b6d4' : isPastOrCurrent ? '#0891b2' : '#404040'}
                />
              );
            })}

            <rect x={10} y={26} width={152} height={3} rx={1.5} fill="#262626" />
            <rect
              ref={countInPillFillRef}
              x={10}
              y={26}
              width={0}
              height={3}
              rx={1.5}
              fill="#06b6d4"
            />
          </g>
        </g>

        {hoveredNote ? (
          <ellipse
            cx={hoveredNote.x + hoveredNote.w / 2}
            cy={hoveredNote.y + hoveredNote.h / 2}
            rx={Math.max(7, hoveredNote.w * 0.72)}
            ry={Math.max(7, hoveredNote.h * 0.72)}
            fill="rgba(8, 145, 178, 0.14)"
            stroke="#0891b2"
            strokeWidth={1.6}
          />
        ) : null}
      </svg>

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
    </>
  );
}
