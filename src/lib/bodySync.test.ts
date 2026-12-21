import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  TreinoDB,
  createProfile,
  deleteMeasure,
  deleteProfile,
  exportProfileBackup,
  importBodyDoc,
  saveBodySettings,
  saveMeasure,
  saveSession,
} from '../db';
import type { MeasureRecord, SessionRecord } from '../types';
import { BODY_FILE, backupBodyDoc, bodyDocsEqual, emptyBodyDoc, mergeBodyDocs, parseBodyDoc, type BodyDoc } from './bodySync';
import { SYNC_FILE, emptyDoc } from './sync';
import { syncOnce } from './syncEngine';

const measure = (id: string, updatedAt: number, extra: Partial<MeasureRecord> = {}): MeasureRecord => ({
  id,
  profileId: 'p1',
  date: '2026-12-01',
  values: { peso: 80 },
  updatedAt,
  ...extra,
});

const body = (measures: MeasureRecord[], extra: Partial<BodyDoc> = {}): BodyDoc => ({ ...emptyBodyDoc(), measures, ...extra });

describe('junção das medidas', () => {
  it('a mais nova vence, a exclusão sempre vence e a ordem não importa', () => {
    const edited = measure('a', 5, { values: { peso: 79 } });
    const deleted = measure('a', 3, { values: {}, deleted: true });
    expect(mergeBodyDocs(body([measure('a', 1)]), body([edited])).measures[0].values.peso).toBe(79);
    expect(mergeBodyDocs(body([edited]), body([deleted])).measures[0].deleted).toBe(true);
    const a = body([measure('a', 1), measure('b', 2, { date: '2026-11-01' })], { bodySettings: [{ id: 'p1', heightCm: 175, updatedAt: 4 }] });
    const b = body([measure('c', 1, { date: '2026-10-01' })], { bodySettings: [{ id: 'p1', heightCm: 180, updatedAt: 2 }] });
    expect(bodyDocsEqual(mergeBodyDocs(a, b), mergeBodyDocs(b, a))).toBe(true);
    expect(mergeBodyDocs(a, b).measures.map((m) => m.id)).toEqual(['c', 'b', 'a']);
    expect(mergeBodyDocs(a, b).bodySettings[0].heightCm).toBe(175);
  });

  it('valida os dados lidos', () => {
    expect(() => parseBodyDoc('{')).toThrow('JSON');
    expect(() => parseBodyDoc(JSON.stringify({ app: 'treino' }))).toThrow('não são das medidas');
    // Um registro inválido (ex.: data fora do formato) é ignorado: não trava a sincronização de todos os aparelhos.
    const bad = { id: 'ruim', updatedAt: 1, profileId: 'p1', date: '202-04-30', values: {} };
    expect(parseBodyDoc(JSON.stringify({ ...emptyBodyDoc(), measures: [bad, measure('a', 1)] })).measures.map((m) => m.id)).toEqual(['a']);
    expect(() => parseBodyDoc(JSON.stringify({ ...emptyBodyDoc(), measures: 'x' }))).toThrow('formato inválido');
    // Campos novos de versões futuras passam.
    const future = { ...emptyBodyDoc(), measures: [{ ...measure('a', 1), novo: true }], outraLista: [] };
    expect(parseBodyDoc(JSON.stringify(future)).measures).toHaveLength(1);
  });
});

/**
 * Gist falsa com vários arquivos, como a do GitHub: a gravação (PATCH) só muda
 * os arquivos enviados, e arquivos grandes chegam cortados, com o conteúdo
 * inteiro no raw_url.
 */
function fakeGitHub(truncateAbove = Infinity) {
  const gists = new Map<string, Map<string, string>>();
  gists.set('g1', new Map([[SYNC_FILE, JSON.stringify(emptyDoc())]]));
  let nextId = 2;
  const patches: string[][] = [];
  const RAW = 'https://gist.githubusercontent.com/raw/';
  const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    if (url.startsWith(RAW)) {
      const [id, file] = url.slice(RAW.length).split('/');
      return new Response(gists.get(id)?.get(file) ?? '', { status: 200 });
    }
    const method = init.method ?? 'GET';
    const path = url.replace('https://api.github.com', '');
    const gistJson = (id: string) => ({
      id,
      files: Object.fromEntries(
        [...gists.get(id)!].map(([name, content]) => [
          name,
          content.length > truncateAbove
            ? { filename: name, content: content.slice(0, truncateAbove), truncated: true, raw_url: `${RAW}${id}/${name}` }
            : { filename: name, content },
        ]),
      ),
    });
    if (method === 'GET' && path.startsWith('/gists?')) return json([...gists.keys()].map(gistJson));
    const m = path.match(/^\/gists\/(\w+)$/);
    if (method === 'GET' && m) return gists.has(m[1]) ? json(gistJson(m[1])) : json({ message: 'Not Found' }, 404);
    if (method === 'PATCH' && m) {
      const files = JSON.parse(init.body as string).files as Record<string, { content: string }>;
      patches.push(Object.keys(files).sort());
      for (const [name, f] of Object.entries(files)) gists.get(m[1])!.set(name, f.content);
      return json(gistJson(m[1]));
    }
    if (method === 'POST' && path === '/gists') {
      const id = `g${nextId++}`;
      const files = JSON.parse(init.body as string).files as Record<string, { content: string }>;
      gists.set(id, new Map(Object.entries(files).map(([n, f]) => [n, f.content])));
      return json(gistJson(id), 201);
    }
    return json({ message: 'Unauthorized' }, 401);
  });
  vi.stubGlobal('fetch', fetchMock);
  return {
    gists,
    patches,
    bodyFile: (id = 'g1') => (gists.get(id)!.has(BODY_FILE) ? parseBodyDoc(gists.get(id)!.get(BODY_FILE)!) : undefined),
    /** Um aparelho com a versão antiga: grava só o arquivo dos treinos. */
    oldClientWrite: (content: string, id = 'g1') => gists.get(id)!.set(SYNC_FILE, content),
  };
}

const config = { token: 'tok', gistId: 'g1', login: 'eu' };

const session = (id: string): SessionRecord => ({
  id,
  profileId: 'p1',
  startedAt: '2026-12-01T18:00:00.000Z',
  endedAt: '2026-12-01T19:00:00.000Z',
  activeSec: 3000,
  plannedMin: 60,
  endedBy: 'concluido',
  entries: [],
  updatedAt: 1,
});

describe('sincronização das medidas (segundo arquivo da gist)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('dois aparelhos acabam com as mesmas medidas e ajustes; exclusões chegam', async () => {
    const gh = fakeGitHub();
    const phone = new TreinoDB('corpo-celular');
    const pc = new TreinoDB('corpo-pc');
    await saveMeasure(phone, measure('a', 0));
    await saveBodySettings(phone, 'p1', { heightCm: 178, sex: 'masculino' });
    await saveMeasure(pc, measure('b', 0, { date: '2026-12-05', values: { peso: 79.4 } }));

    expect((await syncOnce(phone, config)).pushed).toBe(true);
    expect(gh.bodyFile()?.measures.map((m) => m.id)).toEqual(['a']);
    await syncOnce(pc, config);
    await syncOnce(phone, config);
    const ids = async (d: TreinoDB) => (await d.measures.toArray()).map((m) => m.id).sort();
    expect(await ids(phone)).toEqual(['a', 'b']);
    expect(await ids(pc)).toEqual(['a', 'b']);
    expect((await pc.bodySettings.get('p1'))?.heightCm).toBe(178);

    // Só a medida mudou: a gravação leva só o arquivo do corpo.
    await deleteMeasure(pc, 'a');
    gh.patches.length = 0;
    await syncOnce(pc, config);
    expect(gh.patches).toEqual([[BODY_FILE]]);
    await syncOnce(phone, config);
    const deleted = await phone.measures.get('a');
    expect(deleted?.deleted).toBe(true);
    // O marcador de exclusão não guarda mais os valores.
    expect(deleted?.values).toEqual({});
  });

  it('sem medidas nem alimentação, não cria o segundo arquivo', async () => {
    const gh = fakeGitHub();
    const d = new TreinoDB('corpo-vazio');
    await saveSession(d, session('t1'));
    await syncOnce(d, config);
    expect(gh.gists.get('g1')!.has(BODY_FILE)).toBe(false);
    expect(gh.patches).toEqual([[SYNC_FILE]]);
  });

  it('um aparelho com a versão antiga regrava só os treinos e não apaga as medidas', async () => {
    const gh = fakeGitHub();
    const novo = new TreinoDB('corpo-novo');
    await saveMeasure(novo, measure('a', 0));
    await saveSession(novo, session('t1'));
    await syncOnce(novo, config);
    // A versão antiga lê e grava só o treino-sync.json (aqui, com um treino a mais).
    const old = JSON.parse(gh.gists.get('g1')!.get(SYNC_FILE)!);
    old.sessions.push(session('t2'));
    gh.oldClientWrite(JSON.stringify(old));
    expect(gh.bodyFile()?.measures).toHaveLength(1);
    await syncOnce(novo, config);
    expect((await novo.sessions.toArray()).map((s) => s.id).sort()).toEqual(['t1', 't2']);
    expect((await novo.measures.toArray()).map((m) => m.id)).toEqual(['a']);
  });

  it('lê pelo raw_url um arquivo grande (cortado pela API)', async () => {
    const gh = fakeGitHub(200);
    const a = new TreinoDB('corpo-grande-a');
    for (let i = 0; i < 5; i++) await saveMeasure(a, measure(`m${i}`, 0, { notes: 'x'.repeat(50) }));
    await syncOnce(a, config);
    expect(gh.gists.get('g1')!.get(BODY_FILE)!.length).toBeGreaterThan(200);
    const b = new TreinoDB('corpo-grande-b');
    await syncOnce(b, config);
    expect(await b.measures.count()).toBe(5);
  });

  it('cria a gist nova já com os dois arquivos se ela foi apagada', async () => {
    const gh = fakeGitHub();
    gh.gists.clear();
    const d = new TreinoDB('corpo-recria');
    await saveMeasure(d, measure('a', 0));
    const { gistId } = await syncOnce(d, { ...config, gistId: 'sumiu' });
    expect(gh.bodyFile(gistId)?.measures).toHaveLength(1);
  });
});

describe('ajustes do corpo', () => {
  it('duas alterações quase juntas não apagam uma à outra', async () => {
    const d = new TreinoDB('corpo-concorrente');
    await Promise.all([saveBodySettings(d, 'p1', { heightCm: 165 }), saveBodySettings(d, 'p1', { skinfolds: true })]);
    expect(await d.bodySettings.get('p1')).toMatchObject({ heightCm: 165, skinfolds: true });
  });

  it('não salva medição com data inválida', async () => {
    const d = new TreinoDB('corpo-data');
    await expect(saveMeasure(d, measure('a', 0, { date: '202-04-30' }))).rejects.toThrow('Data inválida');
  });
});

describe('perfil e backup', () => {
  it('excluir o perfil marca as medidas e os ajustes do corpo dele como excluídos', async () => {
    const d = new TreinoDB('corpo-excluir');
    const p = await createProfile(d, 'Ana', '1234');
    await saveMeasure(d, measure('a', 0, { profileId: p.id }));
    await saveMeasure(d, measure('outro', 0, { profileId: 'p2' }));
    await saveBodySettings(d, p.id, { heightCm: 165 });
    await deleteProfile(d, p.id);
    expect((await d.measures.get('a'))?.deleted).toBe(true);
    expect((await d.measures.get('outro'))?.deleted).toBeFalsy();
    const bs = await d.bodySettings.get(p.id);
    expect(bs?.deleted).toBe(true);
    expect(bs?.heightCm).toBeUndefined();
  });

  it('o backup do perfil leva as medidas dele (campo "corpo") e a importação as traz de volta', async () => {
    const d = new TreinoDB('corpo-backup');
    await saveMeasure(d, measure('a', 0));
    await saveMeasure(d, measure('de-outro', 0, { profileId: 'p2' }));
    await saveBodySettings(d, 'p1', { heightCm: 170 });
    const backup = await exportProfileBackup(d, 'p1');
    expect(backup.corpo?.measures.map((m) => m.id)).toEqual(['a']);
    expect(backup.corpo?.bodySettings.map((s) => s.id)).toEqual(['p1']);
    const text = JSON.stringify(backup);
    const restored = new TreinoDB('corpo-restaura');
    expect(await importBodyDoc(restored, backupBodyDoc(text)!)).toBe(2);
    expect((await restored.measures.get('a'))?.values.peso).toBe(80);
    // Backup antigo (sem o campo) continua válido.
    expect(backupBodyDoc(JSON.stringify({ app: 'treino', version: 2, profiles: [], settings: [], sessions: [] }))).toBeUndefined();
  });
});
