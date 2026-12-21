import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { FOODS } from '../data/foods';
import { TreinoDB, createProfile, deleteFavorite, deleteFoodEntry, deleteProfile, saveFavorite, saveFoodEntries } from '../db';
import type { FoodEntry } from '../types';
import { mergeBodyDocs, emptyBodyDoc } from './bodySync';
import {
  bmrMifflin,
  dailyTotals,
  entriesOn,
  goalBelowBmr,
  mealForHour,
  normalize,
  parseManual,
  scaleFood,
  searchFoods,
  sumNutrients,
  tdee,
  weekStart,
  weeklyAverages,
} from './food';

const item = (id: string, date: string, kcal: number, extra: Partial<FoodEntry> = {}): FoodEntry => ({
  id,
  profileId: 'p1',
  date,
  meal: 'almoco',
  name: id,
  quantity: 1,
  unit: 'unidade',
  kcal,
  proteinG: kcal / 20,
  carbsG: kcal / 10,
  fatG: kcal / 40,
  source: 'manual',
  updatedAt: 1,
  ...extra,
});

describe('somas do dia e da semana', () => {
  const entries = [
    item('a', '2026-12-14', 500, { fiberG: 3 }),
    item('b', '2026-12-14', 300),
    item('c', '2026-12-16', 1800),
    item('x', '2026-12-16', 999, { deleted: true }),
    item('d', '2026-12-21', 2000),
  ];

  it('soma os itens do dia (sem os excluídos)', () => {
    expect(entriesOn(entries, '2026-12-16').map((e) => e.id)).toEqual(['c']);
    const t = sumNutrients(entriesOn(entries, '2026-12-14'));
    expect(t).toEqual({ kcal: 800, proteinG: 40, carbsG: 80, fatG: 20, fiberG: 3 });
  });

  it('dias sem registro entram zerados no gráfico, mas não na média da semana', () => {
    const days = dailyTotals(entries, '2026-12-14', '2026-12-21');
    expect(days).toHaveLength(8);
    expect(days.map((d) => d.kcal)).toEqual([800, 0, 1800, 0, 0, 0, 0, 2000]);
    expect(days.filter((d) => d.logged).map((d) => d.date)).toEqual(['2026-12-14', '2026-12-16', '2026-12-21']);
    expect(weekStart('2026-12-20')).toBe('2026-12-14'); // domingo pertence à semana de segunda, 14
    expect(weekStart('2026-12-21')).toBe('2026-12-21');
    const weeks = weeklyAverages(days);
    expect(weeks.map((w) => [w.weekStart, w.days, w.kcal])).toEqual([
      ['2026-12-14', 2, 1300],
      ['2026-12-21', 1, 2000],
    ]);
  });
});

describe('metas e gasto estimado', () => {
  it('metabolismo basal (Mifflin-St Jeor) e gasto diário com o nível de atividade', () => {
    // Homem, 80 kg, 180 cm, 30 anos: 10·80 + 6,25·180 − 5·30 + 5 = 1780.
    expect(bmrMifflin('masculino', 80, 180, 30)).toBe(1780);
    // Mulher, 60 kg, 165 cm, 30 anos: 600 + 1031,25 − 150 − 161 = 1320.
    expect(bmrMifflin('feminino', 60, 165, 30)).toBe(1320);
    expect(tdee(1780, 'sedentario')).toBe(2136);
    expect(tdee(1780, 'moderado')).toBe(2759);
  });

  it('avisa quando a meta fica abaixo do metabolismo basal', () => {
    expect(goalBelowBmr(1200, 1320)).toBe(true);
    expect(goalBelowBmr(1800, 1320)).toBe(false);
    expect(goalBelowBmr(undefined, 1320)).toBe(false);
    expect(goalBelowBmr(1200, undefined)).toBe(false);
  });
});

describe('tabela de alimentos', () => {
  it('tem os 111 alimentos, com valores por 100 g e porção caseira', () => {
    expect(FOODS).toHaveLength(111);
    for (const f of FOODS) {
      expect(f.kcal, f.name).toBeGreaterThanOrEqual(0);
      if (f.portionLabel) expect(f.portionGrams, f.name).toBeGreaterThan(0);
    }
    expect(FOODS.find((f) => f.name.startsWith('Refrigerante'))?.unit).toBe('ml');
  });

  it('calcula a porção a partir dos valores por 100 g', () => {
    const feijao = FOODS.find((f) => f.name === 'Feijão carioca cozido')!;
    // 2 conchas de 86 g = 172 g.
    expect(scaleFood(feijao, 172)).toEqual({ kcal: 131, proteinG: 8.3, carbsG: 23.4, fatG: 0.9 });
  });

  it('busca sem acento e com várias palavras', () => {
    expect(normalize('Pão Francês')).toBe('pao frances');
    expect(searchFoods('feijao').map((f) => f.name)).toEqual(expect.arrayContaining(['Feijão carioca cozido', 'Feijão preto cozido']));
    expect(searchFoods('arroz cozido').every((f) => normalize(f.name).includes('arroz'))).toBe(true);
    expect(searchFoods('pao')[0].name.startsWith('Pão')).toBe(true);
    expect(searchFoods('   ')).toEqual([]);
  });

  it('sugere a refeição pela hora', () => {
    expect([7, 12, 16, 20, 23, 3].map(mealForHour)).toEqual(['cafe', 'almoco', 'lanche', 'jantar', 'ceia', 'ceia']);
  });
});

describe('entrada manual', () => {
  const base = { name: 'Ovo mexido', quantity: '2', unit: 'unidade' as const, kcal: '180', proteinG: '12,5', carbsG: '', fatG: '14', fiberG: '' };
  it('aceita vírgula e macros vazios (zero) e valida o resto', () => {
    expect(parseManual(base)).toEqual({ name: 'Ovo mexido', quantity: 2, unit: 'unidade', kcal: 180, proteinG: 12.5, carbsG: 0, fatG: 14 });
    expect(parseManual({ ...base, name: ' ' })).toBe('Dê um nome ao alimento.');
    expect(parseManual({ ...base, kcal: '' })).toBe('Informe as kcal.');
    expect(parseManual({ ...base, quantity: '0' })).toBe('Confira a quantidade.');
    expect(parseManual({ ...base, fatG: 'muito' })).toContain('macronutrientes');
    expect(parseManual({ ...base, fiberG: '2,5' })).toMatchObject({ fiberG: 2.5 });
  });
});

describe('alimentação na sincronização e no perfil', () => {
  it('junta itens e favoritos de aparelhos diferentes; exclusão vence', () => {
    const edited = item('a', '2026-12-14', 450, { updatedAt: 5 });
    const deleted = { ...item('a', '2026-12-14', 0, { updatedAt: 3 }), deleted: true };
    const a = { ...emptyBodyDoc(), foodEntries: [item('a', '2026-12-14', 500), item('b', '2026-12-15', 100)] };
    const b = { ...emptyBodyDoc(), foodEntries: [edited], foodFavorites: [{ ...item('f', '2026-12-14', 90), date: undefined } as never] };
    const merged = mergeBodyDocs(a, b);
    expect(merged.foodEntries.find((e) => e.id === 'a')?.kcal).toBe(450);
    expect(merged.foodFavorites).toHaveLength(1);
    expect(mergeBodyDocs(merged, { ...emptyBodyDoc(), foodEntries: [deleted] }).foodEntries.find((e) => e.id === 'a')?.deleted).toBe(true);
  });

  it('não salva item com data inválida', async () => {
    const d = new TreinoDB('comida-data');
    await expect(saveFoodEntries(d, [item('a', '202-04-30', 100)])).rejects.toThrow('Data inválida');
  });

  it('excluir item, favorito ou o perfil deixa só o marcador', async () => {
    const d = new TreinoDB('comida-excluir');
    const p = await createProfile(d, 'Bia', '1234');
    await saveFoodEntries(d, [item('a', '2026-12-14', 500, { profileId: p.id }), item('b', '2026-12-14', 200, { profileId: p.id })]);
    await saveFavorite(d, { id: 'fav', profileId: p.id, name: 'Iogurte', quantity: 1, unit: 'unidade', kcal: 90, proteinG: 5, carbsG: 10, fatG: 3, updatedAt: 0 });
    await deleteFoodEntry(d, 'a');
    const gone = await d.foodEntries.get('a');
    expect(gone).toMatchObject({ deleted: true, name: '', kcal: 0 });
    await deleteFavorite(d, 'fav');
    expect((await d.foodFavorites.get('fav'))?.deleted).toBe(true);
    await deleteProfile(d, p.id);
    expect((await d.foodEntries.get('b'))?.deleted).toBe(true);
  });
});
