import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Plus, Ruler } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { LineChart, type LinePoint } from '../../components/charts';
import { MEASURE_FIELDS, MEASURE_GROUP_LABELS, measureField, type MeasureGroup } from '../../data/measures';
import { useBodySettings, useMeasures } from '../../hooks/data';
import {
  PERIOD_LABELS,
  changeOf,
  estimateSeries,
  estimates,
  fmtDelta,
  fmtNum,
  inPeriod,
  periodStart,
  periodSummary,
  seriesOf,
  valuesOn,
  type EstimateKey,
  type Period,
  type Point,
} from '../../lib/body';
import { formatDate, formatShortDate, parseDateKey, todayKey } from '../../lib/dates';
import type { BodySettings, MeasureRecord } from '../../types';
import { BodyHeader } from './BodyHeader';

/** Uma opção do gráfico de evolução: um campo, o par direito/esquerdo ou uma estimativa. */
interface ChartOption {
  id: string;
  label: string;
  unit: string;
  group: string;
  digits: number;
  lines: { name: string; points: Point[] }[];
}

const ESTIMATES: { key: EstimateKey; label: string; unit: string; digits: number }[] = [
  { key: 'bodyFatPct', label: '% de gordura (estimativa)', unit: '%', digits: 1 },
  { key: 'leanMassKg', label: 'Massa magra (estimativa)', unit: 'kg', digits: 1 },
  { key: 'fatMassKg', label: 'Massa gorda (estimativa)', unit: 'kg', digits: 1 },
  { key: 'bmi', label: 'IMC', unit: '', digits: 1 },
];

function chartOptions(records: MeasureRecord[], settings: BodySettings): ChartOption[] {
  const options: ChartOption[] = [];
  const seen = new Set<string>();
  const fields = [...MEASURE_FIELDS, ...(settings.customFields ?? []).map((c) => measureField(c.id, settings)!)];
  for (const f of fields) {
    if (seen.has(f.key)) continue;
    const group = MEASURE_GROUP_LABELS[f.group as MeasureGroup];
    if (f.pair) {
      const sides = fields.filter((x) => x.pair === f.pair);
      sides.forEach((x) => seen.add(x.key));
      const lines = sides.map((x) => ({ name: x.side === 'D' ? 'Direito' : 'Esquerdo', points: seriesOf(records, x.key) }));
      if (lines.some((l) => l.points.length)) {
        options.push({ id: f.pair, label: `${f.label.replace(/ (direito|esquerdo)$/, '')} (D e E)`, unit: f.unit, group, digits: 1, lines });
      }
    } else {
      seen.add(f.key);
      const points = seriesOf(records, f.key);
      if (points.length) options.push({ id: f.key, label: f.label, unit: f.unit, group, digits: f.unit === 'mm' ? 0 : 1, lines: [{ name: f.label, points }] });
    }
  }
  const est = ESTIMATES.flatMap((e) => {
    const points = estimateSeries(records, settings, e.key);
    return points.length ? [{ id: `est:${e.key}`, label: e.label, unit: e.unit, group: 'Estimativas', digits: e.digits, lines: [{ name: e.label, points }] }] : [];
  });
  return [...options, ...est];
}

/** Dados do LineChart: uma linha do tempo com os valores de cada linha (direito e esquerdo juntos). */
function chartData(option: ChartOption, start: string | undefined): LinePoint[] {
  const byDate = new Map<string, (number | undefined)[]>();
  option.lines.forEach((line, i) => {
    for (const p of inPeriod(line.points, start)) {
      const row = byDate.get(p.date) ?? option.lines.map(() => undefined);
      row[i] = p.value;
      byDate.set(p.date, row);
    }
  });
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, values]) => ({ x: parseDateKey(date).getTime(), values }));
}

const unitText = (unit: string) => (unit ? (unit === '%' ? '%' : ` ${unit}`) : '');

function EstimatesCard({ records, settings, today }: { records: MeasureRecord[]; settings: BodySettings; today: string }) {
  const e = estimates(valuesOn(records, today), settings);
  const stat = (label: string, value: string | undefined, sub?: string) => (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value ?? '—'}</span>
      {sub && <span className="stat-sub">{sub}</span>}
    </div>
  );
  const ratio = (r: number | undefined) => (r != null ? fmtNum(r, 2) : undefined);
  return (
    <section className="card">
      <div className="card-header">
        <h2>Agora</h2>
        <span className="badge info">Estimativas</span>
      </div>
      <div className="stats-grid">
        {stat('Peso', e.weight != null ? `${fmtNum(e.weight)} kg` : undefined)}
        {stat('% de gordura', e.bodyFatPct != null ? `${fmtNum(e.bodyFatPct)}%` : undefined, 'estimativa')}
        {stat('Massa magra', e.leanMassKg != null ? `${fmtNum(e.leanMassKg)} kg` : undefined, 'estimativa')}
        {stat('Massa gorda', e.fatMassKg != null ? `${fmtNum(e.fatMassKg)} kg` : undefined, 'estimativa')}
        {stat('IMC', e.bmi != null ? fmtNum(e.bmi) : undefined, 'estimativa')}
        {stat('Cintura ÷ altura', ratio(e.waistToHeight))}
        {stat('Cintura ÷ quadril', ratio(e.waistToHip))}
      </div>
      {e.missing.length > 0 && (
        <p className="muted small">
          Para estimar a % de gordura, falta: {e.missing.join(', ')}.{' '}
          {e.missing.some((m) => m.includes('Ajustes')) && <Link to="/ajustes">Abrir Ajustes</Link>}
        </p>
      )}
      <p className="muted small">
        % de gordura pelo método da Marinha dos EUA (altura, pescoço, cintura e, para mulheres, quadril), usando a medida mais
        recente de cada campo dos últimos 90 dias. São estimativas para acompanhar a tendência, não um exame.
      </p>
    </section>
  );
}

function EvolutionCard({ options, today }: { options: ChartOption[]; today: string }) {
  const [selected, setSelected] = useState(options.find((o) => o.id === 'peso')?.id ?? options[0]?.id);
  const [period, setPeriod] = useState<Period>('90d');
  const option = options.find((o) => o.id === selected) ?? options[0];
  if (!option) return null;
  const start = periodStart(period, today);
  const data = chartData(option, start);
  const groups = [...new Set(options.map((o) => o.group))];
  return (
    <section className="card">
      <div className="card-header">
        <h2>Evolução</h2>
        <select className="input compact" aria-label="Medida" value={option.id} onChange={(e) => setSelected(e.target.value)}>
          {groups.map((g) => (
            <optgroup key={g} label={g}>
              {options
                .filter((o) => o.group === g)
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </div>
      <div className="chips" role="group" aria-label="Período">
        {(Object.keys(PERIOD_LABELS) as Period[]).map((p) => (
          <button key={p} type="button" className="chip" aria-pressed={period === p} onClick={() => setPeriod(p)}>
            {PERIOD_LABELS[p]}
          </button>
        ))}
      </div>
      {data.length >= 2 ? (
        <LineChart
          data={data}
          series={option.lines.map((l, i) => ({ name: l.name, color: `var(--series-${i + 1})` }))}
          formatY={(v) => `${fmtNum(v, option.digits)}${unitText(option.unit)}`}
          formatX={(x) => formatShortDate(new Date(x))}
          ariaLabel={`Evolução: ${option.label}`}
        />
      ) : (
        <p className="muted small">Com duas medições neste período, aparece o gráfico.</p>
      )}
      <ul className="list">
        {option.lines.map((line) => {
          const change = changeOf(line.points);
          if (!change) return null;
          const inP = inPeriod(line.points, start);
          const sinceStart = inP.length > 1 ? change.current.value - inP[0].value : undefined;
          return (
            <li key={line.name} className="list-item static">
              <span className="main">
                <span className="title">
                  {option.lines.length > 1 ? `${line.name}: ` : 'Atual: '}
                  {fmtNum(change.current.value, option.digits)}
                  {unitText(option.unit)}
                </span>
                <span className="meta">
                  em {formatDate(change.current.date)}
                  {change.sincePrevious != null && ` · desde a anterior: ${fmtDelta(change.sincePrevious, option.digits)}${unitText(option.unit)}`}
                  {sinceStart != null && ` · desde a primeira do período: ${fmtDelta(sinceStart, option.digits)}${unitText(option.unit)}`}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      <SummaryTable period={period} start={start} />
    </section>
  );
}

/** Variação de todas as medidas no período escolhido. */
function SummaryTable({ period, start }: { period: Period; start: string | undefined }) {
  const records = useMeasures();
  const settings = useBodySettings();
  if (!records || !settings) return null;
  const keys = [...MEASURE_FIELDS.map((f) => f.key), ...(settings.customFields ?? []).map((c) => c.id)];
  const rows = periodSummary(records, keys, start);
  if (!rows.length) return null;
  return (
    <details className="summary">
      <summary>Resumo do período ({PERIOD_LABELS[period].toLowerCase()})</summary>
      <div className="table-wrap">
        <table className="summary-table">
          <thead>
            <tr>
              <th scope="col">Medida</th>
              <th scope="col">Primeira</th>
              <th scope="col">Última</th>
              <th scope="col">Variação</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const f = measureField(r.key, settings);
              const digits = f?.unit === 'mm' ? 0 : 1;
              return (
                <tr key={r.key}>
                  <th scope="row">{f?.label ?? r.key}</th>
                  <td>
                    {fmtNum(r.first.value, digits)}
                    <small>{formatShortDate(r.first.date)}</small>
                  </td>
                  <td>
                    {fmtNum(r.last.value, digits)}
                    <small>{formatShortDate(r.last.date)}</small>
                  </td>
                  <td>
                    {r.first.date === r.last.date ? '—' : fmtDelta(r.delta, digits)}
                    <small>{f?.unit}</small>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function HistoryCard({ records }: { records: MeasureRecord[] }) {
  const newestFirst = [...records].reverse();
  return (
    <section className="card">
      <h2>Medições</h2>
      <ul className="list">
        {newestFirst.map((r) => {
          const count = Object.keys(r.values).length;
          const weight = r.values.peso;
          return (
            <li key={r.id}>
              <Link to={`/corpo/medidas/${r.id}`} className="list-item">
                <span className="main">
                  <span className="title">{formatDate(r.date)}</span>
                  <span className="meta">
                    {weight != null ? `Peso ${fmtNum(weight)} kg · ` : ''}
                    {count} {count === 1 ? 'medida' : 'medidas'}
                    {r.notes ? ` · ${r.notes}` : ''}
                  </span>
                </span>
                <ChevronRight size={18} className="muted" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function MeasuresPage() {
  const records = useMeasures();
  const settings = useBodySettings();
  const today = todayKey();
  const options = useMemo(() => (records && settings ? chartOptions(records, settings) : []), [records, settings]);
  if (!records || !settings) return <BodyHeader />;

  return (
    <>
      <BodyHeader />
      <Link to="/corpo/medidas/nova" className="btn block">
        <Plus size={18} aria-hidden /> Nova medição
      </Link>
      {!records.length ? (
        <EmptyState icon={Ruler}>
          <p>Nenhuma medição ainda. Registre o peso e as medidas que quiser: todos os campos são opcionais.</p>
          <p className="muted small">
            Para as estimativas (% de gordura, IMC), informe sua altura e seu sexo em <Link to="/ajustes">Ajustes</Link>.
          </p>
        </EmptyState>
      ) : (
        <>
          <EstimatesCard records={records} settings={settings} today={today} />
          <EvolutionCard options={options} today={today} />
          <HistoryCard records={records} />
        </>
      )}
    </>
  );
}
