import type { BodySettings, FoodEntry, FoodFavorite, MeasureRecord } from '../types';
import { byIdOrder, mergeById, stableStringify } from './sync';

/**
 * Segundo arquivo da gist, com as medidas, a alimentação e os ajustes delas.
 * Fica separado do treino-sync.json de propósito: um aparelho com a versão
 * antiga do app regrava só o treino-sync.json (a gist mantém os arquivos que
 * não vêm na gravação), então nunca apaga estes dados.
 */
export const BODY_FILE = 'treino-corpo.json';

export interface BodyDoc {
  app: 'treino-corpo';
  version: 1;
  bodySettings: BodySettings[];
  measures: MeasureRecord[];
  foodEntries: FoodEntry[];
  foodFavorites: FoodFavorite[];
}

export function emptyBodyDoc(): BodyDoc {
  return { app: 'treino-corpo', version: 1, bodySettings: [], measures: [], foodEntries: [], foodFavorites: [] };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** Valida o mínimo de cada registro (id, dono, data e updatedAt); campos novos de versões futuras passam. */
function list<T>(raw: unknown, what: string, check: (r: Record<string, unknown>) => boolean): T[] {
  if (raw == null) return [];
  if (!Array.isArray(raw)) throw new Error(`Os dados de ${what} estão em formato inválido.`);
  for (const r of raw) {
    if (!isObj(r) || typeof r.id !== 'string' || typeof r.updatedAt !== 'number' || !check(r)) {
      throw new Error(`Há ${what} com dados inválidos.`);
    }
  }
  return raw as T[];
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const owned = (r: Record<string, unknown>) => typeof r.profileId === 'string';
const dated = (r: Record<string, unknown>) => owned(r) && typeof r.date === 'string' && DATE_RE.test(r.date);

/** Lê o conteúdo de um BodyDoc (aceita o objeto já convertido do JSON). */
export function bodyDocFrom(parsed: unknown): BodyDoc {
  if (!isObj(parsed) || parsed.app !== 'treino-corpo') throw new Error('Estes dados não são das medidas e da alimentação do app Treino.');
  return {
    app: 'treino-corpo',
    version: 1,
    bodySettings: list<BodySettings>(parsed.bodySettings, 'ajustes do corpo', () => true),
    measures: list<MeasureRecord>(parsed.measures, 'medidas', (r) => dated(r) && (r.deleted === true || isObj(r.values))),
    foodEntries: list<FoodEntry>(parsed.foodEntries, 'itens da alimentação', dated),
    foodFavorites: list<FoodFavorite>(parsed.foodFavorites, 'favoritos', owned),
  };
}

export function parseBodyDoc(text: string): BodyDoc {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Os dados das medidas e da alimentação não são um JSON válido.');
  }
  return bodyDocFrom(parsed);
}

const byDate = <T extends { id: string; date: string }>(x: T, y: T) => x.date.localeCompare(y.date) || byIdOrder(x, y);

/** Junta dois conjuntos registro a registro (a versão mais nova vence; exclusão sempre vence). */
export function mergeBodyDocs(a: BodyDoc, b: BodyDoc): BodyDoc {
  return {
    app: 'treino-corpo',
    version: 1,
    bodySettings: mergeById(a.bodySettings, b.bodySettings).sort(byIdOrder),
    measures: mergeById(a.measures, b.measures).sort(byDate),
    foodEntries: mergeById(a.foodEntries, b.foodEntries).sort(byDate),
    foodFavorites: mergeById(a.foodFavorites, b.foodFavorites).sort(byIdOrder),
  };
}

export function bodyDocsEqual(a: BodyDoc, b: BodyDoc): boolean {
  const norm = (d: BodyDoc) => ({
    ...d,
    bodySettings: [...d.bodySettings].sort(byIdOrder),
    measures: [...d.measures].sort(byIdOrder),
    foodEntries: [...d.foodEntries].sort(byIdOrder),
    foodFavorites: [...d.foodFavorites].sort(byIdOrder),
  });
  return stableStringify(norm(a)) === stableStringify(norm(b));
}

/** Só os registros de um perfil (para o backup de cada pessoa). */
export function profileBodyDoc(doc: BodyDoc, profileId: string): BodyDoc {
  return {
    ...doc,
    bodySettings: doc.bodySettings.filter((s) => s.id === profileId),
    measures: doc.measures.filter((m) => m.profileId === profileId),
    foodEntries: doc.foodEntries.filter((f) => f.profileId === profileId),
    foodFavorites: doc.foodFavorites.filter((f) => f.profileId === profileId),
  };
}

/** As medidas e a alimentação dentro de um backup de perfil (campo "corpo"; backups antigos não têm). */
export function backupBodyDoc(text: string): BodyDoc | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  return isObj(parsed) && parsed.corpo != null ? bodyDocFrom(parsed.corpo) : undefined;
}
