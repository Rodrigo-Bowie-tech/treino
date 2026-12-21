import type { FoodUnit } from '../types';

/**
 * Alimentos comuns no Brasil, para a busca manual (funciona sem internet).
 * Valores aproximados por 100 g (ou 100 ml), baseados na Tabela Brasileira de
 * Composição de Alimentos (TACO/Unicamp) e na USDA; mesma tabela do app Minha Saúde.
 * [nome, kcal, proteína g, carboidrato g, gordura g, porção caseira, gramas da porção]
 */
type Row = [string, number, number, number, number, string?, number?];

const ROWS: Row[] = [
  // Cereais, pães e massas
  ['Arroz branco cozido', 128, 2.5, 28.1, 0.2, 'colher de servir', 45],
  ['Arroz integral cozido', 124, 2.6, 25.8, 1.0, 'colher de servir', 45],
  ['Macarrão cozido', 158, 5.8, 30.9, 0.9, 'pegador', 110],
  ['Pão francês', 300, 8.0, 58.6, 3.1, 'unidade', 50],
  ['Pão de forma', 253, 12.0, 44.1, 2.7, 'fatia', 25],
  ['Pão de forma integral', 253, 9.4, 49.9, 3.7, 'fatia', 25],
  ['Pão de queijo', 363, 5.1, 34.2, 24.6, 'unidade média', 30],
  ['Tapioca (goma hidratada)', 240, 0, 60.0, 0, 'tapioca média', 60],
  ['Cuscuz de milho cozido', 113, 2.2, 25.3, 0.7, 'fatia', 100],
  ['Aveia em flocos', 394, 13.9, 66.6, 8.5, 'colher de sopa', 15],
  ['Granola', 420, 10.0, 65.0, 13.0, 'colher de sopa', 15],
  ['Farofa de mandioca', 406, 2.1, 80.3, 9.1, 'colher de sopa', 15],
  ['Farinha de mandioca', 361, 1.6, 87.9, 0.3, 'colher de sopa', 15],
  ['Biscoito cream cracker', 432, 10.1, 68.7, 14.4, 'unidade', 6],
  ['Biscoito recheado', 472, 6.4, 70.5, 19.6, 'unidade', 15],
  ['Bolo simples', 350, 5.5, 55.0, 12.0, 'fatia', 60],
  ['Pipoca (com óleo)', 448, 9.9, 70.3, 15.9, 'xícara', 10],
  // Tubérculos
  ['Batata inglesa cozida', 52, 1.2, 11.9, 0, 'unidade média', 130],
  ['Batata frita', 267, 5.0, 35.6, 13.1, 'porção pequena', 100],
  ['Batata doce cozida', 77, 0.6, 18.4, 0.1, 'unidade média', 150],
  ['Mandioca (aipim) cozida', 125, 0.6, 30.1, 0.3, 'pedaço', 80],
  ['Purê de batata', 90, 1.8, 13.0, 3.5, 'colher de servir', 60],
  // Leguminosas
  ['Feijão carioca cozido', 76, 4.8, 13.6, 0.5, 'concha', 86],
  ['Feijão preto cozido', 77, 4.5, 14.0, 0.5, 'concha', 86],
  ['Feijoada', 117, 8.7, 11.6, 6.5, 'concha', 150],
  ['Lentilha cozida', 93, 6.3, 16.3, 0.5, 'concha', 86],
  ['Grão-de-bico cozido', 164, 8.9, 27.4, 2.6, 'colher de sopa', 25],
  ['Tofu', 76, 8.1, 1.9, 4.8, 'fatia', 50],
  // Carnes, ovos e peixes
  ['Ovo cozido', 146, 13.3, 0.6, 9.5, 'unidade', 50],
  ['Ovo frito', 240, 15.6, 1.2, 18.6, 'unidade', 50],
  ['Omelete simples', 154, 10.6, 0.7, 11.7, 'unidade (2 ovos)', 120],
  ['Peito de frango grelhado', 159, 32.0, 0, 2.5, 'filé médio', 100],
  ['Coxa de frango assada', 215, 28.5, 0, 11.0, 'unidade', 90],
  ['Estrogonofe de frango', 157, 17.6, 3.0, 8.0, 'colher de servir', 60],
  ['Patinho grelhado', 219, 35.9, 0, 7.3, 'bife médio', 100],
  ['Alcatra grelhada', 241, 31.9, 0, 11.6, 'bife médio', 100],
  ['Picanha grelhada', 289, 26.4, 0, 19.5, 'fatia', 80],
  ['Carne moída refogada', 212, 26.7, 0, 10.9, 'colher de sopa', 30],
  ['Lombo de porco assado', 210, 35.7, 0, 6.4, 'fatia', 80],
  ['Linguiça toscana grelhada', 296, 23.2, 0, 22.0, 'gomo', 70],
  ['Presunto', 94, 14.3, 2.1, 2.7, 'fatia', 15],
  ['Peito de peru', 110, 18.0, 3.0, 3.0, 'fatia', 15],
  ['Tilápia grelhada', 128, 26.2, 0, 2.7, 'filé', 120],
  ['Salmão grelhado', 229, 23.9, 0, 14.0, 'posta', 120],
  ['Atum em conserva (água)', 116, 25.5, 0, 0.8, 'lata drenada', 120],
  ['Sardinha em conserva (óleo)', 285, 15.9, 0, 24.0, 'unidade', 25],
  ['Camarão cozido', 90, 19.0, 0, 1.0, 'porção', 100],
  // Laticínios
  ['Leite integral', 61, 2.9, 4.3, 3.2, 'copo (200 ml)', 200],
  ['Leite desnatado', 35, 3.4, 4.9, 0.2, 'copo (200 ml)', 200],
  ['Iogurte natural', 51, 4.1, 1.9, 3.0, 'pote', 170],
  ['Queijo muçarela', 330, 22.6, 3.0, 25.2, 'fatia', 20],
  ['Queijo minas frescal', 264, 17.4, 3.2, 20.2, 'fatia', 30],
  ['Queijo prato', 360, 22.7, 1.9, 29.1, 'fatia', 20],
  ['Requeijão cremoso', 257, 9.6, 2.4, 23.4, 'colher de sopa', 30],
  ['Manteiga', 726, 0.4, 0.1, 82.4, 'colher de chá', 5],
  ['Margarina', 596, 0, 0, 67.4, 'colher de chá', 5],
  ['Whey protein', 400, 80.0, 8.0, 6.0, 'scoop', 30],
  // Frutas
  ['Banana prata', 98, 1.3, 26.0, 0.1, 'unidade', 70],
  ['Banana nanica', 92, 1.4, 23.8, 0.1, 'unidade', 90],
  ['Maçã', 56, 0.3, 15.2, 0, 'unidade', 130],
  ['Laranja', 37, 1.0, 8.9, 0.1, 'unidade', 140],
  ['Mamão papaia', 40, 0.5, 10.4, 0.1, 'meia unidade', 150],
  ['Melancia', 33, 0.9, 8.1, 0, 'fatia', 200],
  ['Manga', 72, 0.4, 19.4, 0.3, 'unidade', 200],
  ['Abacaxi', 48, 0.9, 12.3, 0.1, 'fatia', 75],
  ['Uva', 53, 0.7, 13.6, 0.2, 'cacho pequeno', 100],
  ['Morango', 30, 0.9, 6.8, 0.3, 'unidade', 12],
  ['Abacate', 96, 1.2, 6.0, 8.4, 'colher de sopa', 30],
  ['Pera', 53, 0.6, 14.0, 0.1, 'unidade', 130],
  ['Kiwi', 51, 1.3, 11.5, 0.6, 'unidade', 75],
  ['Goiaba', 54, 1.1, 13.0, 0.4, 'unidade', 170],
  ['Açaí (polpa sem açúcar)', 58, 0.8, 6.2, 3.9, 'pacote', 100],
  // Verduras e legumes
  ['Alface', 11, 1.3, 1.7, 0.2, 'folha', 10],
  ['Tomate', 15, 1.1, 3.1, 0.2, 'unidade', 100],
  ['Cenoura crua', 34, 1.3, 7.7, 0.2, 'colher de sopa ralada', 12],
  ['Brócolis cozido', 25, 2.1, 4.4, 0.5, 'ramo', 20],
  ['Abobrinha cozida', 15, 1.1, 3.0, 0.2, 'colher de sopa', 30],
  ['Pepino', 10, 0.9, 2.0, 0, 'fatia', 10],
  ['Chuchu cozido', 19, 0.4, 4.8, 0, 'colher de sopa', 25],
  ['Couve refogada', 90, 1.7, 8.7, 6.6, 'colher de sopa', 20],
  ['Beterraba cozida', 32, 1.3, 7.2, 0.1, 'colher de sopa', 30],
  ['Abóbora cozida', 48, 1.4, 10.8, 0.7, 'colher de sopa', 30],
  ['Repolho cru', 17, 0.9, 3.9, 0.1, 'colher de sopa', 10],
  ['Cebola', 39, 1.7, 8.9, 0.1, 'colher de sopa', 15],
  ['Espinafre refogado', 67, 2.7, 4.2, 5.4, 'colher de sopa', 25],
  // Oleaginosas e gorduras
  ['Castanha-do-pará', 643, 14.5, 15.1, 63.5, 'unidade', 4],
  ['Castanha de caju', 570, 18.5, 29.1, 46.3, 'unidade', 2.5],
  ['Amendoim torrado', 606, 22.5, 18.7, 54.0, 'colher de sopa', 17],
  ['Pasta de amendoim', 588, 25.0, 20.0, 50.0, 'colher de sopa', 15],
  ['Nozes', 620, 14.0, 18.4, 59.4, 'unidade', 5],
  ['Azeite de oliva', 884, 0, 0, 100, 'colher de sopa', 13],
  ['Óleo de soja', 884, 0, 0, 100, 'colher de sopa', 13],
  // Açúcares e doces
  ['Açúcar', 387, 0, 99.5, 0, 'colher de chá', 5],
  ['Mel', 309, 0, 84.0, 0, 'colher de sopa', 20],
  ['Chocolate ao leite', 540, 7.2, 59.6, 30.3, 'quadradinho', 5],
  ['Brigadeiro', 400, 4.0, 60.0, 16.0, 'unidade', 20],
  ['Sorvete de creme', 200, 3.5, 24.0, 10.0, 'bola', 60],
  // Lanches e pratos prontos
  ['Pizza de muçarela', 266, 11.4, 33.0, 9.7, 'fatia', 110],
  ['Hambúrguer (sanduíche)', 257, 13.0, 30.0, 9.5, 'unidade', 180],
  ['Coxinha', 283, 9.0, 32.0, 13.0, 'unidade', 80],
  ['Pastel de carne (frito)', 320, 10.0, 30.0, 18.0, 'unidade', 90],
  ['Esfirra de carne', 270, 11.0, 38.0, 8.0, 'unidade', 70],
  ['Lasanha à bolonhesa', 160, 9.0, 13.0, 8.0, 'pedaço', 250],
  ['Sopa de legumes', 40, 1.5, 6.5, 1.0, 'prato fundo', 300],
  // Bebidas
  ['Café sem açúcar', 9, 0.7, 1.5, 0.1, 'xícara (50 ml)', 50],
  ['Suco de laranja natural', 36, 0.7, 8.2, 0.1, 'copo (200 ml)', 200],
  ['Refrigerante', 42, 0, 10.6, 0, 'lata (350 ml)', 350],
  ['Refrigerante zero', 1, 0, 0, 0, 'lata (350 ml)', 350],
  ['Água de coco', 22, 0, 5.3, 0, 'copo (200 ml)', 200],
  ['Cerveja', 41, 0.3, 3.3, 0, 'lata (350 ml)', 350],
  ['Vinho tinto', 85, 0.1, 2.6, 0, 'taça (150 ml)', 150],
];

/** Um alimento da tabela: valores por 100 g (ou 100 ml) e a porção caseira. */
export interface TableFood {
  name: string;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  portionLabel?: string;
  portionGrams?: number;
  /** Bebidas: a quantidade é em ml. */
  unit: Extract<FoodUnit, 'g' | 'ml'>;
}

export const FOODS: TableFood[] = ROWS.map(([name, kcal, proteinG, carbsG, fatG, portionLabel, portionGrams]) => ({
  name,
  kcal,
  proteinG,
  carbsG,
  fatG,
  portionLabel,
  portionGrams,
  unit: portionLabel?.includes('ml') ? 'ml' : 'g',
}));
