import { Fragment, useState } from 'react';
import { AlertTriangle, ChevronRight, Footprints, Target } from 'lucide-react';
import { PageHeader } from '../components/PageHeader';
import { Modal } from '../components/Modal';
import { ExerciseInfo } from '../components/ExerciseInfo';
import { CATEGORY_LABELS, EXERCISES, PRF_ADVICE, byCategory, equipmentLabel } from '../data/exercises';
import { useSettings } from '../hooks/data';
import { duration, isAvailable } from '../lib/plan';
import type { Category, Exercise } from '../types';

const CATEGORIES = Object.keys(CATEGORY_LABELS) as Category[];

function prescription(ex: Exercise): string {
  const each = ex.perSide ? ' cada lado' : '';
  const sets = ex.kind === 'reps' ? ex.sets : (ex.sets ?? 1);
  if (ex.countLabel) return `${sets} ${ex.countLabel}${each}`;
  if (ex.kind === 'reps' && ex.timeCap) return sets > 1 ? `${sets} × ${duration(ex.timeCap)}` : duration(ex.timeCap);
  if (ex.kind === 'reps') {
    const [min, max] = ex.reps;
    return `${ex.sets} × ${min === max ? min : `${min}–${max}`}${each}`;
  }
  const time = duration(ex.seconds);
  return sets > 1 ? `${sets} × ${time}${each}` : `${time}${each}`;
}

/** Como é o treino da PRF e os índices mínimos do TAF de 2021. */
function PrfInfo() {
  return (
    <section className="card">
      <h2>
        <Target size={20} aria-hidden /> Prova da PRF (TAF)
      </h2>
      <p className="muted">
        Para treinar, escolha <strong>Prova da PRF</strong> na tela inicial. Cada treino tem 8 min de aquecimento (trote leve e
        mobilidade de ombros e quadril), os testes na ordem abaixo, a corrida (alternando, a cada treino, 12 min contínuos no
        ritmo da prova e 6 × 2 min forte com 1 min leve) e 5 min de volta à calma (caminhada e alongamento).
      </p>
      <ul className="care-list">
        <li>
          <strong>Barra fixa</strong> (mín. 3 flexões masc. / 10 s em suspensão fem.): 4 séries quase até a falha, 2 min de
          descanso; se ainda não sai, suba com impulso e desça devagar.
        </li>
        <li>
          <strong>Shuttle run</strong>, a corrida de ir e vir (masc. abaixo de 14 s): 6 tiros com troca de direção rápida, 1 min
          de descanso.
        </li>
        <li>
          <strong>Impulsão horizontal</strong> (mais de 2,00 m masc. / 1,60 m fem.): 5 saltos com os pés juntos, anotando o
          melhor, e 3 × 8 agachamentos com salto.
        </li>
        <li>
          <strong>Flexão abdominal</strong> (mín. 35 masc. / 28 fem. em 1 min): 3 séries de 1 min no ritmo da prova, 1 min de
          descanso.
        </li>
        <li>
          <strong>Corrida de 12 min</strong> (mín. 2.301 m masc. / 2.001 m fem.).
        </li>
      </ul>
      <div className="alert warning">
        <AlertTriangle className="alert-icon" size={18} aria-hidden />
        <div className="alert-body">
          <span>{PRF_ADVICE}</span>
          <span>
            Corrida, tiros e saltos têm impacto: com a fascite plantar, use tênis com amortecimento, prefira piso de pista, terra
            ou grama e diminua os tiros e os saltos se o calcanhar doer.
          </span>
        </div>
      </div>
      <p className="muted small">Índices mínimos do TAF de 2021. Confira sempre o edital do seu concurso.</p>
    </section>
  );
}

/** Cuidados gerais com a fascite plantar, além dos exercícios. */
function FasciitisCare() {
  return (
    <section className="card">
      <h2>
        <Footprints size={20} aria-hidden /> Cuidados com a fascite plantar
      </h2>
      <ul className="care-list">
        <li>Alongue a sola do pé e a panturrilha ao acordar, antes dos primeiros passos.</li>
        <li>Evite andar descalço em piso duro; prefira calçado com bom amortecimento e apoio do arco.</li>
        <li>
          Nos dias em que o calcanhar doer, faça os exercícios de salto do aquecimento na versão sem impacto (está no passo a
          passo de cada um) e use tênis com amortecimento.
        </li>
        <li>Gelo (garrafa congelada) por 10 a 15 min depois de um dia longo em pé.</li>
        <li>A melhora costuma levar semanas ou meses: registre a dor ao fim de cada treino para acompanhar.</li>
        <li>
          Procure um médico ou fisioterapeuta se a dor for forte, piorar, durar mais de 6 semanas ou vier com inchaço,
          formigamento ou febre.
        </li>
      </ul>
      <p className="muted small">Este app não substitui a orientação de um profissional de saúde.</p>
    </section>
  );
}

export function ExercisesPage() {
  const settings = useSettings();
  const [filter, setFilter] = useState<Category | 'todos'>('todos');
  const [open, setOpen] = useState<Exercise | null>(null);
  const shown = filter === 'todos' ? CATEGORIES : [filter];

  return (
    <>
      <PageHeader title="Exercícios" subtitle={`${EXERCISES.length} exercícios. Toque em um para ver como fazer.`} />
      <div className="chips" role="group" aria-label="Filtrar por grupo">
        <button type="button" className="chip" aria-pressed={filter === 'todos'} onClick={() => setFilter('todos')}>
          Todos
        </button>
        {CATEGORIES.map((c) => (
          <button key={c} type="button" className="chip" aria-pressed={filter === c} onClick={() => setFilter(c)}>
            {CATEGORY_LABELS[c]}
          </button>
        ))}
      </div>

      {(filter === 'todos' || filter === 'fascite') && <FasciitisCare />}

      {shown.map((cat) => (
        <Fragment key={cat}>
          {cat === 'prf' && <PrfInfo />}
          <section className="card">
            <h2>{CATEGORY_LABELS[cat]}</h2>
            <ul className="list">
              {byCategory(cat).map((ex) => {
                const off = settings && !isAvailable(ex, settings);
                return (
                  <li key={ex.id}>
                    <button type="button" className="list-item" onClick={() => setOpen(ex)}>
                      <span className="main">
                        <span className="title">{ex.name}</span>
                        <span className="meta">
                          {prescription(ex)}
                          {equipmentLabel(ex) ? ` · ${equipmentLabel(ex)}` : ''}
                          {off
                            ? ex.replaces
                              ? ' · alternativa para quem não tem halteres'
                              : ' · fora do seu treino (sem o equipamento)'
                            : ''}
                        </span>
                      </span>
                      <ChevronRight size={18} className="muted" aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </Fragment>
      ))}

      <Modal open={!!open} onClose={() => setOpen(null)} title={open?.name ?? ''}>
        {open && (
          <>
            <p className="muted">{prescription(open)}</p>
            <ExerciseInfo ex={open} />
          </>
        )}
      </Modal>
    </>
  );
}
