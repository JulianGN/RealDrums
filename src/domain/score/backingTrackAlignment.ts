export interface BackingTrackBarMapping {
  readonly measureIndex: number;
  readonly linearStartTick: number;
  readonly linearEndTick: number;
  readonly synthStartTick: number;
  readonly synthEndTick: number;
}

/**
 * Converte um tick linear da ScoreTimeline para o tick MIDI correspondente no alphaSynth.
 * Quando nao ha mapeamento explicito, preserva o proprio tick.
 */
export function linearTickToSynthTick(
  linearTick: number,
  mappings: readonly BackingTrackBarMapping[],
): number {
  const safeTick = Math.max(0, linearTick);
  if (mappings.length === 0) {
    return Math.round(safeTick);
  }

  const first = mappings[0];
  const last = mappings[mappings.length - 1];
  if (!first || !last) {
    return Math.round(safeTick);
  }

  if (safeTick <= first.linearStartTick) {
    return Math.round(first.synthStartTick);
  }

  if (safeTick >= last.linearEndTick) {
    return Math.round(last.synthEndTick);
  }

  for (const bar of mappings) {
    if (safeTick >= bar.linearStartTick && safeTick <= bar.linearEndTick) {
      const linearSpan = Math.max(1, bar.linearEndTick - bar.linearStartTick);
      const ratio = Math.min(1, Math.max(0, (safeTick - bar.linearStartTick) / linearSpan));
      const synthSpan = bar.synthEndTick - bar.synthStartTick;
      return Math.round(bar.synthStartTick + ratio * synthSpan);
    }
  }

  return Math.round(safeTick);
}

/**
 * Converte o tick reportado pelo alphaSynth para o tick linear da ScoreTimeline.
 */
export function synthTickToLinearTick(
  synthTick: number,
  mappings: readonly BackingTrackBarMapping[],
): number {
  const safeTick = Math.max(0, synthTick);
  if (mappings.length === 0) {
    return Math.round(safeTick);
  }

  const first = mappings[0];
  const last = mappings[mappings.length - 1];
  if (!first || !last) {
    return Math.round(safeTick);
  }

  if (safeTick <= first.synthStartTick) {
    return Math.round(first.linearStartTick);
  }

  for (const bar of mappings) {
    if (safeTick >= bar.synthStartTick && safeTick <= bar.synthEndTick) {
      const synthSpan = Math.max(1, bar.synthEndTick - bar.synthStartTick);
      const ratio = Math.min(1, Math.max(0, (safeTick - bar.synthStartTick) / synthSpan));
      const linearSpan = bar.linearEndTick - bar.linearStartTick;
      return Math.round(bar.linearStartTick + ratio * linearSpan);
    }
  }

  if (safeTick >= last.synthEndTick) {
    return Math.round(last.linearEndTick);
  }

  return Math.round(safeTick);
}
