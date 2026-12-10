// Silhueta: as composições de cada cenário, sem React (09/12/2026). Cada cenário
// tem 3 composições (ângulo, horizonte e elementos diferentes); aqui fica onde a
// pessoa está em cada uma e as linhas de chão de cada camada (perto da pessoa, meio
// e longe), para os elementos da Silhueta (elementos.ts) pisarem no chão certo. A
// Paisagem desenha a pessoa com estes números (uma fonte só) e o conferir calcula
// com eles onde cada elemento cai na tela.
//
// As linhas de chão são cópias dos pontos que a Paisagem usa nos morros, rochedos
// e muralhas: MUDOU O DESENHO NA PAISAGEM, MUDE AQUI (o composicoes.test.ts confere
// que o chão da pessoa passa a ±15 px dos pés dela).

import type { CenarioDaSilhueta } from "./schema.ts";

export type P = [number, number];

/** A pessoa da composição: pés em (x, y) no desenho de 1080 × 1920 */
export type PessoaDaComposicao = { x: number; y: number; escala: number; virada?: 1 | -1; anda?: [number, number]; encolhe?: number };

export type Composicao = {
  pessoa: PessoaDaComposicao;
  /**
   * As linhas de chão (x crescente, de -200 a 1290): `pessoa` é o chão em que a
   * pessoa pisa (sem ele, plano na altura dos pés dela), `meio` e `longe` o alto
   * das camadas de trás.
   */
  chao: { pessoa?: P[]; meio: P[]; longe: P[] };
};

/** Quantas composições cada cenário tem */
export const VARIACOES: Record<CenarioDaSilhueta, number> = { calvario: 3, estrada: 3, mar: 3, monte: 3, deserto: 3, "cidade-antiga": 3, jardim: 3 };

/** A altura de uma linha (reta entre os pontos) num x: para pôr cruz, árvore, gente e elemento em cima do morro */
export function chaoNo(p: ReadonlyArray<P>, x: number) {
  for (let i = 0; i < p.length - 1; i++) {
    if (x >= p[i][0] && x <= p[i + 1][0]) {
      const f = (x - p[i][0]) / (p[i + 1][0] - p[i][0] || 1);
      return p[i][1] + (p[i + 1][1] - p[i][1]) * f;
    }
  }
  return p[p.length - 1][1];
}

/** Uma linha reta de chão, de um lado ao outro da tela */
const plano = (y: number): P[] => [
  [-200, y],
  [1290, y],
];

// O índice de cada lista é a composição (variação 0, 1 e 2), como no desenharCenario da Paisagem
export const COMPOSICOES: Record<CenarioDaSilhueta, Composicao[]> = {
  calvario: [
    // O monte com as três cruzes no meio (Paisagem: monte, morro do longe)
    {
      pessoa: { x: 300, y: 1156, escala: 0.8, virada: 1 },
      chao: {
        pessoa: [[-200, 1290], [80, 1260], [300, 1150], [440, 1040], [540, 1012], [640, 1040], [790, 1150], [1000, 1250], [1290, 1290]],
        meio: [[-200, 1290], [80, 1260], [300, 1150], [440, 1040], [540, 1012], [640, 1040], [790, 1150], [1000, 1250], [1290, 1290]],
        longe: [[-200, 1150], [140, 1130], [420, 1150], [700, 1120], [1000, 1140], [1290, 1126]],
      },
    },
    // De baixo: a encosta das cruzes grandes
    {
      pessoa: { x: 200, y: 1206, escala: 1, virada: 1 },
      chao: {
        pessoa: [[-200, 1250], [150, 1215], [420, 1130], [620, 1040], [780, 1000], [900, 1010], [1290, 1070]],
        meio: [[-200, 1250], [150, 1215], [420, 1130], [620, 1040], [780, 1000], [900, 1010], [1290, 1070]],
        longe: [[-200, 1170], [200, 1150], [500, 1170], [1290, 1150]],
      },
    },
    // De longe: a muralha à esquerda (o alto dela) e, à direita, o pé do monte das cruzes
    {
      pessoa: { x: 560, y: 1262, escala: 0.75, virada: 1, anda: [60, -40], encolhe: 0.2 },
      chao: {
        meio: [[-200, 1124], [420, 1124], [440, 1190], [1290, 1195]],
        longe: [[-200, 1180], [300, 1160], [700, 1185], [1290, 1165]],
      },
    },
  ],
  estrada: [
    // A estrada em curva entre os morros e os ciprestes
    {
      pessoa: { x: 500, y: 1262, escala: 0.82, virada: 1, anda: [30, -60], encolhe: 0.25 },
      chao: {
        meio: [[-220, 1010], [40, 1030], [250, 1100], [430, 1150], [560, 1170], [700, 1130], [880, 1070], [1080, 1030], [1300, 1020]],
        longe: [[-200, 1130], [200, 1100], [540, 1140], [860, 1090], [1290, 1120]],
      },
    },
    // A estrada reta até a cidade, entre pedras (os dois rochedos emendados)
    {
      pessoa: { x: 556, y: 1262, escala: 0.95, virada: 1, anda: [-10, -48], encolhe: 0.35 },
      chao: {
        meio: [[-200, 1080], [20, 1060], [120, 1110], [260, 1150], [420, 1180], [440, 1186], [650, 1186], [700, 1170], [860, 1120], [980, 1060], [1100, 1040], [1290, 1070]],
        longe: [[-200, 1160], [300, 1150], [700, 1160], [1290, 1150]],
      },
    },
    // O caminho entre paredões de rocha (o vão do meio emendado em 1160)
    {
      pessoa: { x: 560, y: 1196, escala: 0.62, virada: 1 },
      chao: {
        meio: [[-200, 820], [40, 800], [120, 880], [210, 900], [260, 1000], [330, 1040], [400, 1120], [470, 1160], [620, 1160], [700, 1110], [760, 1020], [840, 990], [900, 900], [980, 870], [1060, 780], [1290, 760]],
        longe: [[-200, 1080], [300, 1040], [540, 1070], [800, 1030], [1290, 1060]],
      },
    },
  ],
  mar: [
    // A pessoa na pedra da praia; o mar no meio; os morros do longe emendados pelo horizonte
    {
      pessoa: { x: 860, y: 1190, escala: 0.95, virada: -1 },
      chao: {
        pessoa: [[-200, 1340], [710, 1340], [760, 1220], [860, 1188], [960, 1215], [1010, 1340], [1290, 1340]],
        meio: plano(1170),
        longe: [[-220, 1080], [-40, 1030], [130, 1070], [300, 1100], [460, 1132], [520, 1138], [760, 1138], [880, 1106], [1020, 1080], [1290, 1100]],
      },
    },
    // O penhasco à esquerda, o mar aberto
    {
      pessoa: { x: 250, y: 932, escala: 1.05, virada: 1 },
      chao: {
        pessoa: [[-200, 930], [120, 925], [260, 936], [320, 960], [360, 1040], [420, 1160], [520, 1290], [600, 1310], [1290, 1320]],
        meio: plano(1175),
        longe: [[-200, 1150], [700, 1150], [860, 1126], [1000, 1110], [1290, 1130]],
      },
    },
    // A praia com o barco grande puxado na areia
    {
      pessoa: { x: 470, y: 1246, escala: 1, virada: 1 },
      chao: {
        pessoa: [[-200, 1250], [300, 1236], [700, 1262], [1290, 1244]],
        meio: plano(1100),
        longe: [[-200, 1050], [80, 1010], [300, 1040], [520, 1062], [1290, 1062]],
      },
    },
  ],
  monte: [
    // A montanha grande e a pessoa na rocha à direita
    {
      pessoa: { x: 860, y: 1240, escala: 0.95, virada: -1 },
      chao: {
        pessoa: [[-200, 1300], [300, 1296], [600, 1300], [760, 1262], [860, 1236], [960, 1252], [1290, 1300]],
        meio: [[-220, 1150], [40, 1000], [200, 880], [330, 770], [410, 710], [500, 790], [620, 910], [760, 1060], [900, 1150], [1300, 1200]],
        longe: [[-200, 1020], [90, 920], [230, 980], [380, 900], [560, 1000], [760, 890], [930, 960], [1100, 900], [1290, 960]],
      },
    },
    // O cume perto: a pessoa no alto; a serra lá embaixo (o morro mais escuro faz o meio)
    {
      pessoa: { x: 430, y: 1034, escala: 1.15, virada: 1 },
      chao: {
        pessoa: [[-200, 1300], [60, 1220], [220, 1120], [340, 1050], [430, 1030], [520, 1052], [640, 1130], [800, 1220], [1000, 1270], [1290, 1300]],
        meio: [[-200, 1220], [300, 1190], [700, 1210], [1290, 1180]],
        longe: [[-200, 1150], [100, 1100], [260, 1140], [500, 1090], [720, 1130], [920, 1080], [1290, 1120]],
      },
    },
    // A serra de três picos
    {
      pessoa: { x: 430, y: 1232, escala: 0.95, virada: 1 },
      chao: {
        pessoa: [[-200, 1290], [250, 1250], [420, 1226], [600, 1250], [1290, 1296]],
        meio: [[-200, 1100], [60, 960], [180, 880], [300, 1000], [420, 940], [560, 780], [700, 930], [820, 880], [960, 980], [1100, 900], [1290, 1000]],
        longe: [[-200, 1080], [100, 1000], [240, 1060], [400, 990], [520, 1040], [700, 980], [880, 1050], [1060, 990], [1290, 1050]],
      },
    },
  ],
  deserto: [
    // As dunas e a palmeira grande na frente
    {
      pessoa: { x: 420, y: 1204, escala: 0.8, virada: 1, anda: [70, 0] },
      chao: {
        pessoa: [[-200, 1190], [100, 1160], [420, 1206], [700, 1170], [1000, 1140], [1290, 1180]],
        meio: [[-200, 1190], [100, 1160], [420, 1206], [700, 1170], [1000, 1140], [1290, 1180]],
        longe: [[-200, 1120], [180, 1090], [480, 1122], [760, 1080], [1060, 1110], [1290, 1090]],
      },
    },
    // As mesas de pedra: o alto da mesa à esquerda e a areia do meio
    {
      pessoa: { x: 560, y: 1208, escala: 0.8, virada: 1, anda: [80, 0] },
      chao: {
        pessoa: [[-200, 1240], [300, 1240], [600, 1200], [900, 1220], [1290, 1196]],
        meio: [[-200, 930], [-120, 930], [-60, 916], [180, 920], [220, 1000], [260, 1100], [330, 1200], [380, 1225], [600, 1200], [900, 1220], [1290, 1196]],
        longe: [[-200, 1160], [300, 1140], [700, 1160], [1290, 1146]],
      },
    },
    // O acampamento: tendas, palmeiras e o fogo
    {
      pessoa: { x: 760, y: 1262, escala: 0.9, virada: -1 },
      chao: {
        pessoa: [[-200, 1266], [400, 1256], [800, 1270], [1290, 1262]],
        meio: [[-200, 1230], [300, 1210], [700, 1230], [1290, 1214]],
        longe: [[-200, 1130], [200, 1100], [600, 1130], [1000, 1090], [1290, 1120]],
      },
    },
  ],
  "cidade-antiga": [
    // O portão aceso na muralha (o alto da muralha faz o meio)
    {
      pessoa: { x: 540, y: 1262, escala: 0.82, virada: -1 },
      chao: {
        meio: plano(1130),
        longe: [[-200, 1110], [300, 1090], [700, 1106], [1290, 1088]],
      },
    },
    // Os telhados: a pessoa no alto do terraço
    {
      pessoa: { x: 400, y: 1152, escala: 0.95, virada: 1 },
      chao: {
        pessoa: [[-200, 1240], [259, 1240], [260, 1150], [520, 1150], [521, 1240], [1290, 1240]],
        meio: plano(1236),
        longe: plano(1080),
      },
    },
    // A cidade no alto da colina, lá longe
    {
      pessoa: { x: 640, y: 1240, escala: 0.9, virada: -1 },
      chao: {
        pessoa: [[-200, 1260], [200, 1230], [500, 1250], [800, 1226], [1290, 1250]],
        meio: [[-200, 1260], [200, 1230], [500, 1250], [800, 1226], [1290, 1250]],
        longe: [[-200, 1200], [200, 1150], [400, 1080], [540, 1050], [700, 1080], [900, 1150], [1290, 1190]],
      },
    },
  ],
  jardim: [
    // As oliveiras e a cidade pequena ao fundo
    {
      pessoa: { x: 520, y: 1210, escala: 0.95, virada: 1 },
      chao: {
        pessoa: [[-200, 1230], [200, 1206], [600, 1224], [1000, 1200], [1290, 1220]],
        meio: [[-200, 1230], [200, 1206], [600, 1224], [1000, 1200], [1290, 1220]],
        longe: [[-200, 1120], [160, 1070], [460, 1110], [800, 1060], [1290, 1100]],
      },
    },
    // A oliveira grande à esquerda; a pessoa em cima da pedra
    {
      pessoa: { x: 700, y: 1212, escala: 0.95, virada: -1 },
      chao: {
        pessoa: [[-200, 1292], [520, 1295], [545, 1245], [600, 1214], [652, 1210], [710, 1222], [745, 1250], [760, 1295], [1290, 1298]],
        meio: [[-200, 1240], [300, 1220], [700, 1240], [1290, 1222]],
        longe: [[-200, 1160], [300, 1120], [600, 1090], [900, 1110], [1290, 1100]],
      },
    },
    // O sepulcro na rocha (o alto do rochedo, depois o chão até a direita)
    {
      pessoa: { x: 680, y: 1246, escala: 1, virada: -1 },
      chao: {
        pessoa: [[-200, 1250], [400, 1240], [800, 1260], [1290, 1250]],
        meio: [[-200, 1000], [100, 960], [300, 990], [460, 1040], [560, 1120], [600, 1240], [1290, 1240]],
        longe: [[-200, 1120], [300, 1090], [700, 1110], [1290, 1080]],
      },
    },
  ],
};

/**
 * Qual composição do cenário a cena usa: cada vez que o mesmo cenário volta no
 * vídeo, sai a composição seguinte (ângulo, horizonte e elementos diferentes);
 * nunca a mesma imagem duas vezes. (Veio do Silhueta.tsx em 09/12/2026, para o
 * conferir usar a mesma conta.)
 */
export function composicaoDaCena(cenas: ReadonlyArray<{ cenario: CenarioDaSilhueta; variacao?: number }>, indice: number) {
  const cena = cenas[indice];
  const n = VARIACOES[cena.cenario];
  if (cena.variacao) return { variacao: (cena.variacao - 1) % n, espelhar: false };
  // A vez deste cenário no vídeo: a 1ª sai a composição 1, a 2ª a 2, ...; depois de todas, espelhadas
  const vez = cenas.slice(0, indice).filter((c) => c.cenario === cena.cenario).length;
  return { variacao: vez % n, espelhar: Math.floor(vez / n) % 2 === 1 };
}
