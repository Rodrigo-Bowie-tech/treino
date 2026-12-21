import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { MEASURE_FIELDS, MEASURE_GROUP_LABELS, type MeasureGroup } from '../data/measures';
import { useEditableBodySettings } from '../hooks/data';
import { parseDecimal } from '../lib/body';
import { ACTIVITY_LEVELS } from '../lib/food';
import type { ActivityLevel, Sex } from '../types';

const GROUPS: MeasureGroup[] = ['peso', 'tronco', 'bracos', 'pernas', 'dobras'];

/** Ajustes da aba Corpo: dados para as estimativas e os campos da medição. */
export function BodySettingsCard() {
  const [settings, change] = useEditableBodySettings();
  const [heightText, setHeightText] = useState<string>();
  const [newName, setNewName] = useState('');
  const [newUnit, setNewUnit] = useState('cm');
  if (!settings) return null;

  const hidden = new Set(settings.hiddenFields ?? []);
  const toggleField = (key: string, show: boolean) => {
    const next = new Set(hidden);
    if (show) next.delete(key);
    else next.add(key);
    change({ hiddenFields: [...next] });
  };
  const commitHeight = () => {
    if (heightText == null) return;
    const h = parseDecimal(heightText);
    change({ heightCm: h && h >= 50 && h <= 250 ? h : undefined });
    setHeightText(undefined);
  };
  const addCustom = () => {
    const name = newName.trim();
    if (!name) return;
    change({ customFields: [...(settings.customFields ?? []), { id: `custom:${crypto.randomUUID()}`, name, unit: newUnit.trim() || 'cm' }] });
    setNewName('');
  };

  return (
    <section className="card">
      <h2>Corpo, medidas e alimentação</h2>
      <div className="form">
        <div className="form-grid">
          <label className="field">
            <span>Altura</span>
            <div className="input-suffix">
              <input
                inputMode="decimal"
                value={heightText ?? (settings.heightCm != null ? String(settings.heightCm).replace('.', ',') : '')}
                onChange={(e) => setHeightText(e.target.value)}
                onBlur={commitHeight}
                placeholder="ex.: 175"
              />
              <em>cm</em>
            </div>
          </label>
          <label className="field">
            <span>Sexo</span>
            <select value={settings.sex ?? ''} onChange={(e) => change({ sex: (e.target.value || undefined) as Sex | undefined })}>
              <option value="">Não informar</option>
              <option value="masculino">Masculino</option>
              <option value="feminino">Feminino</option>
            </select>
          </label>
        </div>
        <div className="form-grid">
          <label className="field">
            <span>Data de nascimento</span>
            <input type="date" value={settings.birthDate ?? ''} onChange={(e) => change({ birthDate: e.target.value || undefined })} />
          </label>
          <label className="field">
            <span>Nível de atividade</span>
            <select value={settings.activity ?? ''} onChange={(e) => change({ activity: (e.target.value || undefined) as ActivityLevel | undefined })}>
              <option value="">Não informar</option>
              {ACTIVITY_LEVELS.map((a) => (
                <option key={a.value} value={a.value}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="muted small">
          Servem só para as estimativas: altura e sexo para a % de gordura e o IMC; com a data de nascimento e o nível de atividade, também
          o gasto diário em Alimentação.
        </p>

        <fieldset>
          <legend>Campos da medição</legend>
          <label className="check">
            <input type="checkbox" checked={!!settings.skinfolds} onChange={(e) => change({ skinfolds: e.target.checked })} />
            Dobras cutâneas (adipômetro, mm)
          </label>
          {GROUPS.filter((g) => g !== 'dobras' || settings.skinfolds).map((g) => (
            <details key={g} className="field-group">
              <summary>{MEASURE_GROUP_LABELS[g]}</summary>
              <div className="check-list">
                {MEASURE_FIELDS.filter((f) => f.group === g).map((f) => (
                  <label key={f.key} className="check">
                    <input type="checkbox" checked={!hidden.has(f.key)} onChange={(e) => toggleField(f.key, e.target.checked)} />
                    {f.label}
                  </label>
                ))}
              </div>
            </details>
          ))}
        </fieldset>

        <fieldset>
          <legend>Campos personalizados</legend>
          {(settings.customFields ?? []).length > 0 && (
            <ul className="list">
              {(settings.customFields ?? []).map((c) => (
                <li key={c.id} className="list-item static">
                  <span className="main">
                    <span className="title">{c.name}</span>
                    <span className="meta">{c.unit}</span>
                  </span>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Excluir o campo ${c.name}`}
                    onClick={() => {
                      if (!confirm(`Excluir o campo "${c.name}"? As medições antigas guardam os valores, mas eles deixam de aparecer.`)) return;
                      change({ customFields: (settings.customFields ?? []).filter((x) => x.id !== c.id) });
                    }}
                  >
                    <Trash2 size={18} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="custom-field-row">
            <label className="field">
              <span>Nome</span>
              <input value={newName} maxLength={40} onChange={(e) => setNewName(e.target.value)} placeholder="ex.: Cintura alta" />
            </label>
            <label className="field unit">
              <span>Unidade</span>
              <input value={newUnit} maxLength={8} onChange={(e) => setNewUnit(e.target.value)} />
            </label>
            <button type="button" className="btn secondary" onClick={addCustom} disabled={!newName.trim()}>
              <Plus size={18} aria-hidden /> Adicionar
            </button>
          </div>
        </fieldset>
      </div>
    </section>
  );
}
