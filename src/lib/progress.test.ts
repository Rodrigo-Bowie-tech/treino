import { describe, expect, it } from 'vitest';
import { getExercise } from '../data/exercises';
import type { RepsExercise, SessionEntry } from '../types';
import { nextLoad, suggestTarget, summarizeSets } from './progress';

const curl = getExercise('bi-rosca-direta') as RepsExercise;
const dips = getExercise('tr-mergulho') as RepsExercise;
const entry = (sets: { reps: number; load?: number }[]): SessionEntry => ({ exerciseId: curl.id, phase: 'bracos', sets });

describe('progressão', () => {
  it('na primeira vez pede para escolher o peso', () => {
    const t = suggestTarget(curl, undefined);
    expect(t.reps).toBe(12);
    expect(t.load).toBeUndefined();
    expect(t.note).toContain('escolha um peso');
  });

  it('mantém o peso e pede uma repetição a mais na série mais fraca', () => {
    const t = suggestTarget(curl, entry([{ reps: 12, load: 8 }, { reps: 10, load: 8 }, { reps: 9, load: 8 }]));
    expect(t).toMatchObject({ reps: 10, load: 8 });
    expect(t.note).toContain('12, 10, 9 repetições com 8 kg');
  });

  it('aumenta o peso quando todas as séries chegam ao máximo', () => {
    const t = suggestTarget(curl, entry([{ reps: 12, load: 8 }, { reps: 12, load: 8 }, { reps: 12, load: 8 }]));
    expect(t).toMatchObject({ reps: 8, load: 9 });
    expect(nextLoad(12)).toBe(14);
  });

  it('a série extra não segura nem baixa a progressão', () => {
    const t = suggestTarget(curl, entry([{ reps: 12, load: 8 }, { reps: 12, load: 8 }, { reps: 12, load: 8 }, { reps: 9, load: 8 }]));
    expect(t.load).toBe(9);
    expect(t.reps).toBe(8);
  });

  it('não sobe o peso se faltou alguma série', () => {
    const t = suggestTarget(curl, entry([{ reps: 12, load: 8 }, { reps: 12, load: 8 }]));
    expect(t.load).toBe(8);
  });

  it('a elevação de calcanhar começa sem peso e progride para um pé só ou com peso', () => {
    const heel = getExercise('fa-elevacao') as RepsExercise;
    expect(suggestTarget(heel, undefined).note).toContain('sem peso extra');
    const done = { exerciseId: heel.id, phase: 'fascite' as const, sets: [{ reps: 12 }, { reps: 12 }, { reps: 12 }] };
    expect(suggestTarget(heel, done).note).toContain('num pé só');
  });

  it('no treino mais curto (menos séries previstas) também progride', () => {
    const heel = getExercise('fa-elevacao') as RepsExercise;
    const short = { exerciseId: heel.id, phase: 'fascite' as const, sets: [{ reps: 12 }, { reps: 12 }], planned: 2 };
    expect(suggestTarget(heel, short).note).toContain('num pé só');
    // Sem a informação de séries previstas (registros antigos), continua exigindo as do catálogo.
    expect(suggestTarget(heel, { ...short, planned: undefined }).reps).toBe(12);
    const curlShort = suggestTarget(curl, { ...entry([{ reps: 12, load: 8 }, { reps: 12, load: 8 }]), planned: 2 });
    expect(curlShort.load).toBe(9);
  });

  it('PRF: salto e corrida têm como meta passar a melhor marca; abdominal, 1 a mais em 1 min', () => {
    const jump = getExercise('prf-impulsao') as RepsExercise;
    expect(suggestTarget(jump, undefined).note).toContain('Primeira vez');
    const jumps = { exerciseId: jump.id, phase: 'prf' as const, sets: [1.8, 1.95, 1.9].map((meters) => ({ reps: 1, meters })) };
    expect(suggestTarget(jump, jumps).note).toContain('1,95 m');
    const run = getExercise('prf-corrida-12') as RepsExercise;
    expect(suggestTarget(run, { exerciseId: run.id, phase: 'prf', sets: [{ reps: 1, meters: 2250 }] }).note).toContain('2.250 m');
    const abs = getExercise('prf-abdominal') as RepsExercise;
    expect(suggestTarget(abs, undefined).note).toContain('1 min');
    const t = suggestTarget(abs, { exerciseId: abs.id, phase: 'prf', sets: [{ reps: 33 }, { reps: 30 }, { reps: 28 }] });
    expect(t.reps).toBe(34);
    expect(t.note).toContain('33');
  });

  it('PRF: barra quase até a falha, suspensão em segundos e 3 × 8 fixo não falam em faixa de repetições', () => {
    const pull = getExercise('prf-barra') as RepsExercise;
    expect(suggestTarget(pull, undefined).note).toContain('quase até a falha');
    const t = suggestTarget(pull, { exerciseId: pull.id, phase: 'prf', sets: [{ reps: 6 }, { reps: 5 }, { reps: 4 }, { reps: 4 }] });
    expect(t.reps).toBe(7);
    expect(t.note).toContain('6, 5, 4, 4');
    expect(t.note).not.toContain('Meta:');
    const hang = getExercise('prf-suspensao') as RepsExercise;
    const h = suggestTarget(hang, { exerciseId: hang.id, phase: 'prf', sets: [{ seconds: 14 }, { seconds: 11 }] });
    expect(h.seconds).toBe(14);
    expect(h.note).toContain('14 s');
    const squat = getExercise('prf-agachamento-salto') as RepsExercise;
    expect(suggestTarget(squat, undefined).note).toBe('Faça 3 × 8 com boa técnica.');
    expect(suggestTarget(squat, { exerciseId: squat.id, phase: 'prf', sets: [{ reps: 8 }, { reps: 8 }, { reps: 8 }] }).note).toBe('Faça 3 × 8 com boa técnica.');
    expect(summarizeSets([{ seconds: 14 }, { seconds: 11.5 }])).toBe('14 s, 11,5 s');
    // A distância já vem preenchida com a melhor marca.
    const jump = getExercise('prf-impulsao') as RepsExercise;
    expect(suggestTarget(jump, { exerciseId: jump.id, phase: 'prf', sets: [{ reps: 1, meters: 1.9 }, { reps: 1, meters: 2.05 }] }).meters).toBe(2.05);
  });

  it('sem carga, pede uma versão mais difícil ao chegar no máximo', () => {
    const t = suggestTarget(dips, { exerciseId: dips.id, phase: 'bracos', sets: [{ reps: 15 }, { reps: 15 }, { reps: 15 }] });
    expect(t.reps).toBe(15);
    expect(t.note).toContain('versão mais difícil');
  });
});
