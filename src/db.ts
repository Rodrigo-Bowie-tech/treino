import Dexie, { type EntityTable } from 'dexie';
import type { BodySettings, FoodEntry, FoodFavorite, MeasureRecord, Profile, SessionRecord, Settings } from './types';
import { hashPin } from './lib/profiles';
import { isNewer, type SyncDoc } from './lib/sync';
import { profileBodyDoc, type BodyDoc } from './lib/bodySync';
import { isDateKey } from './lib/dates';

export class TreinoDB extends Dexie {
  sessions!: EntityTable<SessionRecord, 'id'>;
  settings!: EntityTable<Settings, 'id'>;
  profiles!: EntityTable<Profile, 'id'>;
  /** Medidas corporais de cada perfil. */
  measures!: EntityTable<MeasureRecord, 'id'>;
  /** Itens da alimentação de cada perfil. */
  foodEntries!: EntityTable<FoodEntry, 'id'>;
  foodFavorites!: EntityTable<FoodFavorite, 'id'>;
  /** Ajustes do corpo e da alimentação (o id é o do perfil). */
  bodySettings!: EntityTable<BodySettings, 'id'>;

  constructor(name = 'treino') {
    super(name);
    this.version(1).stores({
      sessions: 'id, startedAt',
      settings: 'id',
    });
    this.version(2).stores({
      sessions: 'id, startedAt, profileId',
      settings: 'id',
      profiles: 'id',
    });
    this.version(3).stores({
      sessions: 'id, startedAt, profileId',
      settings: 'id',
      profiles: 'id',
      measures: 'id, profileId, date',
      foodEntries: 'id, profileId, date',
      foodFavorites: 'id, profileId',
      bodySettings: 'id',
    });
  }
}

export const db = new TreinoDB();

export function defaultSettings(profileId: string): Settings {
  return {
    id: profileId,
    equipment: [],
    durationMin: 60,
    restSec: 60,
    fasciitis: true,
    footSide: 'ambos',
    weeklyGoal: 3,
    voice: true,
    sound: true,
    configured: false,
    updatedAt: 0,
  };
}

export function withDefaults(profileId: string, settings: Settings | undefined): Settings {
  return { ...defaultSettings(profileId), ...settings, id: profileId };
}

/* ——— Aviso de alteração local (dispara a sincronização) ——— */

const changeListeners = new Set<() => void>();

export function onLocalChange(listener: () => void): () => void {
  changeListeners.add(listener);
  return () => changeListeners.delete(listener);
}

function emitLocalChange(): void {
  changeListeners.forEach((l) => l());
}

// Ler e gravar na mesma transação: duas alterações quase juntas (ex.: sair de um campo e marcar uma
// opção no mesmo toque) não apagam uma à outra.
export async function saveSettings(target: TreinoDB, profileId: string, changes: Partial<Settings>): Promise<void> {
  await target.transaction('rw', target.settings, async () => {
    const current = withDefaults(profileId, await target.settings.get(profileId));
    await target.settings.put({ ...current, ...changes, id: profileId, updatedAt: Date.now() });
  });
  emitLocalChange();
}

export async function saveSession(target: TreinoDB, record: SessionRecord): Promise<void> {
  await target.sessions.put({ ...record, updatedAt: Date.now() });
  emitLocalChange();
}

/** Exclui um treino deixando um marcador, para que a exclusão chegue aos outros aparelhos. */
export async function deleteSession(target: TreinoDB, id: string): Promise<void> {
  const current = await target.sessions.get(id);
  if (!current) return;
  await target.sessions.put({ ...current, entries: [], notes: undefined, footPain: undefined, deleted: true, updatedAt: Date.now() });
  emitLocalChange();
}

/* ——— Corpo: medidas e ajustes ——— */

export function defaultBodySettings(profileId: string): BodySettings {
  return { id: profileId, updatedAt: 0 };
}

export function withBodyDefaults(profileId: string, settings: BodySettings | undefined): BodySettings {
  return { ...defaultBodySettings(profileId), ...settings, id: profileId };
}

export async function saveBodySettings(target: TreinoDB, profileId: string, changes: Partial<BodySettings>): Promise<void> {
  await target.transaction('rw', target.bodySettings, async () => {
    const current = withBodyDefaults(profileId, await target.bodySettings.get(profileId));
    await target.bodySettings.put({ ...current, ...changes, id: profileId, deleted: undefined, updatedAt: Date.now() });
  });
  emitLocalChange();
}

export async function saveMeasure(target: TreinoDB, record: MeasureRecord): Promise<void> {
  if (!isDateKey(record.date)) throw new Error('Data inválida.');
  await target.measures.put({ ...record, updatedAt: Date.now() });
  emitLocalChange();
}

/** Marcador de exclusão: guarda só o necessário para a exclusão chegar aos outros aparelhos. */
function measureTombstone(m: MeasureRecord, now: number): MeasureRecord {
  return { id: m.id, profileId: m.profileId, date: m.date, values: {}, deleted: true, updatedAt: now };
}

function foodTombstone<T extends FoodEntry | FoodFavorite>(f: T, now: number): T {
  return {
    ...f,
    name: '',
    kcal: 0,
    proteinG: 0,
    carbsG: 0,
    fatG: 0,
    fiberG: undefined,
    deleted: true,
    updatedAt: now,
  };
}

export async function deleteMeasure(target: TreinoDB, id: string): Promise<void> {
  const current = await target.measures.get(id);
  if (!current) return;
  await target.measures.put(measureTombstone(current, Date.now()));
  emitLocalChange();
}

/* ——— Alimentação ——— */

/** Salva um ou mais itens (ex.: os de uma refeição repetida de outro dia). */
export async function saveFoodEntries(target: TreinoDB, entries: FoodEntry[]): Promise<void> {
  if (!entries.length) return;
  if (entries.some((e) => !isDateKey(e.date))) throw new Error('Data inválida.');
  const now = Date.now();
  await target.foodEntries.bulkPut(entries.map((e) => ({ ...e, updatedAt: now })));
  emitLocalChange();
}

export async function deleteFoodEntry(target: TreinoDB, id: string): Promise<void> {
  const current = await target.foodEntries.get(id);
  if (!current) return;
  await target.foodEntries.put(foodTombstone(current, Date.now()));
  emitLocalChange();
}

export async function saveFavorite(target: TreinoDB, favorite: FoodFavorite): Promise<void> {
  await target.foodFavorites.put({ ...favorite, updatedAt: Date.now() });
  emitLocalChange();
}

export async function deleteFavorite(target: TreinoDB, id: string): Promise<void> {
  const current = await target.foodFavorites.get(id);
  if (!current) return;
  await target.foodFavorites.put(foodTombstone(current, Date.now()));
  emitLocalChange();
}

/* ——— Perfis ——— */

export async function createProfile(target: TreinoDB, name: string, pin: string): Promise<Profile> {
  const now = Date.now();
  const profile: Profile = {
    id: crypto.randomUUID(),
    name: name.trim(),
    pin: await hashPin(pin),
    createdAt: new Date(now).toISOString(),
    updatedAt: now,
  };
  await target.profiles.put(profile);
  emitLocalChange();
  return profile;
}

export async function updateProfile(target: TreinoDB, id: string, changes: Partial<Pick<Profile, 'name' | 'pin'>>): Promise<void> {
  const current = await target.profiles.get(id);
  if (!current || current.deleted) return;
  await target.profiles.put({ ...current, ...changes, id, updatedAt: Date.now() });
  emitLocalChange();
}

/** Exclui o perfil e todos os treinos, medidas e alimentação dele (em todos os aparelhos sincronizados). */
export async function deleteProfile(target: TreinoDB, id: string): Promise<void> {
  const now = Date.now();
  const tables = [target.profiles, target.sessions, target.measures, target.foodEntries, target.foodFavorites, target.bodySettings];
  await target.transaction('rw', tables, async () => {
    const current = await target.profiles.get(id);
    if (!current) return;
    await target.profiles.put({ ...current, pin: { salt: '', hash: '', iterations: 0 }, deleted: true, updatedAt: now });
    const own = await target.sessions.where('profileId').equals(id).toArray();
    await target.sessions.bulkPut(
      own
        .filter((s) => !s.deleted)
        .map((s) => ({ ...s, entries: [], notes: undefined, footPain: undefined, deleted: true, updatedAt: now })),
    );
    const measures = await target.measures.where('profileId').equals(id).toArray();
    await target.measures.bulkPut(measures.filter((m) => !m.deleted).map((m) => measureTombstone(m, now)));
    const food = await target.foodEntries.where('profileId').equals(id).toArray();
    await target.foodEntries.bulkPut(food.filter((f) => !f.deleted).map((f) => foodTombstone(f, now)));
    const favorites = await target.foodFavorites.where('profileId').equals(id).toArray();
    await target.foodFavorites.bulkPut(favorites.filter((f) => !f.deleted).map((f) => foodTombstone(f, now)));
    const body = await target.bodySettings.get(id);
    if (body && !body.deleted) await target.bodySettings.put({ id, deleted: true, updatedAt: now });
  });
  emitLocalChange();
}

/* ——— Exportação e importação (sincronização e backup) ——— */

export async function exportDoc(target: TreinoDB): Promise<SyncDoc> {
  const [profiles, settings, sessions] = await Promise.all([
    target.profiles.toArray(),
    target.settings.toArray(),
    target.sessions.toArray(),
  ]);
  return { app: 'treino', version: 2, profiles, settings, sessions };
}

/** Só os dados de um perfil (para o backup de cada pessoa). */
export async function exportProfileDoc(target: TreinoDB, profileId: string): Promise<SyncDoc> {
  const [profile, settings, sessions] = await Promise.all([
    target.profiles.get(profileId),
    target.settings.get(profileId),
    target.sessions.where('profileId').equals(profileId).toArray(),
  ]);
  return { app: 'treino', version: 2, profiles: profile ? [profile] : [], settings: settings ? [settings] : [], sessions };
}

/** Medidas, alimentação e ajustes do corpo de todos os perfis (o segundo arquivo da gist). */
export async function exportBodyDoc(target: TreinoDB): Promise<BodyDoc> {
  const [bodySettings, measures, foodEntries, foodFavorites] = await Promise.all([
    target.bodySettings.toArray(),
    target.measures.toArray(),
    target.foodEntries.toArray(),
    target.foodFavorites.toArray(),
  ]);
  return { app: 'treino-corpo', version: 1, bodySettings, measures, foodEntries, foodFavorites };
}

/** Backup de um perfil: os treinos e ajustes (como antes) e, no campo "corpo", as medidas e a alimentação. */
export interface ProfileBackup extends SyncDoc {
  corpo?: BodyDoc;
}

export async function exportProfileBackup(target: TreinoDB, profileId: string): Promise<ProfileBackup> {
  const [doc, body] = await Promise.all([exportProfileDoc(target, profileId), exportBodyDoc(target)]);
  return { ...doc, corpo: profileBodyDoc(body, profileId) };
}

/**
 * Grava os registros do documento que forem mais novos que os do aparelho.
 * Cada registro é comparado dentro da transação, então uma alteração feita
 * durante a sincronização não é sobrescrita. Retorna quantos registros mudaram.
 */
export async function importDoc(target: TreinoDB, doc: SyncDoc): Promise<number> {
  let changed = 0;
  await target.transaction('rw', target.profiles, target.settings, target.sessions, async () => {
    const apply = async <T extends { id: string; updatedAt: number }>(table: EntityTable<T, 'id'>, rows: T[]) => {
      if (!rows.length) return;
      const existing = await table.bulkGet(rows.map((r) => r.id) as never[]);
      const newer = rows.filter((r, i) => isNewer(r, existing[i] as T | undefined));
      if (newer.length) await table.bulkPut(newer);
      changed += newer.length;
    };
    await apply(target.profiles, doc.profiles);
    await apply(target.settings, doc.settings);
    await apply(target.sessions, doc.sessions);
  });
  return changed;
}

/** Como importDoc, para as medidas, a alimentação e os ajustes do corpo. */
export async function importBodyDoc(target: TreinoDB, doc: BodyDoc): Promise<number> {
  let changed = 0;
  const tables = [target.bodySettings, target.measures, target.foodEntries, target.foodFavorites];
  await target.transaction('rw', tables, async () => {
    const apply = async <T extends { id: string; updatedAt: number }>(table: EntityTable<T, 'id'>, rows: T[]) => {
      if (!rows.length) return;
      const existing = await table.bulkGet(rows.map((r) => r.id) as never[]);
      const newer = rows.filter((r, i) => isNewer(r, existing[i] as T | undefined));
      if (newer.length) await table.bulkPut(newer);
      changed += newer.length;
    };
    await apply(target.bodySettings, doc.bodySettings);
    await apply(target.measures, doc.measures);
    await apply(target.foodEntries, doc.foodEntries);
    await apply(target.foodFavorites, doc.foodFavorites);
  });
  return changed;
}
