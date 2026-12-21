import { FOODS, type TableFood } from '../data/foods';
import type { ActivityLevel, FoodEntry, FoodUnit, Meal, Nutrients, Sex } from '../types';
import { parseDecimal } from './body';
import { addDaysKey, parseDateKey, toDateKey } from './dates';

export const MEAL_ORDER: Meal[] = ['cafe', 'almoco', 'lanche', 'jantar', 'ceia', 'outro'];

export const MEAL_LABELS: Record<Meal, string> = {
  cafe: 'Café da manhã',
  almoco: 'Almoço',
  lanche: 'Lanche',
  jantar: 'Jantar',
  ceia: 'Ceia',
  outro: 'Outro',
};

export const UNIT_LABELS: Record<FoodUnit, string> = {
  g: 'g',
  ml: 'ml',
  unidade: 'unidade',
  fatia: 'fatia',
  colher: 'colher',
  xicara: 'xícara',
};

/** Refeição mais provável pela hora (para já vir escolhida ao adicionar). */
export function mealForHour(hour: number): Meal {
  if (hour >= 5 && hour < 10) return 'cafe';
  if (hour >= 10 && hour < 15) return 'almoco';
  if (hour >= 15 && hour < 18) return 'lanche';
  if (hour >= 18 && hour < 22) return 'jantar';
  return 'ceia';
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Valores de uma quantidade (g ou ml) de um alimento da tabela (que é por 100 g). */
export function scaleFood(food: Pick<TableFood, 'kcal' | 'proteinG' | 'carbsG' | 'fatG'>, grams: number): Nutrients {
  const f = grams / 100;
  return {
    kcal: Math.round(food.kcal * f),
    proteinG: round1(food.proteinG * f),
    carbsG: round1(food.carbsG * f),
    fatG: round1(food.fatG * f),
  };
}

export const EMPTY_NUTRIENTS: Nutrients = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 };

export function sumNutrients(items: Nutrients[]): Nutrients {
  const t = items.reduce(
    (acc, i) => ({
      kcal: acc.kcal + i.kcal,
      proteinG: acc.proteinG + i.proteinG,
      carbsG: acc.carbsG + i.carbsG,
      fatG: acc.fatG + i.fatG,
      fiberG: (acc.fiberG ?? 0) + (i.fiberG ?? 0),
    }),
    { ...EMPTY_NUTRIENTS },
  );
  return { kcal: Math.round(t.kcal), proteinG: round1(t.proteinG), carbsG: round1(t.carbsG), fatG: round1(t.fatG), fiberG: round1(t.fiberG ?? 0) };
}

/** Itens válidos (não excluídos). */
export function liveFood(entries: FoodEntry[]): FoodEntry[] {
  return entries.filter((e) => !e.deleted);
}

export function entriesOn(entries: FoodEntry[], date: string): FoodEntry[] {
  return liveFood(entries).filter((e) => e.date === date);
}

export interface DayTotals extends Nutrients {
  date: string;
  /** Algum item registrado no dia. */
  logged: boolean;
}

/** Totais de cada dia do período (dias sem registro entram zerados, com `logged: false`). */
export function dailyTotals(entries: FoodEntry[], start: string, end: string): DayTotals[] {
  const byDate = new Map<string, FoodEntry[]>();
  for (const e of liveFood(entries)) {
    if (e.date < start || e.date > end) continue;
    byDate.set(e.date, [...(byDate.get(e.date) ?? []), e]);
  }
  const days: DayTotals[] = [];
  for (let d = start; d <= end; d = addDaysKey(d, 1)) {
    const items = byDate.get(d) ?? [];
    days.push({ date: d, logged: items.length > 0, ...sumNutrients(items) });
  }
  return days;
}

/** Segunda-feira da semana da data. */
export function weekStart(date: string): string {
  const d = parseDateKey(date);
  const back = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - back);
  return toDateKey(d);
}

export interface WeekAverage extends Nutrients {
  weekStart: string;
  /** Dias com registro na semana (a média é só sobre eles). */
  days: number;
}

/** Média por dia de cada semana, contando só os dias com algum registro. */
export function weeklyAverages(days: DayTotals[]): WeekAverage[] {
  const weeks = new Map<string, DayTotals[]>();
  for (const d of days) {
    if (!d.logged) continue;
    const w = weekStart(d.date);
    weeks.set(w, [...(weeks.get(w) ?? []), d]);
  }
  return [...weeks.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([w, list]) => {
      const t = sumNutrients(list);
      const n = list.length;
      return {
        weekStart: w,
        days: n,
        kcal: Math.round(t.kcal / n),
        proteinG: round1(t.proteinG / n),
        carbsG: round1(t.carbsG / n),
        fatG: round1(t.fatG / n),
        fiberG: round1((t.fiberG ?? 0) / n),
      };
    });
}

/* ——— Gasto estimado (sempre como estimativa) ——— */

export const ACTIVITY_LEVELS: { value: ActivityLevel; label: string; factor: number }[] = [
  { value: 'sedentario', label: 'Sedentário (pouco ou nenhum exercício)', factor: 1.2 },
  { value: 'leve', label: 'Leve (exercício 1 a 3 vezes por semana)', factor: 1.375 },
  { value: 'moderado', label: 'Moderado (3 a 5 vezes por semana)', factor: 1.55 },
  { value: 'alto', label: 'Alto (6 a 7 vezes por semana)', factor: 1.725 },
  { value: 'muito-alto', label: 'Muito alto (treino pesado ou trabalho físico)', factor: 1.9 },
];

/** Metabolismo basal estimado (Mifflin-St Jeor), em kcal/dia. */
export function bmrMifflin(sex: Sex, weightKg: number, heightCm: number, age: number): number {
  return Math.round(10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'masculino' ? 5 : -161));
}

/** Gasto diário estimado: metabolismo basal × fator de atividade. */
export function tdee(bmr: number, activity: ActivityLevel): number {
  const factor = ACTIVITY_LEVELS.find((a) => a.value === activity)?.factor ?? 1.2;
  return Math.round(bmr * factor);
}

/** A meta de kcal fica abaixo do metabolismo basal estimado (pede acompanhamento de nutricionista). */
export function goalBelowBmr(goalKcal: number | undefined, bmr: number | undefined): boolean {
  return goalKcal != null && bmr != null && goalKcal > 0 && goalKcal < bmr;
}

/* ——— Busca na tabela ——— */

export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** Alimentos da tabela com todas as palavras buscadas (os que começam com a busca vêm primeiro). */
export function searchFoods(query: string, limit = 30): TableFood[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const q = normalize(query);
  return FOODS.filter((f) => {
    const n = normalize(f.name);
    return words.every((w) => n.includes(w));
  })
    .sort((a, b) => Number(!normalize(a.name).startsWith(q)) - Number(!normalize(b.name).startsWith(q)) || a.name.localeCompare(b.name, 'pt-BR'))
    .slice(0, limit);
}

/* ——— Entrada manual ——— */

/** Campos do formulário manual, como texto (vírgula decimal). */
export interface ManualValues {
  name: string;
  quantity: string;
  unit: FoodUnit;
  kcal: string;
  proteinG: string;
  carbsG: string;
  fatG: string;
  fiberG: string;
}

export type ParsedManual = Pick<FoodEntry, 'name' | 'quantity' | 'unit' | 'kcal' | 'proteinG' | 'carbsG' | 'fatG' | 'fiberG'>;

/** Valida o formulário; devolve o item ou a mensagem de erro. */
export function parseManual(v: ManualValues): ParsedManual | string {
  const name = v.name.trim();
  if (!name) return 'Dê um nome ao alimento.';
  const quantity = parseDecimal(v.quantity);
  if (quantity == null || quantity <= 0) return 'Confira a quantidade.';
  const kcal = parseDecimal(v.kcal);
  if (kcal == null || kcal < 0) return 'Informe as kcal.';
  const macro = (t: string) => (t.trim() ? parseDecimal(t) : 0);
  const proteinG = macro(v.proteinG);
  const carbsG = macro(v.carbsG);
  const fatG = macro(v.fatG);
  const fiberG = v.fiberG.trim() ? parseDecimal(v.fiberG) : undefined;
  if ([proteinG, carbsG, fatG].some((n) => n == null || n < 0) || (v.fiberG.trim() && (fiberG == null || fiberG < 0))) {
    return 'Confira os valores dos macronutrientes (só números).';
  }
  return { name, quantity, unit: v.unit, kcal, proteinG: proteinG!, carbsG: carbsG!, fatG: fatG!, ...(fiberG != null ? { fiberG } : {}) };
}
