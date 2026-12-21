import type { BodySettings, MeasureRecord, Sex } from '../types';
import { addDaysKey } from './dates';

/**
 * Lê um número digitado em pt-BR: "82,4", "82.4", "1.200" (mil e duzentos) ou
 * "1.234,5". Vazio ou inválido = undefined.
 */
export function parseDecimal(text: string): number | undefined {
  let t = text.trim().replace(/\s/g, '');
  if (!t) return undefined;
  if (t.includes(',')) {
    // Com vírgula, os pontos são separadores de milhar.
    t = t.replace(/\./g, '').replace(',', '.');
  } else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(t)) {
    // "1.200", "12.500": ponto de milhar (um decimal com 3 casas e sem zero à esquerda é raro aqui).
    t = t.replace(/\./g, '');
  }
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

/** "82,4" (no máximo `digits` casas decimais). */
export function fmtNum(n: number, digits = 1): string {
  return n.toLocaleString('pt-BR', { maximumFractionDigits: digits });
}

/** Número para pôr num campo de texto: sem ponto de milhar ("1170", "0,25"), para ser lido de volta igual. */
export function fmtInput(n: number, digits = 3): string {
  return n.toLocaleString('pt-BR', { maximumFractionDigits: digits, useGrouping: false });
}

/** "+1,2" / "−0,5" / "0". */
export function fmtDelta(n: number, digits = 1): string {
  const rounded = Math.round(n * 10 ** digits) / 10 ** digits;
  if (rounded === 0) return '0';
  return `${rounded > 0 ? '+' : '−'}${fmtNum(Math.abs(rounded), digits)}`;
}

/** Medições válidas, da mais antiga para a mais nova. */
export function liveMeasures(records: MeasureRecord[]): MeasureRecord[] {
  return records.filter((r) => !r.deleted).sort((a, b) => a.date.localeCompare(b.date) || a.updatedAt - b.updatedAt);
}

/* ——— Variação de uma medida ——— */

export interface Point {
  date: string;
  value: number;
}

/** Valores de um campo ao longo do tempo (só as medições que têm o campo). */
export function seriesOf(records: MeasureRecord[], key: string): Point[] {
  return liveMeasures(records).flatMap((r) => (r.values[key] != null ? [{ date: r.date, value: r.values[key] }] : []));
}

export interface Change {
  current: Point;
  /** Diferença desde a medição anterior (undefined se só há uma). */
  sincePrevious?: number;
  /** Diferença desde a primeira medição da lista. */
  sinceFirst?: number;
  first: Point;
}

export function changeOf(points: Point[]): Change | undefined {
  if (!points.length) return undefined;
  const current = points[points.length - 1];
  const previous = points[points.length - 2];
  const first = points[0];
  return {
    current,
    first,
    sincePrevious: previous ? current.value - previous.value : undefined,
    sinceFirst: points.length > 1 ? current.value - first.value : undefined,
  };
}

export type Period = '30d' | '90d' | '1a' | 'tudo';

export const PERIOD_LABELS: Record<Period, string> = { '30d': '30 dias', '90d': '90 dias', '1a': '1 ano', tudo: 'Tudo' };

/** Primeiro dia do período (inclusive), ou undefined para "tudo". */
export function periodStart(period: Period, today: string): string | undefined {
  if (period === 'tudo') return undefined;
  return addDaysKey(today, period === '30d' ? -30 : period === '90d' ? -90 : -365);
}

export function inPeriod<T extends { date: string }>(items: T[], start: string | undefined): T[] {
  return start ? items.filter((i) => i.date >= start) : items;
}

export interface SummaryRow {
  key: string;
  first: Point;
  last: Point;
  delta: number;
}

/** Variação de cada campo no período: primeiro e último valor medidos nele. */
export function periodSummary(records: MeasureRecord[], keys: string[], start: string | undefined): SummaryRow[] {
  return keys.flatMap((key) => {
    const points = inPeriod(seriesOf(records, key), start);
    if (!points.length) return [];
    const first = points[0];
    const last = points[points.length - 1];
    return [{ key, first, last, delta: last.value - first.value }];
  });
}

/* ——— Estimativas ——— */

/**
 * % de gordura pelo método da Marinha dos EUA (medidas em cm). Homens: altura,
 * pescoço e cintura (na linha do umbigo); mulheres: altura, pescoço, cintura
 * (na parte mais fina) e quadril. É uma estimativa.
 */
export function navyBodyFat(sex: Sex, heightCm: number, neck: number, waist: number, hip?: number): number | undefined {
  let pct: number;
  if (sex === 'masculino') {
    if (waist - neck <= 0) return undefined;
    pct = 495 / (1.0324 - 0.19077 * Math.log10(waist - neck) + 0.15456 * Math.log10(heightCm)) - 450;
  } else {
    if (hip == null || waist + hip - neck <= 0) return undefined;
    pct = 495 / (1.29579 - 0.35004 * Math.log10(waist + hip - neck) + 0.221 * Math.log10(heightCm)) - 450;
  }
  // Fora disso, quase certamente há uma medida errada.
  return pct >= 2 && pct <= 70 ? pct : undefined;
}

export function bmi(weightKg: number, heightCm: number): number {
  const m = heightCm / 100;
  return weightKg / (m * m);
}

/** Por quanto tempo uma medida antiga ainda vale para as estimativas (ex.: o pescoço medido no mês passado). */
export const CARRY_DAYS = 90;

/** Valor mais recente de cada campo até a data (no máximo CARRY_DAYS antes). */
export function valuesOn(records: MeasureRecord[], date: string): Record<string, number> {
  const oldest = addDaysKey(date, -CARRY_DAYS);
  const out: Record<string, number> = {};
  for (const r of liveMeasures(records)) {
    if (r.date > date || r.date < oldest) continue;
    Object.assign(out, r.values);
  }
  return out;
}

export interface Estimates {
  weight?: number;
  bodyFatPct?: number;
  fatMassKg?: number;
  leanMassKg?: number;
  bmi?: number;
  waistToHeight?: number;
  waistToHip?: number;
  /** O que falta para as estimativas que não deu para calcular. */
  missing: string[];
}

export function estimates(values: Record<string, number>, settings: Pick<BodySettings, 'heightCm' | 'sex'>): Estimates {
  const { heightCm, sex } = settings;
  const weight = values.peso;
  const neck = values.pescoco;
  // Para os homens, a Marinha mede a cintura na linha do umbigo; para as mulheres, na parte mais fina.
  const waist = sex === 'masculino' ? (values.abdomen ?? values.cintura) : (values.cintura ?? values.abdomen);
  const hip = values.quadril;
  const missing: string[] = [];
  if (!heightCm) missing.push('altura (em Ajustes)');
  if (!sex) missing.push('sexo (em Ajustes)');
  const out: Estimates = { weight, missing };
  if (heightCm && weight) out.bmi = bmi(weight, heightCm);
  if (heightCm && waist) out.waistToHeight = waist / heightCm;
  if (waist && hip) out.waistToHip = waist / hip;
  if (heightCm && sex) {
    if (!neck) missing.push('pescoço');
    if (!waist) missing.push(sex === 'masculino' ? 'abdômen (umbigo) ou cintura' : 'cintura');
    if (sex === 'feminino' && !hip) missing.push('quadril');
    if (neck && waist) out.bodyFatPct = navyBodyFat(sex, heightCm, neck, waist, hip);
  }
  if (out.bodyFatPct != null && weight) {
    out.fatMassKg = (weight * out.bodyFatPct) / 100;
    out.leanMassKg = weight - out.fatMassKg;
  }
  return out;
}

/** Estimativas ao longo do tempo (uma por medição), para os gráficos. */
export type EstimateKey = 'bodyFatPct' | 'fatMassKg' | 'leanMassKg' | 'bmi';

export function estimateSeries(records: MeasureRecord[], settings: Pick<BodySettings, 'heightCm' | 'sex'>, key: EstimateKey): Point[] {
  return liveMeasures(records).flatMap((r) => {
    const value = estimates(valuesOn(records, r.date), settings)[key];
    return value != null ? [{ date: r.date, value }] : [];
  });
}
