import { useMemo, useState, type FormEvent } from 'react';
import { Plus, Star, Trash2 } from 'lucide-react';
import { Modal } from '../../components/Modal';
import { useToasts } from '../../components/Toasts';
import type { TableFood } from '../../data/foods';
import { db, deleteFavorite, deleteFoodEntry, saveFavorite, saveFoodEntries } from '../../db';
import { useFavorites, useFoodEntries } from '../../hooks/data';
import { fmtInput, fmtNum, parseDecimal } from '../../lib/body';
import { formatDate } from '../../lib/dates';
import { MEAL_LABELS, MEAL_ORDER, UNIT_LABELS, entriesOn, scaleFood, searchFoods, parseManual, type ManualValues, type ParsedManual } from '../../lib/food';
import type { FoodEntry, FoodFavorite, FoodUnit, Meal, Nutrients } from '../../types';

/** "350 g · 245 kcal · P 12 · C 30 · G 8". */
export function nutrientsLine(n: Nutrients): string {
  return `${fmtNum(n.kcal, 0)} kcal · P ${fmtNum(n.proteinG)} g · C ${fmtNum(n.carbsG)} g · G ${fmtNum(n.fatG)} g${n.fiberG ? ` · fibra ${fmtNum(n.fiberG)} g` : ''}`;
}

export function quantityText(quantity: number, unit: FoodUnit): string {
  const label = UNIT_LABELS[unit];
  const plural = quantity !== 1 && !['g', 'ml'].includes(unit) ? (label === 'colher' ? 'colheres' : `${label}s`) : label;
  return `${fmtNum(quantity)} ${plural}`;
}

function MealSelect({ value, onChange, label = 'Refeição' }: { value: Meal; onChange: (m: Meal) => void; label?: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as Meal)}>
        {MEAL_ORDER.map((m) => (
          <option key={m} value={m}>
            {MEAL_LABELS[m]}
          </option>
        ))}
      </select>
    </label>
  );
}

/* ——— Formulário manual (também usado para editar) ——— */


const toText = (n: number | undefined) => (n == null ? '' : fmtInput(n));

function manualFrom(item?: Partial<FoodEntry>): ManualValues {
  return {
    name: item?.name ?? '',
    quantity: toText(item?.quantity ?? 1),
    unit: item?.unit ?? 'unidade',
    kcal: toText(item?.kcal),
    proteinG: toText(item?.proteinG),
    carbsG: toText(item?.carbsG),
    fatG: toText(item?.fatG),
    fiberG: toText(item?.fiberG),
  };
}



function ManualFields({ values, onChange }: { values: ManualValues; onChange: (v: ManualValues) => void }) {
  const set = (key: keyof ManualValues) => (e: { target: { value: string } }) => onChange({ ...values, [key]: e.target.value });
  const num = (key: keyof ManualValues, label: string, unit: string) => (
    <label className="field">
      <span>{label}</span>
      <div className="input-suffix">
        <input inputMode="decimal" value={values[key]} onChange={set(key)} />
        <em aria-hidden>{unit}</em>
      </div>
    </label>
  );
  return (
    <>
      <label className="field">
        <span>Alimento</span>
        <input value={values.name} maxLength={80} onChange={set('name')} placeholder="ex.: Pão francês com manteiga" />
      </label>
      <div className="form-grid">
        <label className="field">
          <span>Quantidade</span>
          <input inputMode="decimal" value={values.quantity} onChange={set('quantity')} />
        </label>
        <label className="field">
          <span>Unidade</span>
          <select value={values.unit} onChange={(e) => onChange({ ...values, unit: e.target.value as FoodUnit })}>
            {(Object.keys(UNIT_LABELS) as FoodUnit[]).map((u) => (
              <option key={u} value={u}>
                {UNIT_LABELS[u]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="form-grid">
        {num('kcal', 'Calorias', 'kcal')}
        {num('proteinG', 'Proteína', 'g')}
        {num('carbsG', 'Carboidrato', 'g')}
        {num('fatG', 'Gordura', 'g')}
        {num('fiberG', 'Fibra (opcional)', 'g')}
      </div>
      <p className="muted small">Valores do total da quantidade (não por 100 g).</p>
    </>
  );
}

/* ——— Adicionar ——— */

type Tab = 'tabela' | 'favoritos' | 'manual';

interface AddProps {
  open: boolean;
  onClose: () => void;
  date: string;
  profileId: string;
  meal: Meal;
}

export function AddFoodDialog({ open, onClose, date, profileId, meal: initialMeal }: AddProps) {
  return (
    <Modal open={open} onClose={onClose} title={`Adicionar · ${formatDate(date)}`}>
      {open && <AddFoodBody onClose={onClose} date={date} profileId={profileId} initialMeal={initialMeal} />}
    </Modal>
  );
}

function AddFoodBody({ onClose, date, profileId, initialMeal }: { onClose: () => void; date: string; profileId: string; initialMeal: Meal }) {
  const { notify } = useToasts();
  const favorites = useFavorites();
  const [meal, setMeal] = useState(initialMeal);
  const [tab, setTab] = useState<Tab>('tabela');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<TableFood>();
  const [amount, setAmount] = useState('1');
  const [byPortion, setByPortion] = useState(true);
  const [manual, setManual] = useState(manualFrom());
  const [asFavorite, setAsFavorite] = useState(false);
  const [error, setError] = useState('');
  const results = useMemo(() => searchFoods(query), [query]);

  const add = async (item: ParsedManual, source: FoodEntry['source']) => {
    const entry: FoodEntry = { ...item, id: crypto.randomUUID(), profileId, date, meal, source, updatedAt: 0 };
    await saveFoodEntries(db, [entry]);
    if (asFavorite && source !== 'favorito') {
      await saveFavorite(db, { ...item, id: crypto.randomUUID(), profileId, updatedAt: 0 });
    }
    notify({ title: `Adicionado: ${item.name}`, body: MEAL_LABELS[meal] });
    onClose();
  };

  const grams = picked ? (parseDecimal(amount) ?? 0) * (byPortion && picked.portionGrams ? picked.portionGrams : 1) : 0;
  const preview = picked && grams > 0 ? scaleFood(picked, grams) : undefined;

  return (
    <div className="form">
      <MealSelect value={meal} onChange={setMeal} />
      <div className="chips" role="group" aria-label="Como adicionar">
        {(
          [
            ['tabela', 'Tabela'],
            ['favoritos', 'Favoritos'],
            ['manual', 'Manual'],
          ] as [Tab, string][]
        ).map(([t, label]) => (
          <button key={t} type="button" className="chip" aria-pressed={tab === t} onClick={() => (setTab(t), setError(''))}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'tabela' &&
        (!picked ? (
          <>
            <label className="field">
              <span>Buscar alimento</span>
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ex.: arroz, feijão, ovo" autoFocus />
            </label>
            {query.trim() && !results.length && (
              <p className="muted small">
                Nada na tabela com esse nome. Use <button type="button" className="link-btn" onClick={() => (setTab('manual'), setManual(manualFrom({ name: query })))}>Manual</button> para digitar os valores.
              </p>
            )}
            <ul className="list">
              {results.map((f) => (
                <li key={f.name}>
                  <button
                    type="button"
                    className="list-item"
                    onClick={() => {
                      setPicked(f);
                      setByPortion(!!f.portionGrams);
                      setAmount(f.portionGrams ? '1' : '100');
                    }}
                  >
                    <span className="main">
                      <span className="title">{f.name}</span>
                      <span className="meta">
                        100 {f.unit}: {fmtNum(f.kcal, 0)} kcal
                        {f.portionGrams ? ` · ${f.portionLabel} (${fmtNum(f.portionGrams, 0)} ${f.unit}) ≈ ${fmtNum((f.kcal * f.portionGrams) / 100, 0)} kcal` : ''}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="muted small">Tabela TACO (Unicamp) e USDA: valores aproximados.</p>
          </>
        ) : (
          <>
            <p>
              <strong>{picked.name}</strong>
            </p>
            <div className="form-grid">
              <label className="field">
                <span>Quantidade</span>
                <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
              </label>
              <label className="field">
                <span>Medida</span>
                <select value={byPortion ? 'porcao' : 'g'} onChange={(e) => setByPortion(e.target.value === 'porcao')}>
                  {picked.portionGrams && (
                    <option value="porcao">
                      {picked.portionLabel} ({fmtNum(picked.portionGrams, 0)} {picked.unit})
                    </option>
                  )}
                  <option value="g">{picked.unit}</option>
                </select>
              </label>
            </div>
            <p className="target">{preview ? `${fmtNum(grams, 0)} ${picked.unit}: ${nutrientsLine(preview)}` : 'Digite a quantidade.'}</p>
            <label className="check">
              <input type="checkbox" checked={asFavorite} onChange={(e) => setAsFavorite(e.target.checked)} /> Salvar nos favoritos
            </label>
            <div className="btn-row">
              <button
                type="button"
                className="btn"
                disabled={!preview}
                onClick={() => preview && void add({ name: picked.name, quantity: Math.round(grams), unit: picked.unit, ...preview }, 'tabela')}
              >
                <Plus size={18} aria-hidden /> Adicionar
              </button>
              <button type="button" className="btn secondary" onClick={() => setPicked(undefined)}>
                Voltar à busca
              </button>
            </div>
          </>
        ))}

      {tab === 'favoritos' &&
        (!favorites?.length ? (
          <p className="muted">
            Nenhum favorito ainda. Ao adicionar um alimento, marque “Salvar nos favoritos” para registrá-lo de novo com um toque.
          </p>
        ) : (
          <ul className="list">
            {favorites.map((f) => (
              <li key={f.id} className="fav-row">
                <button type="button" className="list-item" onClick={() => void add(favoriteItem(f), 'favorito')}>
                  <span className="main">
                    <span className="title">
                      <Star size={14} aria-hidden /> {f.name}
                    </span>
                    <span className="meta">
                      {quantityText(f.quantity, f.unit)} · {nutrientsLine(f)}
                    </span>
                  </span>
                  <Plus size={18} className="muted" aria-hidden />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Tirar ${f.name} dos favoritos`}
                  onClick={() => confirm(`Tirar "${f.name}" dos favoritos?`) && void deleteFavorite(db, f.id)}
                >
                  <Trash2 size={18} />
                </button>
              </li>
            ))}
          </ul>
        ))}

      {tab === 'manual' && (
        <form
          className="form"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            const parsed = parseManual(manual);
            if (typeof parsed === 'string') return setError(parsed);
            void add(parsed, 'manual');
          }}
        >
          <ManualFields values={manual} onChange={(v) => (setManual(v), setError(''))} />
          <label className="check">
            <input type="checkbox" checked={asFavorite} onChange={(e) => setAsFavorite(e.target.checked)} /> Salvar nos favoritos
          </label>
          {error && <p className="error">{error}</p>}
          <button type="submit" className="btn">
            <Plus size={18} aria-hidden /> Adicionar
          </button>
        </form>
      )}
    </div>
  );
}

function favoriteItem(f: FoodFavorite): ParsedManual {
  const { name, quantity, unit, kcal, proteinG, carbsG, fatG, fiberG } = f;
  return { name, quantity, unit, kcal, proteinG, carbsG, fatG, ...(fiberG != null ? { fiberG } : {}) };
}

/* ——— Editar ——— */

export function EditFoodDialog({ entry, onClose }: { entry: FoodEntry | undefined; onClose: () => void }) {
  return (
    <Modal open={!!entry} onClose={onClose} title="Editar item">
      {entry && <EditFoodBody key={entry.id} entry={entry} onClose={onClose} />}
    </Modal>
  );
}

function EditFoodBody({ entry, onClose }: { entry: FoodEntry; onClose: () => void }) {
  const [values, setValues] = useState(manualFrom(entry));
  const [meal, setMeal] = useState(entry.meal);
  const [asFavorite, setAsFavorite] = useState(false);
  const [error, setError] = useState('');
  return (
    <form
      className="form"
      onSubmit={async (e) => {
        e.preventDefault();
        const parsed = parseManual(values);
        if (typeof parsed === 'string') return setError(parsed);
        const { fiberG: _old, ...rest } = entry;
        await saveFoodEntries(db, [{ ...rest, ...parsed, meal }]);
        if (asFavorite) await saveFavorite(db, { ...parsed, id: crypto.randomUUID(), profileId: entry.profileId, updatedAt: 0 });
        onClose();
      }}
    >
      <MealSelect value={meal} onChange={setMeal} />
      <ManualFields values={values} onChange={(v) => (setValues(v), setError(''))} />
      <p className="muted small">Ao mudar a quantidade, ajuste também as calorias e os macros.</p>
      <label className="check">
        <input type="checkbox" checked={asFavorite} onChange={(e) => setAsFavorite(e.target.checked)} /> Salvar nos favoritos
      </label>
      {error && <p className="error">{error}</p>}
      <div className="btn-row">
        <button type="submit" className="btn">
          Salvar
        </button>
        <button
          type="button"
          className="btn danger"
          onClick={async () => {
            if (!confirm(`Excluir "${entry.name}"?`)) return;
            await deleteFoodEntry(db, entry.id);
            onClose();
          }}
        >
          <Trash2 size={16} aria-hidden /> Excluir
        </button>
      </div>
    </form>
  );
}

/* ——— Repetir uma refeição de outro dia ——— */

export function RepeatMealDialog({ open, onClose, date, profileId, defaultFrom }: { open: boolean; onClose: () => void; date: string; profileId: string; defaultFrom: string }) {
  return (
    <Modal open={open} onClose={onClose} title={`Repetir uma refeição em ${formatDate(date)}`}>
      {open && <RepeatBody onClose={onClose} date={date} profileId={profileId} defaultFrom={defaultFrom} />}
    </Modal>
  );
}

function RepeatBody({ onClose, date, profileId, defaultFrom }: { onClose: () => void; date: string; profileId: string; defaultFrom: string }) {
  const { notify } = useToasts();
  const all = useFoodEntries();
  const [from, setFrom] = useState(defaultFrom);
  const dayItems = useMemo(() => (all ? entriesOn(all, from) : []), [all, from]);
  const meals = MEAL_ORDER.filter((m) => dayItems.some((e) => e.meal === m));
  const [fromMeal, setFromMeal] = useState<Meal | undefined>();
  const source = fromMeal && meals.includes(fromMeal) ? fromMeal : meals[0];
  const [toMeal, setToMeal] = useState<Meal | undefined>();
  const target = toMeal ?? source ?? 'outro';
  const items = dayItems.filter((e) => e.meal === source);

  return (
    <div className="form">
      <label className="field">
        <span>Do dia</span>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
      </label>
      {!meals.length ? (
        <p className="muted">Nada registrado nesse dia.</p>
      ) : (
        <>
          <MealSelectFrom meals={meals} value={source!} onChange={setFromMeal} />
          <ul className="list">
            {items.map((e) => (
              <li key={e.id} className="list-item static">
                <span className="main">
                  <span className="title">{e.name}</span>
                  <span className="meta">
                    {quantityText(e.quantity, e.unit)} · {fmtNum(e.kcal, 0)} kcal
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <MealSelect value={target} onChange={setToMeal} label="Copiar para" />
          <button
            type="button"
            className="btn"
            onClick={async () => {
              await saveFoodEntries(
                db,
                items.map((e) => {
                  const { id: _id, ...rest } = e;
                  return { ...rest, id: crypto.randomUUID(), profileId, date, meal: target, source: 'repetido' as const };
                }),
              );
              notify({ title: `${items.length} ${items.length === 1 ? 'item copiado' : 'itens copiados'}`, body: MEAL_LABELS[target] });
              onClose();
            }}
          >
            Copiar {items.length} {items.length === 1 ? 'item' : 'itens'}
          </button>
        </>
      )}
    </div>
  );
}

function MealSelectFrom({ meals, value, onChange }: { meals: Meal[]; value: Meal; onChange: (m: Meal) => void }) {
  return (
    <label className="field">
      <span>Refeição</span>
      <select value={value} onChange={(e) => onChange(e.target.value as Meal)}>
        {meals.map((m) => (
          <option key={m} value={m}>
            {MEAL_LABELS[m]}
          </option>
        ))}
      </select>
    </label>
  );
}
