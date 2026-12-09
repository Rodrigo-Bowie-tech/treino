import type { RepsExercise, SessionEntry, SessionRecord, SetLog, Target } from '../types';

export function fmtKg(kg: number): string {
  return `${kg.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} kg`;
}

/** Próximo peso: +1 kg nos pesos leves, +2 kg a partir de 10 kg. */
export function nextLoad(load: number): number {
  return load < 10 ? load + 1 : load + 2;
}

function doneSets(entry: SessionEntry | undefined): SetLog[] {
  return (entry?.sets ?? []).filter((s) => (s.reps ?? 0) > 0);
}

/** "1,95 m" (saltos) ou "2.350 m" (corrida). */
export function fmtMeters(m: number): string {
  return `${m.toLocaleString('pt-BR', { minimumFractionDigits: m < 10 ? 2 : 0, maximumFractionDigits: m < 10 ? 2 : 0 })} m`;
}

export function summarizeSets(sets: SetLog[]): string {
  if (sets.length && sets.every((s) => s.reps == null && (s.seconds ?? 0) > 0)) {
    return sets.map((s) => `${(s.seconds ?? 0).toLocaleString('pt-BR')} s`).join(', ');
  }
  const meters = sets.map((s) => s.meters ?? 0).filter((m) => m > 0);
  if (meters.length) {
    const best = fmtMeters(Math.max(...meters));
    return meters.length > 1 ? `${meters.map((m) => fmtMeters(m)).join(', ')} (melhor: ${best})` : best;
  }
  const reps = sets.map((s) => s.reps ?? 0).join(', ');
  const loads = sets.map((s) => s.load ?? 0).filter((l) => l > 0);
  const load = loads.length ? Math.max(...loads) : 0;
  return `${reps} repetições${load ? ` com ${fmtKg(load)}` : ''}`;
}

/**
 * Meta da próxima vez (progressão dupla): mantém o peso até conseguir o máximo
 * da faixa de repetições em todas as séries; aí aumenta o peso e volta ao mínimo.
 */
export function suggestTarget(ex: RepsExercise, last: SessionEntry | undefined): Target {
  const [min, max] = ex.reps;
  // Contam as séries previstas daquele dia, até as do catálogo: uma série extra (feita quando sobra
  // tempo) não segura a progressão, e um treino mais curto (menos séries) também pode fazer subir.
  const required = Math.max(1, Math.min(ex.sets, last?.planned ?? ex.sets));
  const sets = doneSets(last).slice(0, required);

  // Suspensão: a meta é segurar mais que a melhor série da última vez.
  if (ex.logSeconds) {
    const best = Math.max(0, ...(last?.sets ?? []).map((s) => s.seconds ?? 0));
    return {
      reps: 1,
      ...(best ? { seconds: best } : {}),
      note: best
        ? `Melhor série da última vez: ${best.toLocaleString('pt-BR')} s. Tente segurar mais, quase até a falha.`
        : 'Primeira vez: segure o máximo que conseguir e, já no chão, registre os segundos.',
    };
  }
  // Salto ou corrida: a meta é passar a melhor marca da última vez.
  if (ex.logDistance) {
    const best = Math.max(0, ...doneSets(last).map((s) => s.meters ?? 0));
    return {
      reps: 1,
      ...(best ? { meters: best } : {}),
      note: best
        ? `Melhor marca da última vez: ${fmtMeters(best)}. Tente passar dela.`
        : ex.timeCap
          ? 'Primeira vez: no fim do tempo, registre a distância que você fez.'
          : 'Primeira vez: meça cada tentativa e registre; vale a melhor.',
    };
  }
  // Repetições num tempo fixo (ex.: 1 min de abdominal): a meta é fazer 1 a mais que a melhor série.
  if (ex.timeCap) {
    const best = Math.max(0, ...sets.map((s) => s.reps ?? 0));
    const time = ex.timeCap % 60 === 0 ? `${ex.timeCap / 60} min` : `${ex.timeCap} s`;
    return best
      ? { reps: best + 1, note: `Melhor série da última vez: ${best} em ${time}. Meta: ${best + 1} ou mais, no ritmo da prova.` }
      : { reps: min, note: `Primeira vez: faça o máximo que conseguir em ${time}, no ritmo da prova, e registre.` };
  }

  // Quase até a falha (barra fixa): a meta é o máximo, sem faixa de repetições.
  if (ex.toFailure) {
    if (!sets.length) return { reps: min, note: 'Faça cada série quase até a falha (pare quando sobrar 1 repetição) e registre quantas saíram.' };
    const first = sets[0].reps ?? 0;
    return {
      reps: first + 1,
      note: `Última vez: ${summarizeSets(sets)}. Quase até a falha: tente 1 a mais na primeira série.`,
    };
  }
  // Número fixo de repetições, sem carga (ex.: 3 × 8 agachamentos com salto).
  if (min === max && !ex.load) return { reps: max, note: `Faça ${ex.sets} × ${max} com boa técnica.` };

  if (!sets.length) {
    if (ex.bodyweightFirst) return { reps: max, note: `Primeira vez: sem peso extra, ${max} repetições bem lentas.` };
    return ex.load
      ? {
          reps: max,
          note: `Primeira vez: escolha um peso que permita ${max} repetições com boa técnica, terminando com 1 ou 2 de sobra.`,
        }
      : { reps: min, note: `Faça de ${min} a ${max} repetições com boa técnica.` };
  }

  const loads = sets.map((s) => s.load ?? 0);
  const load = Math.max(...loads) || undefined;
  const atTop = sets.length >= required && sets.every((s) => (s.reps ?? 0) >= max);

  if (atTop && ex.load) {
    if (!load) {
      return ex.bodyweightFirst
        ? { reps: min, note: `Você fez ${max} repetições em todas as séries: se a fascite é num pé só, faça só com ele; se é nos dois, segure um halter (ou uma mochila com peso) e volte a ${min}.` }
        : { reps: min, note: `Você fez ${max} repetições em todas as séries: acrescente peso e volte a ${min}.` };
    }
    const next = nextLoad(load);
    return {
      reps: min,
      load: next,
      note: `Você fez ${sets.length} × ${max} com ${fmtKg(load)}: suba para ${fmtKg(next)} (ou o próximo peso que tiver) e volte a ${min} repetições.`,
    };
  }
  if (atTop) {
    return {
      reps: max,
      note: `Você fez ${max} repetições em todas as séries: desça mais devagar (4 s) ou passe para a versão mais difícil.`,
    };
  }

  const weakest = Math.min(...sets.map((s) => s.reps ?? 0));
  const reps = Math.min(max, Math.max(min, weakest + 1));
  return {
    reps,
    load,
    note: `Última vez: ${summarizeSets(sets)}. Meta: ${reps} repetições em todas as séries${load ? ` com ${fmtKg(load)}` : ''}.`,
  };
}

/** Sessões válidas (não excluídas), da mais recente para a mais antiga. */
export function liveSessions(sessions: SessionRecord[]): SessionRecord[] {
  return sessions.filter((s) => !s.deleted).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

/** Última vez que cada exercício foi feito (com ao menos uma série), por id. */
export function lastEntries(sessions: SessionRecord[]): Map<string, { at: string; entry: SessionEntry }> {
  const map = new Map<string, { at: string; entry: SessionEntry }>();
  for (const s of liveSessions(sessions)) {
    for (const entry of s.entries) {
      if (entry.sets.length && !map.has(entry.exerciseId)) map.set(entry.exerciseId, { at: s.startedAt, entry });
    }
  }
  return map;
}
