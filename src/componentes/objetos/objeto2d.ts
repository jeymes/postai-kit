// Objetos 2D criados pela equipe para o molde Conversa (09/12/2026): o notebook, o
// foguete, a espada, a xícara que a história pede e o kit não tem. Antes eram só os
// 9 objetos de apoio do kit (ObjetosDeApoio.tsx); agora a modeladora escreve um
// objeto novo em JSON (espécie "objeto2d" da biblioteca do Postaí), e o kit desenha.
//
// O objeto é DADO, nunca código: formas simples de SVG (ret, circulo, elipse,
// poligono, caminho com "d" filtrado, linha, faisca) dentro de uma "caixa" própria
// (0, 0 no canto de cima à esquerda, y para baixo, como no SVG), a altura de verdade
// em cm, o ponto em que a mão segura ("pega"), onde fica quando está ao lado
// ("apoio") e partes que mexem (função pura do quadro).
//
// O contorno é sempre o do kit (#2B2340): assim o tratamento de cada estilo vale
// sozinho (quadrinhos engrossa, giz e neon trocam a cor do traço, liso suaviza),
// sem código por estilo. A equipe só liga ou desliga o contorno.
//
// Sem React: o conferir.mts, o objeto.mts, o objetos.mts e os testes usam este
// mesmo arquivo (por isso os imports com .ts).

import { z } from "zod";
import { ID_DO_OBJETO_2D, OBJETOS_DA_FALA } from "../ilustracao/schema.ts";

export { ID_DO_OBJETO_2D };

export const FORMAS_2D = ["ret", "circulo", "elipse", "poligono", "caminho", "linha", "faisca"] as const;
export const MOVIMENTOS_2D = ["balanca", "gira", "pisca", "flutua", "pulsa", "tremula"] as const;
export const APOIOS_2D = ["mesa", "chao", "cabide"] as const;
export const CATEGORIAS_2D = ["objeto", "comida", "roupa", "ferramenta", "eletronico", "brinquedo", "planta", "animal", "veiculo", "simbolo", "criatura"] as const;

export const LIMITES_2D = {
  formas: 60,
  partes: 6,
  pontos: 40,
  /** Letras de um "d" */
  caminho: 1200,
  /** Soma das letras de todos os "d" */
  caminhos: 8000,
  caixaMin: 20,
  caixaMax: 400,
  cmMin: 1,
  cmMax: 250,
} as const;

/** O contorno do kit: o kit põe sempre este (as camadas dos estilos procuram este valor exato) */
export const TRACO_2D = "#2B2340";
/** O personagem 2D tem 1000 unidades de altura, mais ou menos 1,70 m */
export const UNIDADES_POR_CM = 1000 / 170;
/** Na mão, no máximo isto de altura (o vestido do kit tem 346) */
export const ALTURA_MAX_NA_MAO = 360;
/** Na mão e ao lado, o lado maior tem pelo menos isto (a aliança do kit tem 96): coisa pequena de verdade some na tela */
export const MINIMO_NA_TELA = 90;
/** Ao lado, no máximo isto de largura (uns 320 px na tela; o vestido do kit tem uns 330): não cobre a pessoa */
export const LARGURA_MAX_AO_LADO = 360;

/** Só comandos de caminho e números: sem url(, sem <, sem aspas */
export const D_SEGURO = /^[MmLlHhVvCcSsQqTtAaZz0-9eE.,\s+-]+$/;

const num = z.number().finite();
const positivo = z.number().finite().positive();
const ponto = z.tuple([num, num]);
const cor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'cor em "#RRGGBB"');

const comum = {
  contorno: z.boolean().optional().describe("Padrão true: o kit põe o contorno do estilo. false nos detalhes de dentro"),
  espessura: z.number().min(2).max(14).optional().describe("A grossura do contorno (padrão 6, a do kit)"),
  opacidade: z.number().min(0.2).max(1).optional().describe("Para vidro e luz (padrão 1)"),
  parte: z
    .string()
    .regex(/^[a-z0-9-]{1,24}$/, "nome da parte em minúsculas com hífen")
    .optional()
    .describe("O nome da parte que mexe (em partes)"),
};

const formaRet = z.object({ f: z.literal("ret"), x: num, y: num, w: positivo, h: positivo, r: z.number().min(0).optional(), cor, ...comum });
const formaCirculo = z.object({ f: z.literal("circulo"), cx: num, cy: num, r: positivo, cor, ...comum });
const formaElipse = z.object({ f: z.literal("elipse"), cx: num, cy: num, rx: positivo, ry: positivo, cor, ...comum });
const formaPoligono = z.object({ f: z.literal("poligono"), pontos: z.array(ponto).min(3).max(LIMITES_2D.pontos), cor, ...comum });
const formaCaminho = z.object({
  f: z.literal("caminho"),
  d: z.string().min(2).max(LIMITES_2D.caminho).regex(D_SEGURO, "o d só aceita comandos de caminho (M L H V C S Q T A Z) e números"),
  // Sem cor: só o traço (alça, arco, sorriso)
  cor: cor.optional(),
  ...comum,
});
const formaLinha = z.object({ f: z.literal("linha"), pontos: z.array(ponto).min(2).max(LIMITES_2D.pontos), cor: cor.optional(), ...comum });
const formaFaisca = z.object({ f: z.literal("faisca"), cx: num, cy: num, r: positivo, ...comum });

export const forma2dSchema = z.discriminatedUnion("f", [formaRet, formaCirculo, formaElipse, formaPoligono, formaCaminho, formaLinha, formaFaisca]);

export const parte2dSchema = z.object({
  pivo: ponto.describe("O ponto da caixa em volta do qual a parte gira ou cresce"),
  mov: z.enum(MOVIMENTOS_2D),
  forca: z.number().min(0).max(1.5).optional().describe("Padrão 0,3"),
  vel: z.number().min(0.1).max(4).optional().describe("Padrão 1"),
  fase: z.number().min(0).max(1).optional().describe("Padrão 0"),
});

export const objeto2dSchema = z
  .object({
    // Aceito porque a biblioteca devolve com ele; os campos a mais (versao etc.) o zod tira
    especie: z.literal("objeto2d").optional(),
    id: z.string().regex(ID_DO_OBJETO_2D, 'id em minúsculas com hífen, de 2 a 40 letras, sem "--"'),
    nome: z.string().trim().min(1).max(40),
    categoria: z.enum(CATEGORIAS_2D),
    descricao: z.string().max(200).optional(),
    etiquetas: z.array(z.string().min(1).max(30)).max(12).optional(),
    caixa: z.tuple([z.number().min(LIMITES_2D.caixaMin).max(LIMITES_2D.caixaMax), z.number().min(LIMITES_2D.caixaMin).max(LIMITES_2D.caixaMax)]),
    cm: z.number().min(LIMITES_2D.cmMin).max(LIMITES_2D.cmMax).describe("A ALTURA de verdade do objeto, em cm"),
    pega: ponto.optional().describe("Onde a mão segura (padrão: o meio de baixo). No cabide: o gancho, em cima"),
    apoio: z.enum(APOIOS_2D).optional().describe("Ao lado: mesa (padrão até 60 cm), chao (acima disso) ou cabide (roupa)"),
    naMao: z.boolean().optional().describe("Cabe na mão? (padrão: até 80 cm)"),
    formas: z.array(forma2dSchema).min(1).max(LIMITES_2D.formas),
    partes: z.record(z.string().regex(/^[a-z0-9-]{1,24}$/, "nome da parte em minúsculas com hífen"), parte2dSchema).optional(),
  })
  .superRefine((o, ctx) => {
    const problema = (path: Array<string | number>, message: string) => ctx.addIssue({ code: "custom", path, message });
    if ((OBJETOS_DA_FALA as readonly string[]).includes(o.id)) problema(["id"], `"${o.id}" já é um objeto do kit: use direto, sem criar`);
    const [L, A] = o.caixa;
    const partes = o.partes ?? {};
    if (Object.keys(partes).length > LIMITES_2D.partes) problema(["partes"], `até ${LIMITES_2D.partes} partes (tem ${Object.keys(partes).length})`);
    // Pontos, centros e cantos: dentro da caixa, com uma folga de 25% (um brilho que passa da borda)
    const dentro = (x: number, y: number) => x >= -0.25 * L && x <= 1.25 * L && y >= -0.25 * A && y <= 1.25 * A;
    const fora = (path: Array<string | number>) => problema(path, `ponto fora da caixa [${L}, ${A}] (vale de -25% a 125%)`);
    let letras = 0;
    o.formas.forEach((f, i) => {
      if (f.parte && !(f.parte in partes)) problema(["formas", i, "parte"], `a parte "${f.parte}" não está em partes`);
      if (f.f === "ret") {
        if (!dentro(f.x, f.y) || !dentro(f.x + f.w, f.y + f.h)) fora(["formas", i]);
        if ((f.r ?? 0) > Math.min(f.w, f.h) / 2) problema(["formas", i, "r"], "o canto (r) passa da metade do lado menor");
      } else if (f.f === "circulo" || f.f === "faisca") {
        if (!dentro(f.cx - f.r, f.cy - f.r) || !dentro(f.cx + f.r, f.cy + f.r)) fora(["formas", i]);
      } else if (f.f === "elipse") {
        if (!dentro(f.cx - f.rx, f.cy - f.ry) || !dentro(f.cx + f.rx, f.cy + f.ry)) fora(["formas", i]);
      } else if (f.f === "poligono" || f.f === "linha") {
        f.pontos.forEach(([x, y], k) => {
          if (!dentro(x, y)) fora(["formas", i, "pontos", k]);
        });
      } else if (f.f === "caminho") {
        letras += f.d.length;
        const caixaDoD = limitesDoCaminho(f.d);
        if (caixaDoD && (!dentro(caixaDoD[0], caixaDoD[1]) || !dentro(caixaDoD[2], caixaDoD[3]))) fora(["formas", i, "d"]);
        if (!f.cor && f.contorno === false) problema(["formas", i], "caminho sem cor e sem contorno não aparece");
      }
    });
    if (letras > LIMITES_2D.caminhos) problema(["formas"], `os "d" somam ${letras} letras (até ${LIMITES_2D.caminhos})`);
    if (o.pega && (o.pega[0] < 0 || o.pega[0] > L || o.pega[1] < 0 || o.pega[1] > A)) problema(["pega"], `a pega fica dentro da caixa [${L}, ${A}]`);
    for (const [nome, p] of Object.entries(partes)) if (!dentro(p.pivo[0], p.pivo[1])) fora(["partes", nome, "pivo"]);
  });

export type Objeto2D = z.infer<typeof objeto2dSchema>;
export type Forma2D = z.infer<typeof forma2dSchema>;
export type Parte2D = z.infer<typeof parte2dSchema>;

// ---- Contas (puras) ----

/**
 * Os limites [x0, y0, x1, y1] de um "d" só com comandos absolutos de pontos (M L C S Q T Z).
 * Com comando relativo, H, V ou A, não dá para saber sem desenhar: devolve null (não confere).
 */
export function limitesDoCaminho(d: string): [number, number, number, number] | null {
  if (/[a-zHVA]/.test(d.replace(/e/g, ""))) return null;
  const numeros = (d.match(/-?\d*\.?\d+(?:e-?\d+)?/gi) ?? []).map(Number);
  if (numeros.length < 2 || numeros.length % 2) return null;
  const xs = numeros.filter((_, i) => i % 2 === 0);
  const ys = numeros.filter((_, i) => i % 2 === 1);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** Os limites aproximados de uma forma na caixa (null: caminho que não dá para medir) */
export function limitesDaForma(f: Forma2D): [number, number, number, number] | null {
  switch (f.f) {
    case "ret":
      return [f.x, f.y, f.x + f.w, f.y + f.h];
    case "circulo":
    case "faisca":
      return [f.cx - f.r, f.cy - f.r, f.cx + f.r, f.cy + f.r];
    case "elipse":
      return [f.cx - f.rx, f.cy - f.ry, f.cx + f.rx, f.cy + f.ry];
    case "poligono":
    case "linha": {
      const xs = f.pontos.map((p) => p[0]);
      const ys = f.pontos.map((p) => p[1]);
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    }
    case "caminho":
      return limitesDoCaminho(f.d);
  }
}

/** Quantas unidades do desenho do personagem por unidade da caixa (a altura de verdade) */
export const escalaDoObjeto2d = (o: Objeto2D) => (o.cm * UNIDADES_POR_CM) / o.caixa[1];

/** A pega (padrão: o meio de baixo da caixa) */
export const pegaDe = (o: Objeto2D): [number, number] => o.pega ?? [o.caixa[0] / 2, o.caixa[1]];

/** Onde fica quando está ao lado: o escolhido, ou mesa até 60 cm e chão acima */
export const apoioDe = (o: Objeto2D): (typeof APOIOS_2D)[number] => o.apoio ?? (o.cm <= 60 ? "mesa" : "chao");

/** Cabe na mão? (o escolhido, ou até 80 cm) */
export const vaiNaMao = (o: Objeto2D) => o.naMao ?? o.cm <= 80;

const entre = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/**
 * Na mão: quanto o objeto cresce ou encolhe sobre o tamanho de verdade. Coisa muito
 * pequena (anel, moeda) cresce até o lado maior ter MINIMO_NA_TELA, como a aliança do kit;
 * coisa alta encolhe até ALTURA_MAX_NA_MAO.
 */
export function fatorNaMao(o: Objeto2D) {
  const k = escalaDoObjeto2d(o);
  const alto = o.caixa[1] * k;
  const maior = Math.max(o.caixa[0], o.caixa[1]) * k;
  const cresce = Math.max(1, MINIMO_NA_TELA / maior);
  return Math.min(cresce, ALTURA_MAX_NA_MAO / alto);
}

/**
 * Ao lado: o exagero sobre o tamanho de verdade (os objetos do kit também são maiores
 * que o real, para se verem ao lado da pessoa). Na mesa 1,5 até 30 cm, caindo até 1,1
 * em 60 cm; no chão 1,5 até 40 cm, caindo até 1 em 100 cm; no cabide 1,4. Limitado para
 * caber ao lado sem cobrir a pessoa (LARGURA_MAX_AO_LADO), sem passar da cabeça e sem
 * a roupa do cabide arrastar no chão; e coisa pequena cresce até MINIMO_NA_TELA.
 */
export function exageroAoLado(o: Objeto2D) {
  const k = escalaDoObjeto2d(o);
  const largo = o.caixa[0] * k;
  const alto = o.caixa[1] * k;
  const apoio = apoioDe(o);
  const base =
    apoio === "mesa" ? 1.5 - 0.4 * entre((o.cm - 30) / 30, 0, 1) : apoio === "chao" ? 1.5 - 0.5 * entre((o.cm - 40) / 60, 0, 1) : 1.4;
  const cresce = Math.max(base, MINIMO_NA_TELA / Math.max(largo, alto));
  // A mesinha tem 316 de altura; o cabide pendura de 630 (a roupa não chega no chão); de pé, até a altura da pessoa
  const altoMax = apoio === "mesa" ? 520 : apoio === "cabide" ? 600 : 950;
  return Math.min(cresce, LARGURA_MAX_AO_LADO / largo, altoMax / alto);
}

/** O retângulo [x, y, w, h] do objeto no espaço da mão (0, 0 = a pega), com 8 de margem: o selo e a ficha usam */
export function caixaNaMao(o: Objeto2D): [number, number, number, number] {
  const k = escalaDoObjeto2d(o);
  const [px, py] = pegaDe(o);
  return [-px * k - 8, -py * k - 8, o.caixa[0] * k + 16, o.caixa[1] * k + 16];
}

/** Quanto o desenho passa da pega para baixo (no tamanho de verdade): na mesa e no chão, ele sobe isso */
export const abaixoDaPega = (o: Objeto2D) => (o.caixa[1] - pegaDe(o)[1]) * escalaDoObjeto2d(o);

/** Meia largura na tela (px) do objeto ao lado, com o suporte: para caber inteiro (o ApoioAoLado usa escala 0,9) */
export function metadeNaTela(o: Objeto2D) {
  const largura = o.caixa[0] * escalaDoObjeto2d(o) * exageroAoLado(o) * 0.9;
  const apoio = apoioDe(o);
  // A mesinha tem 92 de meia largura; a base do cabideiro, 60
  const suporte = apoio === "mesa" ? 92 * 0.9 : apoio === "cabide" ? 60 * 0.9 : 0;
  return Math.max(largura / 2, suporte) + 10;
}

/** O movimento de uma parte no quadro (t em segundos, 30 por segundo) */
export function movimento2d(parte: Parte2D, quadro: number, alturaDaCaixa = 100) {
  const t = quadro / 30;
  const forca = parte.forca ?? 0.3;
  const v = parte.vel ?? 1;
  const fase = (parte.fase ?? 0) * 2 * Math.PI;
  const r = { giro: 0, sobe: 0, escala: 1, opacidade: 1 };
  switch (parte.mov) {
    case "balanca":
      r.giro = Math.sin(1.6 * v * t + fase) * forca * 40;
      break;
    case "gira":
      r.giro = ((120 * v * t * forca) / 0.3 + (parte.fase ?? 0) * 360) % 360;
      break;
    case "pisca":
      r.opacidade = 0.35 + 0.65 * Math.max(0, Math.sin(3 * v * t + fase));
      break;
    case "flutua":
      r.sobe = Math.sin(1.3 * v * t + fase) * forca * 0.08 * alturaDaCaixa;
      break;
    case "pulsa":
      r.escala = 1 + (0.06 * Math.sin(1.2 * v * t + fase) * forca) / 0.3;
      break;
    case "tremula":
      r.giro = Math.sin(9 * v * t + fase) * forca * 10;
      r.escala = 1 + (0.08 * Math.sin(13 * v * t + fase) * forca) / 0.3;
      break;
  }
  return r;
}

/** Luminância de uma cor #RRGGBB (0 preto, 1 branco) */
const luminancia = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** O que vale corrigir (não impede o uso: a modeladora corrige olhando a ficha) */
export function avisosDoObjeto2d(o: Objeto2D): string[] {
  const avisos: string[] = [];
  const [L, A] = o.caixa;
  const area = L * A;
  if (!o.formas.some((f) => f.contorno !== false && f.f !== "faisca"))
    avisos.push("nenhuma forma tem contorno: no giz e no neon, ao lado, só o contorno aparece (o objeto some)");
  o.formas.forEach((f, i) => {
    if (!("cor" in f) || !f.cor) return;
    const c = limitesDaForma(f);
    if (c && luminancia(f.cor) < 0.03 && ((c[2] - c[0]) * (c[3] - c[1])) / area > 0.15)
      avisos.push(`formas[${i}]: área grande quase preta (${f.cor}): vira mancha no neon e à noite; use um tom mais claro (o "preto" do kit é #2B2340, só no contorno)`);
  });
  if (o.naMao === true && o.cm > 80) avisos.push(`naMao com ${o.cm} cm: é grande para a mão (até uns 80 cm)`);
  if (apoioDe(o) === "cabide" && pegaDe(o)[1] > 0.2 * A) avisos.push("no cabide, a pega é o gancho: fica no alto da caixa (até 20% da altura)");
  const usadas = new Set(o.formas.map((f) => f.parte).filter(Boolean));
  for (const nome of Object.keys(o.partes ?? {})) if (!usadas.has(nome)) avisos.push(`a parte "${nome}" não tem nenhuma forma`);
  const limites = o.formas.map(limitesDaForma).filter((c): c is [number, number, number, number] => Boolean(c));
  if (limites.length) {
    const x0 = Math.max(0, Math.min(...limites.map((c) => c[0])));
    const y0 = Math.max(0, Math.min(...limites.map((c) => c[1])));
    const x1 = Math.min(L, Math.max(...limites.map((c) => c[2])));
    const y1 = Math.min(A, Math.max(...limites.map((c) => c[3])));
    if (((x1 - x0) * (y1 - y0)) / area < 0.4) avisos.push("as formas ocupam menos de 40% da caixa: diminua a caixa (senão o selo e a mão mostram um objeto pequeno)");
  }
  if (o.cm > 200) avisos.push(`${o.cm} cm não é objeto, é cenário: ao lado fica pequeno e na mão não cabe; só serve no selo`);
  return avisos;
}

/** Os objetos 2D que o roteiro do Conversa pede e não são do kit: na mão, ao lado e no selo da ilustração */
export function objetosPedidos2d(roteiro: { cenas?: Array<{ objetos?: Array<{ tipo?: unknown }>; ilustra?: Array<{ tipo?: unknown; objeto?: unknown }> }> }): string[] {
  const doKit = new Set<string>(OBJETOS_DA_FALA);
  const pedidos: string[] = [];
  const pedir = (id: unknown) => {
    if (typeof id !== "string" || id === "nenhum" || doKit.has(id) || !ID_DO_OBJETO_2D.test(id) || pedidos.includes(id)) return;
    pedidos.push(id);
  };
  for (const cena of roteiro.cenas ?? []) {
    for (const o of cena.objetos ?? []) pedir(o.tipo);
    for (const item of cena.ilustra ?? []) if (item.tipo === "objeto") pedir(item.objeto);
  }
  return pedidos;
}

/** Os objetos do roteiro que passam no formato (o que não passa ou tem id do kit fica de fora, sem derrubar o vídeo) */
export function mapaDosObjetos2d(lista?: unknown[]): Map<string, Objeto2D> {
  const mapa = new Map<string, Objeto2D>();
  for (const bruto of lista ?? []) {
    const lido = objeto2dSchema.safeParse(bruto);
    if (lido.success && !mapa.has(lido.data.id)) mapa.set(lido.data.id, lido.data);
  }
  return mapa;
}
