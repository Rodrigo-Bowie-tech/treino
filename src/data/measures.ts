import type { BodySettings } from '../types';

export type MeasureGroup = 'peso' | 'tronco' | 'bracos' | 'pernas' | 'dobras' | 'outras';

export const MEASURE_GROUP_LABELS: Record<MeasureGroup, string> = {
  peso: 'Peso',
  tronco: 'Tronco',
  bracos: 'Braços',
  pernas: 'Pernas',
  dobras: 'Dobras cutâneas (adipômetro, mm)',
  outras: 'Outras medidas',
};

/** Um campo da tela "Nova medição". */
export interface MeasureField {
  /** Chave do valor em MeasureRecord.values. */
  key: string;
  label: string;
  unit: string;
  group: MeasureGroup;
  /** Lado (D = direito, E = esquerdo) e a chave do par, para os gráficos com os dois lados. */
  side?: 'D' | 'E';
  pair?: string;
  /** Faixa plausível: fora dela, a tela avisa (sem bloquear). */
  range?: [number, number];
  /** Onde e como medir. */
  howTo: string;
  /** Faz parte do grupo de dobras (desligado por padrão). */
  skinfold?: boolean;
}

const TAPE = 'Fita justa na pele, sem apertar, e paralela ao chão.';

function pair(base: string, label: string, group: MeasureGroup, range: [number, number], howTo: string): MeasureField[] {
  return (['D', 'E'] as const).map((side) => ({
    key: `${base}${side}`,
    label: `${label} ${side === 'D' ? 'direito' : 'esquerdo'}`,
    unit: 'cm',
    group,
    side,
    pair: base,
    range,
    howTo,
  }));
}

function skinfold(key: string, label: string, howTo: string): MeasureField {
  return { key, label, unit: 'mm', group: 'dobras', range: [2, 70], howTo, skinfold: true };
}

/** Campos de medida, na ordem da tela. */
export const MEASURE_FIELDS: MeasureField[] = [
  {
    key: 'peso',
    label: 'Peso',
    unit: 'kg',
    group: 'peso',
    range: [25, 300],
    howTo: 'De manhã, em jejum, depois de ir ao banheiro, com pouca roupa e sempre na mesma balança.',
  },
  { key: 'pescoco', label: 'Pescoço', unit: 'cm', group: 'tronco', range: [20, 70], howTo: `Logo abaixo do pomo de adão, com a cabeça reta. ${TAPE}` },
  { key: 'ombros', label: 'Ombros', unit: 'cm', group: 'tronco', range: [70, 180], howTo: `Na parte mais larga dos ombros, com os braços soltos ao lado do corpo. ${TAPE}` },
  { key: 'peito', label: 'Peito / tórax', unit: 'cm', group: 'tronco', range: [60, 180], howTo: `Na altura dos mamilos, no fim de uma expiração normal. ${TAPE}` },
  { key: 'cintura', label: 'Cintura', unit: 'cm', group: 'tronco', range: [45, 180], howTo: `Na parte mais fina, entre a última costela e o osso do quadril, no fim de uma expiração normal. ${TAPE}` },
  { key: 'abdomen', label: 'Abdômen (umbigo)', unit: 'cm', group: 'tronco', range: [45, 190], howTo: `Na linha do umbigo, com a barriga relaxada, no fim de uma expiração normal. ${TAPE}` },
  { key: 'quadril', label: 'Quadril', unit: 'cm', group: 'tronco', range: [60, 190], howTo: `Na parte mais larga do bumbum, com os pés juntos. ${TAPE}` },
  ...pair('bracoRelaxado', 'Braço relaxado', 'bracos', [15, 65], `Braço solto ao lado do corpo, no meio entre o ombro e o cotovelo. ${TAPE}`),
  ...pair(
    'bracoContraido',
    'Braço contraído (bíceps)',
    'bracos',
    [15, 70],
    'Braço levantado na altura do ombro e cotovelo dobrado, com o bíceps contraído; na parte mais alta do bíceps. A fita mede o braço inteiro (bíceps e tríceps juntos).',
  ),
  ...pair('antebraco', 'Antebraço', 'bracos', [15, 50], `Na parte mais grossa, logo abaixo do cotovelo, com a mão aberta e relaxada. ${TAPE}`),
  { key: 'punho', label: 'Punho', unit: 'cm', group: 'bracos', range: [10, 25], howTo: `Logo acima do osso do punho (do lado do braço). ${TAPE}` },
  ...pair('coxa', 'Coxa', 'pernas', [30, 100], `Em pé, peso nas duas pernas, na parte mais grossa da coxa (logo abaixo do bumbum). ${TAPE}`),
  ...pair('panturrilha', 'Panturrilha', 'pernas', [20, 65], `Em pé, peso nas duas pernas, na parte mais grossa da panturrilha. ${TAPE}`),
  skinfold('dobraTriceps', 'Tríceps', 'Dobra vertical na parte de trás do braço, no meio entre o ombro e o cotovelo.'),
  skinfold('dobraPeitoral', 'Peitoral', 'Dobra diagonal entre a axila e o mamilo.'),
  skinfold('dobraSubescapular', 'Subescapular', 'Dobra diagonal logo abaixo da ponta da escápula.'),
  skinfold('dobraAxilarMedia', 'Axilar média', 'Dobra vertical na linha do meio da axila, na altura do osso do peito (esterno).'),
  skinfold('dobraSuprailiaca', 'Suprailíaca', 'Dobra diagonal logo acima do osso do quadril, na linha da axila.'),
  skinfold('dobraAbdominal', 'Abdominal', 'Dobra vertical 2 cm ao lado do umbigo.'),
  skinfold('dobraCoxa', 'Coxa', 'Dobra vertical na frente da coxa, no meio entre o quadril e o joelho.'),
];

/** Dicas que valem para todas as medidas. */
export const MEASURE_TIPS = [
  'Meça sempre no mesmo horário, de preferência de manhã e em jejum.',
  'Use sempre o mesmo lado quando a medida não tiver direito e esquerdo.',
  'Braço relaxado e contraído são medidas diferentes: não misture.',
  'Para dobras, use o adipômetro e faça 2 ou 3 medidas em cada ponto, anotando a média.',
];

const BY_KEY = new Map(MEASURE_FIELDS.map((f) => [f.key, f]));

/** Campo pela chave, inclusive os personalizados do perfil. */
export function measureField(key: string, settings?: BodySettings): MeasureField | undefined {
  const known = BY_KEY.get(key);
  if (known) return known;
  const custom = settings?.customFields?.find((c) => c.id === key);
  return custom && { key: custom.id, label: custom.name, unit: custom.unit, group: 'outras', howTo: 'Campo criado por você.' };
}

/** Campos que aparecem na tela "Nova medição", conforme os ajustes do perfil. */
export function visibleFields(settings: BodySettings): MeasureField[] {
  const hidden = new Set(settings.hiddenFields ?? []);
  const custom: MeasureField[] = (settings.customFields ?? []).map((c) => ({
    key: c.id,
    label: c.name,
    unit: c.unit,
    group: 'outras',
    howTo: 'Campo criado por você.',
  }));
  return [...MEASURE_FIELDS, ...custom].filter((f) => !hidden.has(f.key) && (!f.skinfold || settings.skinfolds));
}

/** Um valor fora da faixa plausível do campo (provável erro de digitação). */
export function outOfRange(field: MeasureField, value: number): boolean {
  return !!field.range && (value < field.range[0] || value > field.range[1]);
}
