import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ChevronLeft, ChevronRight, Copy, Plus, Utensils } from 'lucide-react';
import { BarChart, LineChart } from '../../components/charts';
import { Meter } from '../../components/Meter';
import { useBodySettings, useEditableBodySettings, useFoodEntries, useMeasures, useProfile } from '../../hooks/data';
import { estimateSeries, fmtInput, fmtNum, inPeriod, parseDecimal, seriesOf, valuesOn } from '../../lib/body';
import { addDaysKey, ageOn, formatLongDate, formatShortDate, isDateKey, parseDateKey, todayKey } from '../../lib/dates';
import {
  MEAL_LABELS,
  MEAL_ORDER,
  bmrMifflin,
  dailyTotals,
  entriesOn,
  goalBelowBmr,
  mealForHour,
  sumNutrients,
  tdee,
  weeklyAverages,
} from '../../lib/food';
import type { BodySettings, FoodEntry, FoodGoals, MeasureRecord } from '../../types';
import { BodyHeader } from './BodyHeader';
import { AddFoodDialog, EditFoodDialog, RepeatMealDialog, quantityText } from './FoodDialogs';
import { capitalize } from '../../lib/format';

export const NUTRITION_NOTE = 'Orientações gerais. Metas personalizadas devem vir de um nutricionista.';

/* ——— Gasto estimado ——— */

interface EnergyEstimate {
  bmr?: number;
  tdee?: number;
  missing: string[];
}

function energyEstimate(settings: BodySettings, measures: MeasureRecord[], today: string): EnergyEstimate {
  const weight = valuesOn(measures, today).peso ?? seriesOf(measures, 'peso').at(-1)?.value;
  const missing: string[] = [];
  if (!settings.sex) missing.push('sexo');
  if (!settings.heightCm) missing.push('altura');
  if (!settings.birthDate) missing.push('data de nascimento');
  if (!weight) missing.push('peso (em Medidas)');
  if (missing.length) return { missing };
  const bmr = bmrMifflin(settings.sex!, weight!, settings.heightCm!, ageOn(settings.birthDate!, parseDateKey(today)));
  if (!settings.activity) return { bmr, missing: ['nível de atividade'] };
  return { bmr, tdee: tdee(bmr, settings.activity), missing };
}

/* ——— Painel do dia ——— */

function MacroRow({ label, value, goal, unit }: { label: string; value: number; goal?: number; unit: string }) {
  return (
    <div className="macro-row">
      <div className="macro-head">
        <span>{label}</span>
        <span className="muted">
          {fmtNum(value, unit === 'kcal' ? 0 : 1)}
          {goal ? ` de ${fmtNum(goal, 0)}` : ''} {unit}
        </span>
      </div>
      {goal ? <Meter value={value} max={goal} label={`${label}: ${fmtNum(value)} de ${fmtNum(goal)} ${unit}`} slim /> : null}
    </div>
  );
}

function DayCard({ items, goals }: { items: FoodEntry[]; goals: FoodGoals }) {
  const t = sumNutrients(items);
  const left = goals.kcal ? goals.kcal - t.kcal : undefined;
  return (
    <section className="card">
      <div className="kcal-head">
        <span className="kcal-value">
          {fmtNum(t.kcal, 0)} <small>kcal</small>
        </span>
        {goals.kcal ? (
          <span className="muted">
            meta {fmtNum(goals.kcal, 0)} · {left! >= 0 ? `faltam ${fmtNum(left!, 0)}` : `${fmtNum(-left!, 0)} acima`}
          </span>
        ) : (
          <span className="muted small">sem meta de kcal</span>
        )}
      </div>
      {goals.kcal ? <Meter value={t.kcal} max={goals.kcal} label="Calorias do dia em relação à meta" /> : null}
      <div className="macro-grid">
        <MacroRow label="Proteína" value={t.proteinG} goal={goals.proteinG} unit="g" />
        <MacroRow label="Carboidrato" value={t.carbsG} goal={goals.carbsG} unit="g" />
        <MacroRow label="Gordura" value={t.fatG} goal={goals.fatG} unit="g" />
        <MacroRow label="Fibra" value={t.fiberG ?? 0} goal={goals.fiberG} unit="g" />
      </div>
    </section>
  );
}

function MealsCard({ items, onEdit }: { items: FoodEntry[]; onEdit: (e: FoodEntry) => void }) {
  const meals = MEAL_ORDER.filter((m) => items.some((e) => e.meal === m));
  if (!meals.length) {
    return (
      <section className="card empty">
        <Utensils size={28} aria-hidden />
        <p>Nada registrado neste dia.</p>
      </section>
    );
  }
  return (
    <section className="card">
      {meals.map((m) => {
        const list = items.filter((e) => e.meal === m).sort((a, b) => a.updatedAt - b.updatedAt);
        const total = sumNutrients(list);
        return (
          <div key={m} className="meal">
            <div className="meal-head">
              <h3>{MEAL_LABELS[m]}</h3>
              <span className="muted small">{fmtNum(total.kcal, 0)} kcal</span>
            </div>
            <ul className="list">
              {list.map((e) => (
                <li key={e.id}>
                  <button type="button" className="list-item" onClick={() => onEdit(e)}>
                    <span className="main">
                      <span className="title">{e.name}</span>
                      <span className="meta">
                        {quantityText(e.quantity, e.unit)} · P {fmtNum(e.proteinG)} · C {fmtNum(e.carbsG)} · G {fmtNum(e.fatG)} g
                      </span>
                    </span>
                    <span className="end">{fmtNum(e.kcal, 0)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}

/* ——— Metas ——— */

function GoalsCard({ estimate }: { estimate: EnergyEstimate }) {
  const [settings, change] = useEditableBodySettings();
  const [texts, setTexts] = useState<Partial<Record<keyof FoodGoals, string>>>({});
  const [showEstimate, setShowEstimate] = useState(false);
  if (!settings) return null;
  const goals = settings.goals ?? {};
  const field = (key: keyof FoodGoals, label: string, unit: string) => (
    <label className="field">
      <span>{label}</span>
      <div className="input-suffix">
        <input
          inputMode="decimal"
          value={texts[key] ?? (goals[key] != null ? fmtInput(goals[key]!, 0) : '')}
          onChange={(e) => setTexts((t) => ({ ...t, [key]: e.target.value }))}
          onBlur={() => {
            const text = texts[key];
            if (text == null) return;
            const n = parseDecimal(text);
            change({ goals: { ...goals, [key]: n && n > 0 ? Math.round(n) : undefined } });
            setTexts((t) => ({ ...t, [key]: undefined }));
          }}
        />
        <em aria-hidden>{unit}</em>
      </div>
    </label>
  );
  const low = goalBelowBmr(goals.kcal, estimate.bmr);
  return (
    <section className="card">
      <h2>Metas do dia</h2>
      <div className="form-grid">
        {field('kcal', 'Calorias', 'kcal')}
        {field('proteinG', 'Proteína', 'g')}
        {field('carbsG', 'Carboidrato', 'g')}
        {field('fatG', 'Gordura', 'g')}
        {field('fiberG', 'Fibra', 'g')}
      </div>
      {low && (
        <div className="alert warning">
          <AlertTriangle className="alert-icon" size={18} aria-hidden />
          <div className="alert-body">
            <strong>Meta abaixo do metabolismo basal estimado</strong>
            <span>
              A meta de {fmtNum(goals.kcal!, 0)} kcal está abaixo do que o corpo gasta em repouso (cerca de {fmtNum(estimate.bmr!, 0)} kcal,
              estimativa). Metas assim devem ter o acompanhamento de um nutricionista.
            </span>
          </div>
        </div>
      )}
      <button type="button" className="btn secondary" onClick={() => setShowEstimate((s) => !s)}>
        Estimar o gasto diário
      </button>
      {showEstimate && (
        <div className="target">
          {estimate.tdee != null ? (
            <>
              <p>
                Gasto diário estimado: <strong>cerca de {fmtNum(estimate.tdee, 0)} kcal</strong> (metabolismo basal de cerca de{' '}
                {fmtNum(estimate.bmr!, 0)} kcal × atividade). É uma estimativa pela fórmula de Mifflin-St Jeor.
              </p>
              <button type="button" className="btn small" onClick={() => change({ goals: { ...goals, kcal: estimate.tdee } })}>
                Usar como meta de calorias
              </button>
            </>
          ) : (
            <p>
              Para estimar, falta: {estimate.missing.join(', ')}. <Link to="/ajustes">Abrir Ajustes</Link>
              {estimate.missing.some((m) => m.includes('Medidas')) && (
                <>
                  {' '}
                  ou <Link to="/corpo/medidas">Medidas</Link>
                </>
              )}
              .
            </p>
          )}
        </div>
      )}
      <p className="muted small">{NUTRITION_NOTE}</p>
    </section>
  );
}

/* ——— Gráficos ——— */

type FoodPeriod = 7 | 30 | 90;

function ChartsCard({ entries, goals, measures, settings, today }: { entries: FoodEntry[]; goals: FoodGoals; measures: MeasureRecord[]; settings: BodySettings; today: string }) {
  const [period, setPeriod] = useState<FoodPeriod>(7);
  const [bodyKey, setBodyKey] = useState<'peso' | 'bodyFatPct' | 'leanMassKg'>('peso');
  const start = addDaysKey(today, -(period - 1));
  const days = useMemo(() => dailyTotals(entries, start, today), [entries, start, today]);
  const logged = days.filter((d) => d.logged);
  const weeks = weeklyAverages(days);
  const x = (date: string) => parseDateKey(date).getTime();
  const bodyPoints = inPeriod(bodyKey === 'peso' ? seriesOf(measures, 'peso') : estimateSeries(measures, settings, bodyKey), start);
  const bodyUnit = bodyKey === 'bodyFatPct' ? '%' : ' kg';
  return (
    <section className="card">
      <div className="card-header">
        <h2>Gráficos</h2>
      </div>
      <div className="chips" role="group" aria-label="Período">
        {([7, 30, 90] as FoodPeriod[]).map((p) => (
          <button key={p} type="button" className="chip" aria-pressed={period === p} onClick={() => setPeriod(p)}>
            {p} dias
          </button>
        ))}
      </div>
      {!logged.length ? (
        <p className="muted small">Nada registrado neste período.</p>
      ) : (
        <>
          <h3 className="section-title">Calorias por dia</h3>
          <BarChart
            data={days.map((d) => ({
              key: d.date,
              label: formatShortDate(d.date),
              title: `${capitalize(formatLongDate(d.date))}${d.logged ? '' : ' (sem registro)'}`,
              value: d.kcal,
            }))}
            formatValue={(v) => `${fmtNum(v, 0)} kcal`}
            ariaLabel="Calorias por dia"
            goal={goals.kcal}
            goalLabel="Meta"
            seriesName="Calorias"
            labelKey={today}
          />
          {logged.length >= 2 && (
            <>
              <h3 className="section-title">Macronutrientes por dia</h3>
              <LineChart
                data={logged.map((d) => ({ x: x(d.date), values: [d.proteinG, d.carbsG, d.fatG] }))}
                series={[
                  { name: 'Proteína', color: 'var(--series-1)' },
                  { name: 'Carboidrato', color: 'var(--series-2)' },
                  { name: 'Gordura', color: 'var(--series-3)' },
                ]}
                formatY={(v) => `${fmtNum(v, 0)} g`}
                formatX={(v) => formatShortDate(new Date(v))}
                ariaLabel="Macronutrientes por dia"
              />
            </>
          )}
          <h3 className="section-title">Média por semana</h3>
          <ul className="list">
            {weeks.map((w) => (
              <li key={w.weekStart} className="list-item static">
                <span className="main">
                  <span className="title">Semana de {formatShortDate(w.weekStart)}</span>
                  <span className="meta">
                    {fmtNum(w.kcal, 0)} kcal/dia · P {fmtNum(w.proteinG, 0)} · C {fmtNum(w.carbsG, 0)} · G {fmtNum(w.fatG, 0)} g · {w.days}{' '}
                    {w.days === 1 ? 'dia registrado' : 'dias registrados'}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="card-header">
        <h3 className="section-title">Corpo no mesmo período</h3>
        <select className="input compact" aria-label="Medida do corpo" value={bodyKey} onChange={(e) => setBodyKey(e.target.value as typeof bodyKey)}>
          <option value="peso">Peso</option>
          <option value="bodyFatPct">% de gordura (estimativa)</option>
          <option value="leanMassKg">Massa magra (estimativa)</option>
        </select>
      </div>
      {bodyPoints.length >= 2 ? (
        <LineChart
          data={bodyPoints.map((p) => ({ x: x(p.date), values: [p.value] }))}
          series={[{ name: bodyKey === 'peso' ? 'Peso' : bodyKey === 'bodyFatPct' ? '% de gordura' : 'Massa magra', color: 'var(--series-1)' }]}
          formatY={(v) => `${fmtNum(v)}${bodyUnit}`}
          formatX={(v) => formatShortDate(new Date(v))}
          ariaLabel="Evolução do corpo no período"
        />
      ) : (
        <p className="muted small">
          Com duas medições neste período, aparece o gráfico. <Link to="/corpo/medidas">Ir para Medidas</Link>
        </p>
      )}
    </section>
  );
}

/* ——— Tela ——— */

export function FoodPage() {
  const profile = useProfile();
  const entries = useFoodEntries();
  const measures = useMeasures();
  const settings = useBodySettings();
  const today = todayKey();
  const [date, setDate] = useState(today);
  const [adding, setAdding] = useState(false);
  const [repeating, setRepeating] = useState(false);
  const [editing, setEditing] = useState<FoodEntry>();
  if (!entries || !measures || !settings) return <BodyHeader />;
  const items = entriesOn(entries, date);
  const goals = settings.goals ?? {};
  const estimate = energyEstimate(settings, measures, today);
  const dayLabel = date === today ? 'Hoje' : date === addDaysKey(today, -1) ? 'Ontem' : capitalize(formatLongDate(date));

  return (
    <>
      <BodyHeader />
      <div className="day-nav">
        <button type="button" className="icon-btn" aria-label="Dia anterior" onClick={() => setDate(addDaysKey(date, -1))}>
          <ChevronLeft size={20} />
        </button>
        <label className="day-pick">
          <span>{dayLabel}</span>
          <input type="date" aria-label="Escolher o dia" value={date} max={today} onChange={(e) => isDateKey(e.target.value) && setDate(e.target.value)} />
        </label>
        <button type="button" className="icon-btn" aria-label="Próximo dia" disabled={date >= today} onClick={() => setDate(addDaysKey(date, 1))}>
          <ChevronRight size={20} />
        </button>
      </div>
      <DayCard items={items} goals={goals} />
      <div className="btn-row">
        <button type="button" className="btn" onClick={() => setAdding(true)}>
          <Plus size={18} aria-hidden /> Adicionar alimento
        </button>
        <button type="button" className="btn secondary" onClick={() => setRepeating(true)}>
          <Copy size={18} aria-hidden /> Repetir refeição
        </button>
      </div>
      <MealsCard items={items} onEdit={setEditing} />
      <GoalsCard estimate={estimate} />
      <ChartsCard entries={entries} goals={goals} measures={measures} settings={settings} today={today} />
      <p className="muted small">
        {NUTRITION_NOTE} Valores dos alimentos são aproximados (tabela TACO/USDA ou o que você digitar).
      </p>
      <AddFoodDialog
        open={adding}
        onClose={() => setAdding(false)}
        date={date}
        profileId={profile.id}
        meal={date === today ? mealForHour(new Date().getHours()) : 'almoco'}
      />
      <RepeatMealDialog open={repeating} onClose={() => setRepeating(false)} date={date} profileId={profile.id} defaultFrom={addDaysKey(date, -1)} />
      <EditFoodDialog entry={editing} onClose={() => setEditing(undefined)} />
    </>
  );
}

