export type Equipment = 'halteres' | 'banco' | 'elastico' | 'barra';

export type Category = 'aquecimento' | 'fascite' | 'biceps' | 'triceps' | 'ombros' | 'antebraco' | 'alongamento' | 'prf';

/** Blocos do treino, nesta ordem. */
export type Phase = 'aquecimento' | 'fascite' | 'prf' | 'bracos' | 'alongamento';

export type Side = 'esquerdo' | 'direito';

/**
 * Tipo de treino: completo (aquecimento, fascite, braços e alongamento), só
 * braços (aquecimento curto e braços) ou treino para a prova (TAF) da PRF.
 */
export type Focus = 'completo' | 'bracos' | 'prf';

/** Índices da prova da PRF: masculinos ou femininos (a barra fixa muda). */
export type PrfGroup = 'masc' | 'fem';

export type FootSide = 'ambos' | Side;

interface BaseExercise {
  id: string;
  name: string;
  category: Category;
  /** Equipamentos exigidos (todos); sem valor = feito em casa sem equipamento. */
  equipment?: Equipment[];
  /** Alternativa caseira: só entra no treino de quem não tem este equipamento. */
  replaces?: Equipment;
  /** Objetos comuns usados (cadeira, toalha...), só para exibir. */
  needs?: string;
  steps: string[];
  tip?: string;
  caution?: string;
  /** Feito sentado ou deitado (poupa o pé). */
  seated?: boolean;
  /** Feito de um lado de cada vez. */
  perSide?: boolean;
  /** Descanso entre séries; sem valor = descanso padrão dos ajustes (ou nenhum, nos exercícios por tempo). */
  restSec?: number;
  /** O que buscar no YouTube para ver o exercício; sem valor = o nome do exercício. */
  video?: string;
  /** Como contar as séries na prescrição, ex.: "tiros" → "6 tiros". */
  countLabel?: string;
  /** Nome do descanso entre as séries, ex.: "Trote leve" (sem valor = "Descanso"). */
  restLabel?: string;
  /** Índice mínimo na prova (TAF) da PRF, para mostrar junto do exercício. */
  taf?: { masc?: string; fem?: string };
  /** Só entra no treino da PRF de quem escolheu estes índices. */
  group?: PrfGroup;
}

/** Exercício por tempo (aquecimento, alongamentos, isometrias). */
export interface TimedExercise extends BaseExercise {
  kind: 'tempo';
  seconds: number;
  sets?: number;
  /**
   * Cronômetro: o relógio conta para cima e "Parar" registra o tempo feito
   * (ex.: o tempo de cada tiro do shuttle run). `seconds` é o limite.
   */
  stopwatch?: boolean;
  /** Qual tempo é o melhor no histórico: o menor (corrida) ou o maior (suspensão). */
  best?: 'min' | 'max';
}

/** Exercício por repetições, em séries. */
export interface RepsExercise extends BaseExercise {
  kind: 'reps';
  sets: number;
  reps: [min: number, max: number];
  /** Segundos estimados por repetição (para calcular a duração). */
  secPerRep?: number;
  /** Registra a carga (kg). */
  load?: boolean;
  /** Começa sem carga extra (o peso entra depois, como progressão). */
  bodyweightFirst?: boolean;
  /** Cadência recomendada, ex.: "3 s subindo · 2 s parado · 3 s descendo". */
  tempo?: string;
  /** Série com tempo fixo (s): o app conta o tempo e depois registra quantas repetições (ou a distância) saíram. */
  timeCap?: number;
  /** Registra a distância (m) de cada série em vez das repetições (saltos, corrida). */
  logDistance?: boolean;
  /** Passo do campo de distância, em metros. */
  distanceStep?: number;
  /** Registra os segundos de cada série (ex.: suspensão na barra); o app conta o tempo em voz alta. */
  logSeconds?: boolean;
  /** Séries quase até a falha: a meta é o máximo, não uma faixa de repetições. */
  toFailure?: boolean;
}

export type Exercise = TimedExercise | RepsExercise;

/** PIN guardado só como hash (PBKDF2-SHA-256 com sal). */
export interface PinHash {
  salt: string;
  hash: string;
  iterations: number;
}

/** Perfil de uma pessoa que usa o app. Cada perfil tem seus ajustes e treinos. */
export interface Profile {
  id: string;
  name: string;
  pin: PinHash;
  createdAt: string;
  updatedAt: number;
  /** Excluído (mantido para propagar a exclusão aos outros aparelhos). */
  deleted?: boolean;
}

export interface Settings {
  /** Id do perfil dono destes ajustes. */
  id: string;
  /** Equipamentos disponíveis (sem equipamento está sempre disponível). */
  equipment: Equipment[];
  /** Duração planejada do treino (o limite é sempre 60 min). */
  durationMin: 30 | 45 | 60;
  /** Tipo de treino; sem valor = completo (ajustes antigos). */
  focus?: Focus;
  /** Índices usados no treino da PRF; sem valor = masculinos. */
  prfGroup?: PrfGroup;
  /** Descanso entre séries dos exercícios de braço. */
  restSec: number;
  /** Inclui o bloco de fascite plantar. */
  fasciitis: boolean;
  footSide: FootSide;
  weeklyGoal: number;
  voice: boolean;
  sound: boolean;
  /** Já passou pela configuração inicial. */
  configured: boolean;
  updatedAt: number;
}

export interface SetLog {
  reps?: number;
  load?: number;
  seconds?: number;
  /** Distância (m): salto ou corrida. */
  meters?: number;
}

export interface SessionEntry {
  exerciseId: string;
  phase: Phase;
  sets: SetLog[];
  /** Séries previstas no plano daquele dia (o treino de 30 min tem menos; sem valor = as do catálogo). */
  planned?: number;
}

export type EndReason = 'concluido' | 'limite' | 'encerrado';

export interface SessionRecord {
  id: string;
  /** Perfil que fez o treino (só falta em dados antigos, antes dos perfis). */
  profileId?: string;
  startedAt: string;
  endedAt: string;
  /** Tempo de treino, sem as pausas. */
  activeSec: number;
  plannedMin: number;
  endedBy: EndReason;
  entries: SessionEntry[];
  /** Dor no calcanhar/sola do pé (0 a 10). */
  footPain?: number;
  notes?: string;
  updatedAt: number;
  /** Excluído (mantido para propagar a exclusão aos outros aparelhos). */
  deleted?: boolean;
}

export interface PlanItem {
  exerciseId: string;
  phase: Phase;
  sets: number;
  /** Segundos por série (exercícios por tempo). */
  seconds?: number;
  /** Faixa de repetições (exercícios por repetições). */
  reps?: [number, number];
  restSec: number;
  /** Lados a fazer, quando o exercício é de um lado de cada vez. */
  sides?: Side[];
  /**
   * Bi-set: dois itens seguidos com o mesmo número são feitos alternando as
   * séries (série 1 de um, série 1 do outro, descanso, série 2...).
   */
  superset?: number;
  target?: Target;
  /** Tempo estimado do item (num bi-set, o descanso entra no primeiro item). */
  estSec: number;
}

export interface Target {
  reps?: number;
  load?: number;
  /** Melhor distância da última vez (salto, corrida), para já vir preenchida. */
  meters?: number;
  /** Melhor tempo da última vez (suspensão), para já vir preenchido. */
  seconds?: number;
  note: string;
}

export interface Plan {
  durationMin: number;
  focus?: Focus;
  items: PlanItem[];
  totalSec: number;
}

/* ——— Corpo: medidas e alimentação ——— */

export type Sex = 'masculino' | 'feminino';

/** Nível de atividade, para estimar o gasto diário (Mifflin-St Jeor × fator). */
export type ActivityLevel = 'sedentario' | 'leve' | 'moderado' | 'alto' | 'muito-alto';

/** Campo de medida criado pela pessoa (ex.: "Cintura alta", cm). */
export interface CustomMeasureField {
  /** Chave usada nas medições: "custom:<uuid>". */
  id: string;
  name: string;
  unit: string;
}

/** Metas diárias de alimentação (digitadas pela pessoa). */
export interface FoodGoals {
  kcal?: number;
  proteinG?: number;
  carbsG?: number;
  fatG?: number;
  fiberG?: number;
}

/**
 * Ajustes do corpo e da alimentação de um perfil (o id é o do perfil).
 * Ficam no arquivo treino-corpo.json da gist, separados dos ajustes do treino,
 * para que um aparelho com a versão antiga do app não os apague.
 */
export interface BodySettings {
  id: string;
  heightCm?: number;
  /** Só para as fórmulas de estimativa. */
  sex?: Sex;
  /** AAAA-MM-DD (a idade entra na estimativa do gasto diário). */
  birthDate?: string;
  activity?: ActivityLevel;
  /** Campos de medida escondidos na tela "Nova medição" (os demais aparecem). */
  hiddenFields?: string[];
  /** Mostra o grupo "Dobras cutâneas" (adipômetro). */
  skinfolds?: boolean;
  customFields?: CustomMeasureField[];
  goals?: FoodGoals;
  updatedAt: number;
  deleted?: boolean;
}

/** Uma medição: os valores do dia (só os campos preenchidos). */
export interface MeasureRecord {
  id: string;
  profileId: string;
  /** AAAA-MM-DD no fuso do aparelho. */
  date: string;
  /** Valor de cada campo (kg, cm ou mm, conforme o campo). */
  values: Record<string, number>;
  notes?: string;
  updatedAt: number;
  deleted?: boolean;
}

export type Meal = 'cafe' | 'almoco' | 'lanche' | 'jantar' | 'ceia' | 'outro';

export type FoodUnit = 'g' | 'ml' | 'unidade' | 'fatia' | 'colher' | 'xicara';

/** Origem de um item da alimentação. */
export type FoodSource = 'manual' | 'tabela' | 'favorito' | 'repetido';

/** Valores nutricionais de um item (total da quantidade). */
export interface Nutrients {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG?: number;
}

/** Um item comido num dia e numa refeição. */
export interface FoodEntry extends Nutrients {
  id: string;
  profileId: string;
  /** AAAA-MM-DD no fuso do aparelho. */
  date: string;
  meal: Meal;
  name: string;
  quantity: number;
  unit: FoodUnit;
  source: FoodSource;
  updatedAt: number;
  deleted?: boolean;
}

/** Item salvo para registrar de novo com um toque. */
export interface FoodFavorite extends Nutrients {
  id: string;
  profileId: string;
  name: string;
  quantity: number;
  unit: FoodUnit;
  updatedAt: number;
  deleted?: boolean;
}
