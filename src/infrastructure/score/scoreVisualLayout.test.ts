import { describe, expect, it } from 'vitest';
import {
  buildScoreVisualLayout,
  computeCursorGeometry,
  findMeasureBoxAtPoint,
  normalizeLoopMeasureRange,
  type BoundsLookupLike,
} from './scoreVisualLayout.ts';

function createMockBoundsLookup(): BoundsLookupLike {
  return {
    staffSystems: [
      {
        visualBounds: { x: 0, y: 0, w: 600, h: 120 },
        realBounds: { x: 0, y: 0, w: 620, h: 140 },
        bars: [
          {
            index: 0,
            visualBounds: { x: 20, y: 20, w: 280, h: 80 },
            bars: [
              {
                visualBounds: { x: 20, y: 20, w: 280, h: 80 },
                beats: [
                  {
                    onNotesX: 60,
                    beat: { absolutePlaybackStart: 0, playbackDuration: 960 },
                    notes: [
                      {
                        note: { id: 101 },
                        noteHeadBounds: { x: 56, y: 40, w: 10, h: 8 },
                      },
                    ],
                  },
                  {
                    onNotesX: 160,
                    beat: { absolutePlaybackStart: 960, playbackDuration: 960 },
                    notes: null,
                  },
                ],
              },
            ],
          },
          {
            index: 1,
            visualBounds: { x: 300, y: 20, w: 280, h: 80 },
            bars: [
              {
                visualBounds: { x: 300, y: 20, w: 280, h: 80 },
                beats: [
                  {
                    onNotesX: 330,
                    beat: { absolutePlaybackStart: 1920, playbackDuration: 960 },
                    notes: [],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
}

describe('scoreVisualLayout', () => {
  it('retorna null quando BoundsLookup está vazio ou nulo', () => {
    expect(buildScoreVisualLayout(null)).toBeNull();
    expect(buildScoreVisualLayout({ staffSystems: [] })).toBeNull();
  });

  it('indexa notas, compassos e interpola o cursor entre tempos no mesmo compasso', () => {
    const layout = buildScoreVisualLayout(createMockBoundsLookup());
    expect(layout).not.toBeNull();
    expect(layout?.width).toBe(620);
    expect(layout?.height).toBe(140);
    expect(layout?.noteBoundsBySourceId.get(101)).toEqual({ x: 56, y: 40, w: 10, h: 8 });
    expect(layout?.measureBoxes).toHaveLength(2);

    const startCursor = computeCursorGeometry(layout, 0);
    expect(startCursor).toEqual({ x: 60, y: 20, height: 80, measureIndex: 0 });

    const midCursor = computeCursorGeometry(layout, 480);
    expect(midCursor).toEqual({ x: 110, y: 20, height: 80, measureIndex: 0 });

    // No último tempo do compasso 0 (tick 960..1920), interpola até o fim visual da barra (x=300)
    const endOfBar0Cursor = computeCursorGeometry(layout, 1440);
    expect(endOfBar0Cursor).toEqual({ x: 230, y: 20, height: 80, measureIndex: 0 });

    const bar1Cursor = computeCursorGeometry(layout, 1920);
    expect(bar1Cursor).toEqual({ x: 330, y: 20, height: 80, measureIndex: 1 });
  });

  it('localiza compasso por coordenada e resolve busca binária em múltiplos anchors', () => {
    const anchorsCount = 12;
    const mockLookup: BoundsLookupLike = {
      staffSystems: [
        {
          visualBounds: { x: 0, y: 0, w: 1300, h: 120 },
          realBounds: { x: 0, y: 0, w: 1300, h: 120 },
          bars: [
            {
              index: 0,
              visualBounds: { x: 10, y: 10, w: 600, h: 80 },
              bars: [
                {
                  visualBounds: { x: 10, y: 10, w: 600, h: 80 },
                  beats: Array.from({ length: anchorsCount / 2 }, (_, idx) => ({
                    onNotesX: 20 + idx * 90,
                    beat: { absolutePlaybackStart: idx * 480, playbackDuration: 480 },
                    notes: null,
                  })),
                },
              ],
            },
            {
              index: 1,
              visualBounds: { x: 610, y: 10, w: 600, h: 80 },
              bars: [
                {
                  visualBounds: { x: 610, y: 10, w: 600, h: 80 },
                  beats: Array.from({ length: anchorsCount / 2 }, (_, idx) => ({
                    onNotesX: 620 + idx * 90,
                    beat: {
                      absolutePlaybackStart: (anchorsCount / 2 + idx) * 480,
                      playbackDuration: 480,
                    },
                    notes: null,
                  })),
                },
              ],
            },
          ],
        },
      ],
    };

    const layout = buildScoreVisualLayout(mockLookup);
    expect(layout).not.toBeNull();
    if (!layout) {
      return;
    }

    expect(findMeasureBoxAtPoint(layout.measureBoxes, 150, 50)?.measureIndex).toBe(0);
    expect(findMeasureBoxAtPoint(layout.measureBoxes, 700, 50)?.measureIndex).toBe(1);
    expect(findMeasureBoxAtPoint(layout.measureBoxes, 5, 50)).toBeNull();
    expect(findMeasureBoxAtPoint(layout.measureBoxes, 150, 200)).toBeNull();

    // Antes do primeiro anchor
    expect(computeCursorGeometry(layout, -10)?.x).toBe(20);
    // Exatamente em anchor intermediário (idx=5 -> tick 2400 -> x=470)
    expect(computeCursorGeometry(layout, 2400)?.x).toBe(470);
    // No meio entre idx=6 (tick 2880, x=620) e idx=7 (tick 3360, x=710)
    expect(computeCursorGeometry(layout, 3120)?.x).toBe(665);
    // No último anchor e além do fim da barra
    expect(computeCursorGeometry(layout, 5280)?.x).toBe(1070);
    expect(computeCursorGeometry(layout, 9999)?.x).toBe(1210);
  });

  it('normaliza intervalos de loop com inversão, limites e partitura vazia', () => {
    expect(normalizeLoopMeasureRange(0, 3, 0)).toBeNull();
    expect(normalizeLoopMeasureRange(5, 2, 10)).toEqual({
      startMeasureIndex: 2,
      endMeasureIndex: 5,
    });
    expect(normalizeLoopMeasureRange(-4, 99, 8)).toEqual({
      startMeasureIndex: 0,
      endMeasureIndex: 7,
    });
    expect(normalizeLoopMeasureRange(3, 3, 8)).toEqual({
      startMeasureIndex: 3,
      endMeasureIndex: 3,
    });
  });
});
