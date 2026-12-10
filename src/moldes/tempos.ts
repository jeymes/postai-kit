// Duração de cada cena, em quadros (30 por segundo). Sem import de runtime:
// o ferramentas/renderizar.mts usa este arquivo para saber a duração e
// escolher os quadros da prévia.

import { CENAS_DOS_MEUS_MOLDES } from "./meus/tempos.ts";

export const FPS = 30;

/** O fim do short do vídeo longo (CorteVertical), em quadros */
export const QUADROS_DO_FIM_DO_CORTE = 75;

/** Cartão final do Documentario (vídeo longo), em quadros */
export const QUADROS_DO_ENCERRAMENTO = 150;

// Capa e carrossel são imagens: a composição dura 3 s (para ver a entrada no
// Studio) e a imagem sai do último quadro, com tudo já no lugar.
export const QUADROS_DA_IMAGEM = 90;

export const TEMPOS = {
  gancho: 75,
  produto: 180,
  beneficios: 120,
  item: 105,
  passo: 100,
  antesDepois: 165,
  depoimento: 165,
  chamada: 90,
  /** Narrado: espera antes da voz começar e respiro depois que ela acaba */
  antesDaFala: 8,
  depoisDaFala: 14,
  abertura3d: 105,
  produto3d: 120,
} as const;

/** Quadros por batida da música, para cortar no ritmo */
export const quadrosPorBatida = (bpm: number) => (60 / bpm) * FPS;

type Conteudo = {
  beneficios?: unknown[];
  itens?: unknown[];
  passos?: unknown[];
  depoimentos?: unknown[];
  cenas?: unknown[];
  bpm?: number;
  batidasPorCena?: number;
  [campo: string]: unknown;
};

type CenaNarrada = { fala?: string; narracao?: { duracaoSeg: number } };
type FinalNaLuz = { frase?: string; gancho?: string; narracao?: { duracaoSeg: number } };

/** O que o narrador lê no fim na luz: a frase e, depois, o gancho (10/12/2026) */
export const textoLidoNoFinal = (final: { frase?: string; gancho?: string }) =>
  [final.frase ?? "", final.gancho ?? ""].map((t) => t.trim()).filter(Boolean).join(" ");

/** Cena do Narrado: o tempo da fala; antes do `npm run narrar`, uma estimativa pelo texto */
export function quadrosDaFala(cena: CenaNarrada) {
  if (cena.narracao) return Math.ceil(cena.narracao.duracaoSeg * FPS) + TEMPOS.antesDaFala + TEMPOS.depoisDaFala;
  const palavras = (cena.fala ?? "").split(/\s+/).filter(Boolean).length;
  return Math.max(60, Math.ceil(palavras * 0.36 * FPS) + TEMPOS.antesDaFala + TEMPOS.depoisDaFala);
}

/**
 * Documentario: a duração de cada cena. A cena que vem antes de um capítulo
 * ganha um respiro no fim (menos de 1 s) para o capítulo começar num segundo
 * inteiro (30/11/2026): a lista de capítulos da descrição do YouTube só tem
 * segundos e arredondava para baixo, e o cartão entrava até 1,5 s depois do
 * tempo listado. Agora o tempo da lista é o quadro exato em que o cartão entra.
 */
export function quadrosDasCenasDoDocumentario(cenas: Array<CenaNarrada & { capitulo?: string }>) {
  const duracoes = cenas.map(quadrosDaFala);
  let inicio = 0;
  duracoes.forEach((d, i) => {
    const resto = (inicio + d) % FPS;
    if (cenas[i + 1]?.capitulo && resto) duracoes[i] += FPS - resto;
    inicio += duracoes[i];
  });
  return duracoes;
}

/**
 * Conversa: a fala é do NARRADOR (que não aparece) quando a cena não tem "quem" ou
 * tem quem "narrador" e ninguém do elenco tem esse id. O mesmo jeito do Mundo3D
 * (sem "quem" = narrador); o molde, o narrar, o conferir e o quadros usam isto.
 */
export const falaDoNarrador = (quem: string | undefined, idsDoElenco: string[]) =>
  !quem || (quem === "narrador" && !idsDoElenco.includes("narrador"));

/** Conversa: respiro antes da primeira fala, entre as falas e no fim */
export const CONVERSA = { inicio: 20, entreFalas: 12, fim: 18, ctaFinal: 105 } as const;
/** O trecho do vídeo real do app no fim do Conversa (de 1 a 6 s), antes do cartão final */
export const quadrosDoVideoDoApp = (v: { de: number; ate: number }) => Math.round(Math.min(6, Math.max(1, v.ate - v.de)) * 30);

/** Mundo3D: respiro entre as cenas, o tempo da queda (na cena que tem) e o fim da marca (grua, placa, cinema ou pose: 4 s) */
export const MUNDO3D = { entreCenas: 10, queda: 16, cartao: 120 } as const;

/**
 * Silhueta: o respiro antes da voz em cada cena, o respiro depois (a câmera
 * segue andando e a cena seguinte entra por cima, devagar) e o cartão do fim
 * (a frase na luz: quadrosDoFinal). O título aparece desde o quadro 0, junto
 * com a primeira fala.
 */
export const SILHUETA = { antes: 6, depois: 14, transicao: 18, ctaFinal: 105 } as const;

/**
 * A frase na luz (o "final" do Conversa, do Mundo3D e do Silhueta): 5 s quando
 * ninguém lê a frase. Desde 08/12/2026 o narrar põe a voz do narrador lendo a
 * frase (a crítica achou o versículo do fim em silêncio): o feixe acende, a voz
 * entra em `antesDaVoz` quadros e a cena espera ela acabar e mais `depoisDaVoz`.
 */
export const FINAL_NA_LUZ = { quadros: 150, antesDaVoz: 12, depoisDaVoz: 36 } as const;

/**
 * Quantos quadros dura a frase na luz (0 sem ela). Com `estimar`, a frase ainda
 * sem voz conta pelo tempo estimado da leitura (o conferir, antes do narrar);
 * sem, ela dura os 5 s de sempre (o vídeo sem a voz do fim).
 */
export function quadrosDoFinal(final: FinalNaLuz | null | undefined, estimar = false) {
  if (!final) return 0;
  const palavras = !final.narracao && estimar ? estimarPalavras(textoLidoNoFinal(final)) : [];
  const voz = final.narracao ? Math.ceil(final.narracao.duracaoSeg * FPS) : palavras.length ? palavras[palavras.length - 1].fim : 0;
  return voz ? Math.max(FINAL_NA_LUZ.quadros, FINAL_NA_LUZ.antesDaVoz + voz + FINAL_NA_LUZ.depoisDaVoz) : FINAL_NA_LUZ.quadros;
}

/** Uma cena do Silhueta: o respiro, a fala (a voz ou a estimativa) e o respiro depois */
export function quadrosDaCenaSilhueta(cena: CenaNarrada) {
  return SILHUETA.antes + quadrosDaFalaConversa(cena) + SILHUETA.depois;
}

/** Tempo estimado de cada palavra (antes da voz): curtas ~0,2 s, longas ~0,5 s, pausa na pontuação */
export function estimarPalavras(fala: string) {
  let quadro = 0;
  return fala
    .split(/\s+/)
    .filter(Boolean)
    .map((texto) => {
      const dur = Math.max(6, Math.round(((110 + 55 * texto.replace(/[^\p{L}]/gu, "").length) / 1000) * FPS));
      const palavra = { texto, inicio: quadro, fim: quadro + dur };
      quadro += dur + (/[,.!?]$/.test(texto) ? 6 : 0);
      return palavra;
    });
}

/** Fala do Conversa: o tempo da voz; antes do `npm run narrar`, a estimativa */
export function quadrosDaFalaConversa(cena: CenaNarrada) {
  if (cena.narracao) return Math.ceil(cena.narracao.duracaoSeg * FPS);
  const palavras = estimarPalavras(cena.fala ?? "");
  return palavras.length ? palavras[palavras.length - 1].fim : 30;
}

/** Uma cena do Mundo3D: a fala (a voz ou a estimativa), o respiro e, se a ponte cai nela, a queda */
export function quadrosDaCenaDoMundo3D(cena: { fala?: string; narracao?: { duracaoSeg: number }; queda?: string }) {
  const estimadas = estimarPalavras(cena.fala ?? "");
  const fala = cena.narracao ? Math.ceil(cena.narracao.duracaoSeg * FPS) : estimadas.length ? estimadas[estimadas.length - 1].fim : 45;
  return fala + MUNDO3D.entreCenas + (cena.queda ? MUNDO3D.queda : 0);
}

/** Duração de cada cena do molde, na ordem */
export function cenasDoMolde(molde: string, c: Conteudo): number[] {
  switch (molde) {
    case "Oferta":
      return [TEMPOS.gancho, TEMPOS.produto, ...((c.beneficios?.length ?? 0) > 0 ? [TEMPOS.beneficios] : []), TEMPOS.chamada];
    case "Lista":
      return [TEMPOS.gancho, ...(c.itens ?? []).map(() => TEMPOS.item), TEMPOS.chamada];
    case "Tutorial":
      return [TEMPOS.gancho, ...(c.passos ?? []).map(() => TEMPOS.passo), TEMPOS.chamada];
    case "AntesDepois":
      return [TEMPOS.gancho, TEMPOS.antesDepois, TEMPOS.chamada];
    case "Depoimento":
      return [...(c.depoimentos ?? []).map(() => TEMPOS.depoimento), TEMPOS.chamada];
    case "Trend": {
      const cena = Math.round(quadrosPorBatida(c.bpm ?? 129.2) * (c.batidasPorCena ?? 2));
      return [...(c.cenas ?? []).map(() => cena), TEMPOS.chamada];
    }
    case "Vitrine3D":
      return [TEMPOS.abertura3d, ...((c.produtos as unknown[] | undefined) ?? []).map(() => TEMPOS.produto3d), TEMPOS.chamada];
    case "Narrado":
      return [...((c.cenas ?? []) as CenaNarrada[]).map(quadrosDaFala), TEMPOS.chamada];
    case "Documentario":
      return [...quadrosDasCenasDoDocumentario((c.cenas ?? []) as CenaNarrada[]), ...(c.encerramento ? [QUADROS_DO_ENCERRAMENTO] : [])];
    // O short do vídeo longo: as cenas do trecho e o "Vídeo completo no canal"
    case "CorteVertical":
      return [...((c.cenas ?? []) as CenaNarrada[]).map(quadrosDaFala), QUADROS_DO_FIM_DO_CORTE];
    case "Mundo3D":
      return [...((c.cenas ?? []) as Array<{ fala?: string; narracao?: { duracaoSeg: number }; queda?: string }>).map(quadrosDaCenaDoMundo3D), ...(c.final ? [quadrosDoFinal(c.final as FinalNaLuz)] : []), ...(c.ctaFinal ? [MUNDO3D.cartao] : [])];
    case "Silhueta":
      return [...((c.cenas ?? []) as CenaNarrada[]).map(quadrosDaCenaSilhueta), ...(c.final ? [quadrosDoFinal(c.final as FinalNaLuz)] : []), ...(c.ctaFinal ? [SILHUETA.ctaFinal] : [])];
    case "Conversa":
      return [
        CONVERSA.inicio,
        ...((c.cenas ?? []) as CenaNarrada[]).map((cena) => quadrosDaFalaConversa(cena) + CONVERSA.entreFalas),
        CONVERSA.fim,
        ...(c.final ? [quadrosDoFinal(c.final as FinalNaLuz)] : []),
        ...(c.videoDoApp ? [quadrosDoVideoDoApp(c.videoDoApp as { de: number; ate: number })] : []),
        ...(c.ctaFinal ? [CONVERSA.ctaFinal] : []),
      ];
    default: {
      const meu = CENAS_DOS_MEUS_MOLDES[molde];
      if (!meu) throw new Error(`Molde sem tempos: ${molde} (registre em src/moldes/meus/tempos.ts)`);
      return meu(c);
    }
  }
}

export const duracaoDoMolde = (molde: string, c: Conteudo) => cenasDoMolde(molde, c).reduce((a, b) => a + b, 0);

/** Onde cada cena começa (quadro), na ordem */
export function iniciosDasCenas(molde: string, c: Conteudo) {
  const inicios: number[] = [];
  let t = 0;
  for (const d of cenasDoMolde(molde, c)) {
    inicios.push(t);
    t += d;
  }
  return inicios;
}

/** Um quadro perto do fim de cada cena, quando tudo já entrou: para a prévia */
export const quadrosDaPrevia = (molde: string, c: Conteudo) => {
  const inicios = iniciosDasCenas(molde, c);
  let quadros = cenasDoMolde(molde, c).map((d, i) => inicios[i] + Math.round(d * 0.75));
  // Vídeo longo: todas as cenas (desde 22/11/2026 a prévia tira tudo no mesmo
  // navegador, uns 0,3 s por cena), para a crítica ver cada imagem antes do
  // render. Acima de 150, espalhadas pelo vídeo.
  const MAX = 150;
  if (molde === "Documentario" && quadros.length > MAX) {
    const passo = quadros.length / MAX;
    quadros = Array.from({ length: MAX }, (_, i) => quadros[Math.floor(i * passo)]);
  }
  // Na Conversa, o primeiro quadro mostra o balão do CTA inicial já inteiro
  if (molde === "Conversa" && c.ctaInicial) quadros[0] = 50;
  return quadros;
};

export const MOLDES_DE_VIDEO = [
  "Oferta",
  "Lista",
  "Tutorial",
  "AntesDepois",
  "Depoimento",
  "Trend",
  "Narrado",
  "Documentario",
  "CorteVertical",
  "Vitrine3D",
  "Conversa",
  "Mundo3D",
  "Silhueta",
  ...Object.keys(CENAS_DOS_MEUS_MOLDES),
];

/** Moldes do kit com 3D: o renderizar prepara a fonte 3D e usa a placa de vídeo */
export const MOLDES_3D = ["Vitrine3D", "Mundo3D"];

/**
 * Em que quadro da cena do fim o gancho aparece: quando o narrador chega nele
 * (a parte da voz proporcional às palavras da frase). Sem voz, pela estimativa.
 */
export function quadroDoGancho(final: FinalNaLuz) {
  if (!final.gancho?.trim()) return 0;
  const naFrase = estimarPalavras(final.frase ?? "");
  const tudo = estimarPalavras(textoLidoNoFinal(final));
  const fimDaFrase = naFrase.length ? naFrase[naFrase.length - 1].fim : 0;
  const total = tudo.length ? tudo[tudo.length - 1].fim : 1;
  const voz = final.narracao ? Math.ceil(final.narracao.duracaoSeg * FPS) : total;
  return FINAL_NA_LUZ.antesDaVoz + Math.round((voz * fimDaFrase) / total);
}
