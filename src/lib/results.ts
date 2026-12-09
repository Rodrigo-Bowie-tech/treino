import { findExercise } from '../data/exercises';
import type { SessionEntry } from '../types';
import { fmtKg, fmtMeters } from './progress';

/** Melhor resultado de um exercício num treino, para o histórico e o resumo do fim do treino. */
export interface Best {
  value: number;
  unit: 'kg' | 'rep' | 'm' | 's';
  /** Maior é melhor (carga, repetições, distância, suspensão) ou menor (tempo de um tiro). */
  better: 'max' | 'min';
  text: string;
}

export function formatBest(value: number, unit: Best['unit']): string {
  switch (unit) {
    case 'kg':
      return fmtKg(value);
    case 'm':
      return fmtMeters(value);
    case 's':
      return `${value.toLocaleString('pt-BR')} s`;
    case 'rep':
      return `${value} rep.`;
  }
}

export function bestOf(entry: SessionEntry): Best | undefined {
  const ex = findExercise(entry.exerciseId);
  const pick = (values: number[], unit: Best['unit'], better: Best['better'] = 'max'): Best | undefined => {
    const valid = values.filter((v) => v > 0);
    if (!valid.length) return undefined;
    const value = better === 'max' ? Math.max(...valid) : Math.min(...valid);
    return { value, unit, better, text: formatBest(value, unit) };
  };
  const meters = pick(entry.sets.map((s) => s.meters ?? 0), 'm');
  if (meters) return meters;
  const load = pick(entry.sets.map((s) => s.load ?? 0), 'kg');
  if (load) return load;
  const reps = pick(entry.sets.map((s) => s.reps ?? 0), 'rep');
  if (reps) return reps;
  // Cronômetro: o tempo de cada tiro (menor é melhor); suspensão: os segundos (maior é melhor).
  if (ex?.kind === 'tempo' && ex.stopwatch) return pick(entry.sets.map((s) => s.seconds ?? 0), 's', ex.best ?? 'max');
  if (ex?.kind === 'reps' && ex.logSeconds) return pick(entry.sets.map((s) => s.seconds ?? 0), 's');
  return undefined;
}
