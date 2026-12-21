import { describe, expect, it } from 'vitest';
import { MEASURE_FIELDS, measureField, outOfRange, visibleFields } from '../data/measures';
import type { MeasureRecord } from '../types';
import { isDateKey, toDateKey } from './dates';
import {
  bmi,
  changeOf,
  estimateSeries,
  estimates,
  fmtDelta,
  fmtInput,
  inPeriod,
  navyBodyFat,
  parseDecimal,
  periodStart,
  periodSummary,
  seriesOf,
  valuesOn,
} from './body';

const m = (id: string, date: string, values: Record<string, number>, extra: Partial<MeasureRecord> = {}): MeasureRecord => ({
  id,
  profileId: 'p1',
  date,
  values,
  updatedAt: 1,
  ...extra,
});

describe('números digitados', () => {
  it('aceita vírgula ou ponto e recusa texto', () => {
    expect(parseDecimal('82,4')).toBe(82.4);
    expect(parseDecimal(' 38.5 ')).toBe(38.5);
    expect(parseDecimal('')).toBeUndefined();
    expect(parseDecimal('abc')).toBeUndefined();
  });

  it('entende o ponto de milhar e devolve aos campos sem ele (sem corromper 1.000 ou mais)', () => {
    expect(parseDecimal('1.200')).toBe(1200);
    expect(parseDecimal('12.500')).toBe(12500);
    expect(parseDecimal('1.234,5')).toBe(1234.5);
    expect(parseDecimal('82.4')).toBe(82.4);
    expect(parseDecimal('0.125')).toBe(0.125);
    expect(fmtInput(1170)).toBe('1170');
    expect(fmtInput(0.25)).toBe('0,25');
    for (const n of [1170, 2000, 2759, 0.25, 82.4, 1000, 38.55]) expect(parseDecimal(fmtInput(n))).toBe(n);
  });

  it('datas sempre no formato AAAA-MM-DD', () => {
    expect(toDateKey(new Date(202, 3, 30))).toBe('0202-04-30');
    expect(isDateKey('2026-12-21')).toBe(true);
    expect(isDateKey('0202-04-30')).toBe(false);
    expect(isDateKey('202-04-30')).toBe(false);
    expect(isDateKey('2026-02-30')).toBe(false);
  });

  it('mostra a variação com sinal', () => {
    expect(fmtDelta(1.25)).toBe('+1,3');
    expect(fmtDelta(-0.5)).toBe('−0,5');
    expect(fmtDelta(0.01)).toBe('0');
  });
});

describe('variação de uma medida', () => {
  const records = [
    m('a', '2026-09-01', { peso: 85, bracoContraidoD: 38 }),
    m('b', '2026-10-01', { peso: 83.5 }),
    m('c', '2026-11-01', { peso: 82, bracoContraidoD: 39.5 }),
    m('x', '2026-11-15', { peso: 50 }, { deleted: true }),
  ];

  it('atual, desde a anterior e desde a primeira (sem as excluídas)', () => {
    const change = changeOf(seriesOf(records, 'peso'))!;
    expect(change.current).toEqual({ date: '2026-11-01', value: 82 });
    expect(change.sincePrevious).toBeCloseTo(-1.5);
    expect(change.sinceFirst).toBeCloseTo(-3);
    // O braço só foi medido em duas datas: a anterior é a de setembro.
    expect(changeOf(seriesOf(records, 'bracoContraidoD'))!.sincePrevious).toBeCloseTo(1.5);
    expect(changeOf([])).toBeUndefined();
    expect(changeOf(seriesOf(records, 'pescoco'))).toBeUndefined();
  });

  it('filtra pelo período e resume a variação de cada medida', () => {
    expect(periodStart('30d', '2026-11-20')).toBe('2026-10-21');
    expect(periodStart('tudo', '2026-11-20')).toBeUndefined();
    expect(inPeriod(seriesOf(records, 'peso'), '2026-09-15').map((p) => p.value)).toEqual([83.5, 82]);
    const rows = periodSummary(records, ['peso', 'bracoContraidoD', 'pescoco'], '2026-09-15');
    expect(rows.map((r) => [r.key, r.first.value, r.last.value])).toEqual([
      ['peso', 83.5, 82],
      ['bracoContraidoD', 39.5, 39.5],
    ]);
    expect(rows[0].delta).toBeCloseTo(-1.5);
  });
});

describe('estimativas', () => {
  it('% de gordura pela Marinha dos EUA (homem e mulher)', () => {
    // Homem: 180 cm, pescoço 40, cintura (umbigo) 90 → ~18,4%.
    expect(navyBodyFat('masculino', 180, 40, 90)).toBeCloseTo(18.4, 1);
    // Mulher: 165 cm, pescoço 33, cintura 70, quadril 95 → ~24,3%.
    expect(navyBodyFat('feminino', 165, 33, 70, 95)).toBeCloseTo(24.3, 1);
    // Sem quadril (mulher) ou com medidas impossíveis, não estima.
    expect(navyBodyFat('feminino', 165, 33, 70)).toBeUndefined();
    expect(navyBodyFat('masculino', 180, 45, 40)).toBeUndefined();
  });

  it('IMC, massa gorda e magra, cintura/altura e cintura/quadril', () => {
    expect(bmi(80, 180)).toBeCloseTo(24.69, 2);
    const e = estimates({ peso: 80, pescoco: 40, abdomen: 90, cintura: 85, quadril: 100 }, { heightCm: 180, sex: 'masculino' });
    expect(e.bodyFatPct).toBeCloseTo(18.4, 1);
    expect(e.fatMassKg! + e.leanMassKg!).toBeCloseTo(80);
    expect(e.fatMassKg).toBeCloseTo(80 * 0.184, 0);
    // Homens: a Marinha usa o abdômen (umbigo); a relação cintura/altura também.
    expect(e.waistToHeight).toBeCloseTo(0.5);
    expect(e.waistToHip).toBeCloseTo(0.9);
    expect(e.missing).toEqual([]);
  });

  it('diz o que falta para estimar', () => {
    expect(estimates({ peso: 80 }, {}).missing).toEqual(['altura (em Ajustes)', 'sexo (em Ajustes)']);
    expect(estimates({ peso: 60, cintura: 70 }, { heightCm: 165, sex: 'feminino' }).missing).toEqual(['pescoço', 'quadril']);
  });

  it('usa a medida mais recente de cada campo dos últimos 90 dias', () => {
    const records = [m('a', '2026-06-01', { pescoco: 39 }), m('b', '2026-09-01', { pescoco: 40, abdomen: 92 }), m('c', '2026-11-01', { peso: 80, abdomen: 90 })];
    expect(valuesOn(records, '2026-11-01')).toEqual({ pescoco: 40, abdomen: 90, peso: 80 });
    // O pescoço de junho já passou de 90 dias em novembro.
    expect(valuesOn([records[0], records[2]], '2026-11-01').pescoco).toBeUndefined();
    const fat = estimateSeries(records, { heightCm: 180, sex: 'masculino' }, 'bodyFatPct');
    expect(fat.map((p) => p.date)).toEqual(['2026-09-01', '2026-11-01']);
  });
});

describe('campos de medida', () => {
  it('todos os campos têm faixa plausível e "como medir"', () => {
    for (const f of MEASURE_FIELDS) {
      expect(f.range, f.key).toBeDefined();
      expect(f.howTo.length, f.key).toBeGreaterThan(10);
    }
    const keys = MEASURE_FIELDS.map((f) => f.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual(expect.arrayContaining(['peso', 'bracoRelaxadoD', 'bracoRelaxadoE', 'bracoContraidoD', 'bracoContraidoE', 'dobraTriceps']));
  });

  it('avisa valores fora da faixa (provável erro de digitação)', () => {
    const neck = measureField('pescoco')!;
    expect(outOfRange(neck, 38)).toBe(false);
    expect(outOfRange(neck, 380)).toBe(true);
    expect(outOfRange(measureField('peso')!, 8.2)).toBe(true);
  });

  it('escolhe os campos visíveis: dobras desligadas por padrão, escondidos e personalizados', () => {
    const base = { id: 'p1', updatedAt: 0 };
    expect(visibleFields(base).some((f) => f.skinfold)).toBe(false);
    expect(visibleFields({ ...base, skinfolds: true }).some((f) => f.key === 'dobraTriceps')).toBe(true);
    const custom = { ...base, hiddenFields: ['ombros'], customFields: [{ id: 'custom:1', name: 'Cintura alta', unit: 'cm' }] };
    const keys = visibleFields(custom).map((f) => f.key);
    expect(keys).not.toContain('ombros');
    expect(keys).toContain('custom:1');
    expect(measureField('custom:1', custom)?.label).toBe('Cintura alta');
  });
});
