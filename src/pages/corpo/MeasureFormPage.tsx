import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { PageHeader } from '../../components/PageHeader';
import { useToasts } from '../../components/Toasts';
import { MEASURE_GROUP_LABELS, MEASURE_TIPS, measureField, outOfRange, visibleFields, type MeasureField, type MeasureGroup } from '../../data/measures';
import { db, deleteMeasure, saveMeasure } from '../../db';
import { useBodySettings, useMeasures, useProfile } from '../../hooks/data';
import { fmtInput, fmtNum, parseDecimal } from '../../lib/body';
import { formatDate, isDateKey, todayKey } from '../../lib/dates';
import type { MeasureRecord } from '../../types';

const GROUP_ORDER: MeasureGroup[] = ['peso', 'tronco', 'bracos', 'pernas', 'dobras', 'outras'];

/** Último valor de cada campo antes da data (sem contar a medição em edição). */
function lastValues(records: MeasureRecord[], date: string, exceptId?: string): Map<string, { value: number; date: string }> {
  const out = new Map<string, { value: number; date: string }>();
  for (const r of records) {
    if (r.id === exceptId || r.date > date) continue;
    for (const [k, v] of Object.entries(r.values)) out.set(k, { value: v, date: r.date });
  }
  return out;
}

function FieldInput({
  field,
  value,
  onChange,
  last,
}: {
  field: MeasureField;
  value: string;
  onChange: (v: string) => void;
  last?: { value: number; date: string };
}) {
  const parsed = parseDecimal(value);
  const invalid = value.trim() !== '' && parsed == null;
  const odd = parsed != null && outOfRange(field, parsed);
  const id = `m-${field.key}`;
  return (
    <div className="measure-field">
      <div className="field">
        <label htmlFor={id} className="field-label">
          {field.label}
        </label>
        <div className="input-suffix">
          <input id={id} inputMode="decimal" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />
          <em aria-hidden>{field.unit}</em>
        </div>
      </div>
      {last && (
        <span className="hint">
          Última: {fmtNum(last.value)} {field.unit} em {formatDate(last.date)}
        </span>
      )}
      {invalid && <span className="hint warn">Digite só o número (ex.: 38,5).</span>}
      {odd && field.range && (
        <span className="hint warn">
          <AlertTriangle size={14} aria-hidden /> Confira: é diferente do comum para {field.label.toLowerCase()} ({fmtNum(field.range[0])} a{' '}
          {fmtNum(field.range[1])} {field.unit}). Dá para salvar assim mesmo.
        </span>
      )}
      <details className="how-measure">
        <summary>Como medir</summary>
        <p>{field.howTo}</p>
      </details>
    </div>
  );
}

/** Nova medição ou edição de uma medição (rota /corpo/medidas/:id). */
export function MeasureFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const profile = useProfile();
  const { notify } = useToasts();
  const records = useMeasures();
  const settings = useBodySettings();
  const editing = id ? records?.find((r) => r.id === id) : undefined;
  if (!records || !settings) return null;
  if (id && !editing) return <p className="muted">Esta medição não existe mais.</p>;
  return (
    <Form
      key={editing?.id ?? 'nova'}
      editing={editing}
      records={records}
      fields={fieldsFor(settings, editing)}
      onSave={async (record) => {
        await saveMeasure(db, { ...record, profileId: profile.id });
        notify({ title: editing ? 'Medição atualizada' : 'Medição salva' });
        navigate('/corpo/medidas');
      }}
      onDelete={
        editing &&
        (async () => {
          if (!confirm('Excluir esta medição? Ela some de todos os aparelhos sincronizados.')) return;
          await deleteMeasure(db, editing.id);
          navigate('/corpo/medidas');
        })
      }
    />
  );
}

/** Campos da tela: os visíveis e, na edição, também os escondidos que tenham valor (para não sumirem). */
function fieldsFor(settings: NonNullable<ReturnType<typeof useBodySettings>>, editing?: MeasureRecord): MeasureField[] {
  const visible = visibleFields(settings);
  const extra = Object.keys(editing?.values ?? {})
    .filter((k) => !visible.some((f) => f.key === k))
    .flatMap((k) => {
      const f = measureField(k, settings);
      return f ? [f] : [];
    });
  return [...visible, ...extra];
}

function Form({
  editing,
  records,
  fields,
  onSave,
  onDelete,
}: {
  editing?: MeasureRecord;
  records: MeasureRecord[];
  fields: MeasureField[];
  onSave: (record: MeasureRecord) => Promise<void>;
  onDelete?: () => Promise<void>;
}) {
  const [date, setDate] = useState(editing?.date ?? todayKey());
  const [texts, setTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(editing?.values ?? {}).map(([k, v]) => [k, fmtInput(v)])),
  );
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [error, setError] = useState('');
  const last = useMemo(() => lastValues(records, date, editing?.id), [records, date, editing?.id]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const values: Record<string, number> = {};
    for (const [k, t] of Object.entries(texts)) {
      if (!t.trim()) continue;
      const n = parseDecimal(t);
      if (n == null || n <= 0) {
        setError(`Confira o valor de ${fields.find((f) => f.key === k)?.label.toLowerCase() ?? k}.`);
        return;
      }
      values[k] = n;
    }
    if (!Object.keys(values).length) {
      setError('Preencha pelo menos uma medida.');
      return;
    }
    if (!isDateKey(date)) {
      setError('Escolha a data.');
      return;
    }
    await onSave({
      id: editing?.id ?? crypto.randomUUID(),
      profileId: editing?.profileId ?? '',
      date,
      values,
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      updatedAt: Date.now(),
    });
  };

  return (
    <>
      <PageHeader title={editing ? 'Editar medição' : 'Nova medição'} back="/corpo/medidas" />
      <form className="form measure-form" onSubmit={(e) => void submit(e)}>
        <label className="field">
          <span>Data</span>
          <input type="date" value={date} max={todayKey()} onChange={(e) => setDate(e.target.value)} required />
        </label>
        <details className="card tips">
          <summary>Dicas para medir</summary>
          <ul className="care-list">
            {MEASURE_TIPS.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </details>
        {GROUP_ORDER.map((g) => {
          const groupFields = fields.filter((f) => f.group === g);
          if (!groupFields.length) return null;
          return (
            <fieldset key={g} className="card">
              <legend>{MEASURE_GROUP_LABELS[g]}</legend>
              <div className="measure-grid">
                {groupFields.map((f) => (
                  <FieldInput
                    key={f.key}
                    field={f}
                    value={texts[f.key] ?? ''}
                    onChange={(v) => {
                      setError('');
                      setTexts((t) => ({ ...t, [f.key]: v }));
                    }}
                    last={last.get(f.key)}
                  />
                ))}
              </div>
            </fieldset>
          );
        })}
        <label className="field">
          <span>Observação (opcional)</span>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ex.: medi depois do treino; fita nova." />
        </label>
        {error && <p className="error">{error}</p>}
        <div className="btn-row">
          <button type="submit" className="btn">
            {editing ? 'Salvar alterações' : 'Salvar medição'}
          </button>
          {onDelete && (
            <button type="button" className="btn danger" onClick={() => void onDelete()}>
              <Trash2 size={16} aria-hidden /> Excluir
            </button>
          )}
        </div>
        <p className="muted small">Os campos que aparecem aqui se escolhem em Ajustes → Corpo e medidas.</p>
      </form>
    </>
  );
}
