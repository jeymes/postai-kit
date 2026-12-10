// Silhueta: os elementos da paisagem criados pela equipe (09/12/2026). Um camelo,
// a arca, um farol, uma torre de rádio, um dragão: tudo o que o narrador cita e se
// vê de longe. A modeladora escreve o elemento em JSON (nunca código): formas 2D
// vistas de lado (curva, polígono, path só com comandos absolutos, círculo, elipse,
// retângulo e traço), e o kit desenha (Elemento.tsx). Sem React: o molde, o
// conferir, as ferramentas e os testes usam o mesmo arquivo.
//
// Unidades: o chão é y = 0, para cima é negativo, a pessoa tem 100 de altura (a
// cabeça em y = -100) e a frente do elemento olha para +x. As formas não têm cor:
// cada uma tem um "tom" e a cor sai da camada e do clima da cena (o elemento sempre
// combina com a paisagem).

import { z } from "zod";
import { CATEGORIAS_DE_OBJETO, MOVIMENTOS_DA_PARTE, movimentoDaParte } from "../mundo3d/pecas.ts";
import { chaoNo, type Composicao, type P } from "./composicoes.ts";

export const FORMAS_DA_SILHUETA = ["curva", "poligono", "path", "circulo", "elipse", "retangulo", "linha"] as const;
/**
 * silhueta: a cor da camada (padrão); claro: a face que pega luz (pouco); ceu: o
 * vão que mostra o céu (porta, janela vazada); luz: o que acende (janela acesa,
 * fogo, lâmpada de aviso)
 */
export const TONS_DA_SILHUETA = ["silhueta", "claro", "ceu", "luz"] as const;
/** perto: ao lado da pessoa, do tamanho de verdade; meio; longe: pequeno no horizonte; frente: grande e escuro na beira */
export const CAMADAS_DO_ELEMENTO = ["perto", "meio", "longe", "frente"] as const;
export const CATEGORIAS_DO_ELEMENTO = [...CATEGORIAS_DE_OBJETO, "gente"] as const;
/** Os elementos que já vêm com o kit (os desenhos da Paisagem) */
export const ELEMENTOS_DO_KIT = ["cruz", "cipreste", "oliveira", "palmeira", "barco", "pedra", "tenda", "capim"] as const;

export type TomDaSilhueta = (typeof TONS_DA_SILHUETA)[number];
export type CamadaDoElemento = (typeof CAMADAS_DO_ELEMENTO)[number];
export type ElementoDoKit = (typeof ELEMENTOS_DO_KIT)[number];

export const LIMITES_DO_ELEMENTO = {
  formas: 40,
  partes: 8,
  pontosPorForma: 64,
  pontosTotal: 600,
  letrasDoD: 1500,
  letrasDosD: 6000,
  xMax: 800,
  yMin: -1600,
  yMax: 40,
  grossura: [1, 40],
  porCena: 6,
  proprios: 12,
} as const;

/** O id do elemento: minúsculas, números e hífen, sem "--" (o servidor usa "silhueta--<id>") */
export const ID_DO_ELEMENTO = /^(?!.*--)[a-z0-9][a-z0-9-]{1,39}$/;

const num = z.number().finite();
const ponto = z.tuple([num, num]);
const pontos = (min: number) => z.array(ponto).min(min).max(LIMITES_DO_ELEMENTO.pontosPorForma);
const grossura = z.number().min(LIMITES_DO_ELEMENTO.grossura[0]).max(LIMITES_DO_ELEMENTO.grossura[1]);
const nomeDaParte = z.string().regex(/^[a-z0-9-]{1,24}$/, "nome da parte: minúsculas, números e hífen (até 24)");
const MENSAGEM_DO_D = "só comandos MAIÚSCULOS (absolutos): M L H V C S Q T Z, separados por números (sem A, sem letra minúscula, sem expoente e)";

const base = {
  tom: z.enum(TONS_DA_SILHUETA).optional().describe("silhueta (padrão), claro, ceu ou luz"),
  parte: nomeDaParte.optional().describe("A parte que mexe junto (o nome em partes)"),
  semBorda: z.boolean().optional().describe("Fica fora da borda de luz (detalhe fino que a borda engrossaria)"),
  opacidade: z.number().min(0.1).max(1).optional().describe("Transparência (o halo de uma luz: um círculo grande de tom luz com 0,25)"),
};

export const formaDaSilhuetaSchema = z.discriminatedUnion("forma", [
  z.object({
    forma: z.literal("curva"),
    pontos: pontos(3).describe("Curva suave pelos pontos (a melhor para corpo de bicho e planta)"),
    fechada: z.boolean().optional().describe("Dá a volta (do último ponto ao primeiro, suave)"),
    grossura: grossura.optional().describe("Com ela, a curva vira traço (rabo, corda, galho fino)"),
    ...base,
  }),
  z.object({ forma: z.literal("poligono"), pontos: pontos(3).describe("Cantos retos: prédio, máquina, telhado"), ...base }),
  z.object({
    forma: z.literal("path"),
    d: z
      .string()
      .max(LIMITES_DO_ELEMENTO.letrasDoD)
      .regex(/^\s*M[MLHVCSQTZ0-9.,\s-]*$/, MENSAGEM_DO_D),
    grossura: grossura.optional().describe("Com ela, o path vira traço em vez de preenchimento"),
    ...base,
  }),
  z.object({ forma: z.literal("circulo"), c: ponto, r: z.number().positive().max(800), ...base }),
  z.object({ forma: z.literal("elipse"), c: ponto, r: z.tuple([z.number().positive().max(800), z.number().positive().max(800)]), ...base }),
  z.object({
    forma: z.literal("retangulo"),
    pos: ponto.describe("O canto de cima à esquerda"),
    tam: z.tuple([z.number().positive().max(1600), z.number().positive().max(1600)]),
    raio: z.number().min(0).max(400).optional(),
    ...base,
  }),
  z.object({ forma: z.literal("linha"), pontos: pontos(2).describe("Traço com pontas redondas (perna, corda, antena)"), grossura, ...base }),
]);

export type FormaDaSilhueta = z.infer<typeof formaDaSilhuetaSchema>;

/** A parte que mexe: o mesmo movimento do Mundo 3D (pecas.ts), com o pivô em 2D */
export const parteDaSilhuetaSchema = z.object({
  pivo: ponto.describe("O ponto em que a parte gira (o pescoço da cabeça, o quadril da perna)"),
  mov: z.enum(MOVIMENTOS_DA_PARTE).describe(
    "balanca (rabo, galho, bandeira), pasta (a cabeça desce e sobe), anda (perna: só mexe quando o elemento anda na cena; fase 0,5 na do outro lado), gira (roda, moinho), flutua (barco, ave), tremula (chama), pisca (luz que acende e apaga) ou respira",
  ),
  forca: z.number().min(0).max(1.5).optional().describe("Quanto mexe (0,3 = uns 17°; no flutua, uns 5 unidades)"),
  vel: z.number().min(0.1).max(4).optional().describe("Quão rápido (1 = normal)"),
  fase: z.number().min(0).max(1).optional().describe("Atraso (0 a 1) para duas pernas não andarem juntas"),
});
export type ParteDaSilhueta = z.infer<typeof parteDaSilhuetaSchema>;

export const elementoDaSilhuetaSchema = z
  .object({
    especie: z.literal("silhueta").optional(),
    id: z.string().regex(ID_DO_ELEMENTO, 'id: minúsculas, números e hífen, de 2 a 40 letras, sem "--"'),
    nome: z.string().min(1).max(60),
    categoria: z.enum(CATEGORIAS_DO_ELEMENTO),
    camada: z.enum(CAMADAS_DO_ELEMENTO).optional().describe("A camada sugerida (a torre nasce longe; sem isso, perto)"),
    formas: z.array(formaDaSilhuetaSchema).min(1).max(LIMITES_DO_ELEMENTO.formas),
    partes: z.record(nomeDaParte, parteDaSilhuetaSchema).optional(),
    descricao: z.string().max(200).optional(),
    etiquetas: z.array(z.string().min(1).max(30)).max(12).optional(),
  })
  .superRefine((el, ctx) => {
    const partes = el.partes ?? {};
    if (Object.keys(partes).length > LIMITES_DO_ELEMENTO.partes)
      ctx.addIssue({ code: "custom", path: ["partes"], message: `até ${LIMITES_DO_ELEMENTO.partes} partes que mexem` });
    let total = 0;
    let letras = 0;
    el.formas.forEach((f, i) => {
      if (f.parte && !partes[f.parte]) ctx.addIssue({ code: "custom", path: ["formas", i, "parte"], message: `a parte "${f.parte}" não existe em partes` });
      if (f.forma === "path") letras += f.d.length;
      const pts = pontosDaForma(f);
      total += pts.length;
      const fora = pts.find(([x, y]) => Math.abs(x) > LIMITES_DO_ELEMENTO.xMax || y < LIMITES_DO_ELEMENTO.yMin || y > LIMITES_DO_ELEMENTO.yMax);
      if (fora)
        ctx.addIssue({
          code: "custom",
          path: ["formas", i],
          message: `o ponto [${fora.join(", ")}] sai da área (x de -${LIMITES_DO_ELEMENTO.xMax} a ${LIMITES_DO_ELEMENTO.xMax}, y de ${LIMITES_DO_ELEMENTO.yMin} a ${LIMITES_DO_ELEMENTO.yMax}; o chão é y = 0 e para cima é negativo)`,
        });
    });
    if (total > LIMITES_DO_ELEMENTO.pontosTotal) ctx.addIssue({ code: "custom", path: ["formas"], message: `${total} pontos (até ${LIMITES_DO_ELEMENTO.pontosTotal} no elemento)` });
    if (letras > LIMITES_DO_ELEMENTO.letrasDosD) ctx.addIssue({ code: "custom", path: ["formas"], message: `${letras} letras nos d (até ${LIMITES_DO_ELEMENTO.letrasDosD} no elemento)` });
  });

export type ElementoDaSilhueta = z.infer<typeof elementoDaSilhuetaSchema>;

/** O elemento numa cena do roteiro (todos os campos opcionais, menos o tipo) */
export const elementoNaCenaSchema = z.object({
  tipo: z.string().regex(ID_DO_ELEMENTO, "o tipo é o id de um elemento (do kit ou criado): minúsculas e hífen"),
  camada: z.enum(CAMADAS_DO_ELEMENTO).optional().describe("perto (ao lado da pessoa), meio, longe (no horizonte) ou frente (grande e escuro na beira)"),
  x: z.number().min(-200).max(1280).optional().describe("O meio do elemento na tela (0 a 1080, no desenho sem espelho); sem isso, o kit escolhe"),
  escala: z.number().min(0.2).max(4).optional(),
  virada: z.union([z.literal(1), z.literal(-1)]).optional().describe("1 olha para a direita, -1 para a esquerda"),
  sobe: z.number().min(0).max(1500).optional().describe("Quanto fica acima do chão, em unidades da pessoa (100 = a altura dela): ave, anjo, estrela"),
  anda: z
    .tuple([z.number().min(-700).max(700), z.number().min(-300).max(300)])
    .optional()
    .describe("Quanto anda na cena, em pixels [dx, dy]: atravessa a tela (as pernas com anda mexem)"),
  em: z.string().trim().min(1).max(40).optional().describe("A palavra da fala em que ele aparece"),
});
export type ElementoNaCena = z.infer<typeof elementoNaCenaSchema>;

// ---------- O desenho: tudo vira path ----------

const f1 = (n: number) => Number(n.toFixed(1));

/** Curva suave pelos pontos (Catmull-Rom em Bézier): a mesma da Paisagem */
export function curva(p: ReadonlyArray<P>): string {
  let d = `M${p[0][0]} ${p[0][1]}`;
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] ?? p[i];
    const p1 = p[i];
    const p2 = p[i + 1];
    const p3 = p[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0]} ${p2[1]}`;
  }
  return d;
}

/** A curva que dá a volta: os vizinhos são circulares (o último emenda no primeiro, suave) */
export function curvaFechada(p: ReadonlyArray<P>): string {
  const n = p.length;
  const em = (i: number) => p[((i % n) + n) % n];
  let d = `M${p[0][0]} ${p[0][1]}`;
  for (let i = 0; i < n; i++) {
    const p0 = em(i - 1);
    const p1 = em(i);
    const p2 = em(i + 1);
    const p3 = em(i + 2);
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0]} ${p2[1]}`;
  }
  return `${d} Z`;
}

const linhaReta = (p: ReadonlyArray<P>) => p.map((q, i) => `${i ? "L" : "M"}${q[0]} ${q[1]}`).join(" ");

/** O d da forma (o círculo, a elipse e o retângulo de canto redondo viram arcos gerados pelo kit) e a grossura, se for traço */
export function caminhoDaForma(f: FormaDaSilhueta): { d: string; traco?: number } {
  switch (f.forma) {
    case "curva":
      return { d: f.fechada ? curvaFechada(f.pontos) : curva(f.pontos), ...(f.grossura ? { traco: f.grossura } : {}) };
    case "poligono":
      return { d: `${linhaReta(f.pontos)} Z` };
    case "path":
      return { d: f.d, ...(f.grossura ? { traco: f.grossura } : {}) };
    case "circulo": {
      const [cx, cy] = f.c;
      return { d: `M${f1(cx - f.r)} ${cy} A${f.r} ${f.r} 0 1 0 ${f1(cx + f.r)} ${cy} A${f.r} ${f.r} 0 1 0 ${f1(cx - f.r)} ${cy} Z` };
    }
    case "elipse": {
      const [cx, cy] = f.c;
      const [rx, ry] = f.r;
      return { d: `M${f1(cx - rx)} ${cy} A${rx} ${ry} 0 1 0 ${f1(cx + rx)} ${cy} A${rx} ${ry} 0 1 0 ${f1(cx - rx)} ${cy} Z` };
    }
    case "retangulo": {
      const [x, y] = f.pos;
      const [w, h] = f.tam;
      const r = Math.min(f.raio ?? 0, w / 2, h / 2);
      if (r <= 0) return { d: `M${x} ${y} L${f1(x + w)} ${y} L${f1(x + w)} ${f1(y + h)} L${x} ${f1(y + h)} Z` };
      return {
        d:
          `M${f1(x + r)} ${y} L${f1(x + w - r)} ${y} A${r} ${r} 0 0 1 ${f1(x + w)} ${f1(y + r)} L${f1(x + w)} ${f1(y + h - r)} ` +
          `A${r} ${r} 0 0 1 ${f1(x + w - r)} ${f1(y + h)} L${f1(x + r)} ${f1(y + h)} A${r} ${r} 0 0 1 ${x} ${f1(y + h - r)} L${x} ${f1(y + r)} A${r} ${r} 0 0 1 ${f1(x + r)} ${y} Z`,
      };
    }
    case "linha":
      return { d: linhaReta(f.pontos), traco: f.grossura };
  }
}

/**
 * Os pontos de um d só com comandos absolutos (M L H V C S Q T Z), com os pontos
 * de controle (a caixa fica do lado de fora: conservadora). H e V usam o ponto atual.
 */
export function pontosDoD(d: string): P[] {
  const fichas = d.match(/[MLHVCSQTZ]|-?(?:\d+\.?\d*|\.\d+)/g) ?? [];
  const pts: P[] = [];
  let cmd = "M";
  let atual: P = [0, 0];
  let inicio: P = [0, 0];
  const nums: number[] = [];
  const consumir = () => {
    const pares = (k: number) => {
      while (nums.length >= 2 * k) {
        for (let j = 0; j < k; j++) {
          const q: P = [nums.shift() as number, nums.shift() as number];
          pts.push(q);
          atual = q;
        }
        if (cmd === "M") {
          inicio = atual;
          cmd = "L";
        }
      }
    };
    switch (cmd) {
      case "M":
      case "L":
      case "T":
        pares(1);
        break;
      case "S":
      case "Q":
        pares(2);
        break;
      case "C":
        pares(3);
        break;
      case "H":
        while (nums.length) {
          atual = [nums.shift() as number, atual[1]];
          pts.push(atual);
        }
        break;
      case "V":
        while (nums.length) {
          atual = [atual[0], nums.shift() as number];
          pts.push(atual);
        }
        break;
    }
  };
  for (const ficha of fichas) {
    if (/^[A-Z]$/.test(ficha)) {
      consumir();
      nums.length = 0;
      cmd = ficha;
      if (cmd === "Z") atual = inicio;
    } else nums.push(Number(ficha));
  }
  consumir();
  return pts;
}

/** Os pontos que contam para a caixa e os limites (o círculo e a elipse pelos extremos) */
export function pontosDaForma(f: FormaDaSilhueta): P[] {
  switch (f.forma) {
    case "curva":
      return pontosDoD(caminhoDaForma(f).d);
    case "poligono":
    case "linha":
      return f.pontos as P[];
    case "path":
      return pontosDoD(f.d);
    case "circulo":
      return [
        [f.c[0] - f.r, f.c[1] - f.r],
        [f.c[0] + f.r, f.c[1] + f.r],
      ];
    case "elipse":
      return [
        [f.c[0] - f.r[0], f.c[1] - f.r[1]],
        [f.c[0] + f.r[0], f.c[1] + f.r[1]],
      ];
    case "retangulo":
      return [f.pos as P, [f.pos[0] + f.tam[0], f.pos[1] + f.tam[1]]];
  }
}

export type CaixaDoElemento = { x0: number; x1: number; y0: number; y1: number };
export type MedidasDoElemento = CaixaDoElemento & { largura: number; altura: number; base: number };

const caixaDosPontos = (pts: ReadonlyArray<P>, folga = 0): CaixaDoElemento => ({
  x0: Math.min(...pts.map((q) => q[0])) - folga,
  x1: Math.max(...pts.map((q) => q[0])) + folga,
  y0: Math.min(...pts.map((q) => q[1])) - folga,
  y1: Math.max(...pts.map((q) => q[1])) + folga,
});

/** A caixa de uma forma (com metade da grossura no traço) */
export function caixaDaForma(f: FormaDaSilhueta): CaixaDoElemento {
  return caixaDosPontos(pontosDaForma(f), (caminhoDaForma(f).traco ?? 0) / 2);
}

const comMedidas = (c: CaixaDoElemento): MedidasDoElemento => ({ ...c, largura: c.x1 - c.x0, altura: c.y1 - c.y0, base: c.y1 });

/** A caixa do elemento parado (conservadora: entram os pontos de controle e a grossura do traço) */
export function medidasDoElemento(el: Pick<ElementoDaSilhueta, "formas">): MedidasDoElemento {
  const caixas = el.formas.map(caixaDaForma);
  return comMedidas({
    x0: Math.min(...caixas.map((c) => c.x0)),
    x1: Math.max(...caixas.map((c) => c.x1)),
    y0: Math.min(...caixas.map((c) => c.y0)),
    y1: Math.max(...caixas.map((c) => c.y1)),
  });
}

/**
 * As medidas dos elementos do kit, desenhados na origem (Paisagem.tsx, ELEMENTO_DO_KIT):
 * em unidades da pessoa (100 = a altura dela)
 */
export const MEDIDAS_DO_KIT: Record<ElementoDoKit, MedidasDoElemento> = {
  cruz: comMedidas({ x0: -51, x1: 51, y0: -180, y1: 0 }),
  cipreste: comMedidas({ x0: -38, x1: 38, y0: -260, y1: 0 }),
  oliveira: comMedidas({ x0: -175, x1: 175, y0: -235, y1: 0 }),
  palmeira: comMedidas({ x0: -105, x1: 250, y0: -420, y1: 0 }),
  barco: comMedidas({ x0: -58, x1: 58, y0: -128, y1: 0 }),
  pedra: comMedidas({ x0: -60, x1: 60, y0: -60, y1: 0 }),
  tenda: comMedidas({ x0: -100, x1: 100, y0: -104, y1: 0 }),
  capim: comMedidas({ x0: -30, x1: 28, y0: -56, y1: 0 }),
};
/** A camada em que cada elemento do kit nasce, quando a cena não diz */
const CAMADA_DO_KIT: Partial<Record<ElementoDoKit, CamadaDoElemento>> = { cipreste: "meio", oliveira: "meio", palmeira: "meio", barco: "meio" };

export const eDoKit = (tipo: string): tipo is ElementoDoKit => (ELEMENTOS_DO_KIT as readonly string[]).includes(tipo);

/** Um elemento pronto para desenhar: o do kit ou o criado, com as medidas e a camada sugerida */
export type DefDoElemento = { tipo: string; kit: ElementoDoKit | null; el: ElementoDaSilhueta | null; medidas: MedidasDoElemento; camada: CamadaDoElemento };

export function defDoElemento(tipo: string, proprios: ReadonlyMap<string, ElementoDaSilhueta>): DefDoElemento | null {
  if (eDoKit(tipo)) return { tipo, kit: tipo, el: null, medidas: MEDIDAS_DO_KIT[tipo], camada: CAMADA_DO_KIT[tipo] ?? "perto" };
  const el = proprios.get(tipo);
  if (!el) return null;
  return { tipo, kit: null, el, medidas: medidasDoElemento(el), camada: el.camada ?? "perto" };
}

/** Os elementos criados que passam no formato, pelo id (os quebrados ficam de fora: o conferir já deu erro) */
export function mapaDosElementos(lista: ReadonlyArray<unknown> | undefined): Map<string, ElementoDaSilhueta> {
  const mapa = new Map<string, ElementoDaSilhueta>();
  for (const bruto of lista ?? []) {
    const lido = elementoDaSilhuetaSchema.safeParse(bruto);
    if (lido.success && !eDoKit(lido.data.id) && !mapa.has(lido.data.id)) mapa.set(lido.data.id, lido.data);
  }
  return mapa;
}

// ---------- Os avisos para a modeladora ----------

const dentro = (a: CaixaDoElemento, b: CaixaDoElemento, folga = 2) => a.x0 >= b.x0 + folga && a.x1 <= b.x1 - folga && a.y0 >= b.y0 + folga && a.y1 <= b.y1 - folga;

export function avisosDoElemento(el: ElementoDaSilhueta): string[] {
  const avisos: string[] = [];
  const m = medidasDoElemento(el);
  if (m.base < -8) avisos.push(`flutuando: a base está em y = ${Math.round(m.base)} (o chão é y = 0); para ave ou estrela no céu use "sobe" na cena, não no desenho`);
  if (m.base > 8) avisos.push(`enterrado: a base está em y = ${Math.round(m.base)} (o chão é y = 0); suba o desenho`);
  if (Math.max(m.largura, m.altura) < 12) avisos.push(`minúsculo: ${Math.round(m.largura)} × ${Math.round(m.altura)} (a pessoa tem 100 de altura)`);
  const partes = el.partes ?? {};
  if ((el.categoria === "animal" || el.categoria === "criatura") && Object.keys(partes).length === 0)
    avisos.push("bicho sem nenhuma parte que mexe: dê ao menos a cabeça (pasta) e o rabo (balanca); pernas com anda");
  for (const nome of Object.keys(partes)) if (!el.formas.some((f) => f.parte === nome)) avisos.push(`a parte "${nome}" não tem nenhuma forma (tire ou use em "parte" de uma forma)`);
  // Detalhe por dentro: uma forma de tom silhueta inteira dentro de outra cheia de tom silhueta some (mesma cor)
  const cheias = el.formas.map((f, i) => ({ f, i, caixa: caixaDaForma(f) })).filter((x) => (x.f.tom ?? "silhueta") === "silhueta");
  for (const a of cheias) {
    const capa = cheias.find((b) => b.i !== a.i && !caminhoDaForma(b.f).traco && dentro(a.caixa, b.caixa));
    if (capa)
      avisos.push(`detalhe por dentro: a forma ${a.i + 1} (${a.f.forma}) fica dentro da forma ${capa.i + 1} e não aparece (é da mesma cor); tire, ponha para fora do contorno ou use tom "ceu"`);
  }
  if (el.camada === "longe")
    el.formas.forEach((f, i) => {
      const g = caminhoDaForma(f).traco;
      if (g !== undefined && g < 5) avisos.push(`a forma ${i + 1} é um traço de grossura ${g}: no longe some no celular (use 5 ou mais)`);
    });
  return avisos;
}

// ---------- O movimento das partes ----------

/** Unidades da Silhueta por metro do Mundo 3D (a pessoa: 1,7 m = 100) */
const UNIDADES_POR_METRO = 100 / 1.7;

/**
 * O movimento de uma parte no quadro `t` (o mesmo do Mundo 3D): giro em graus no
 * sentido da tela (o "pasta" de uma cabeça virada para +x desce), sobe em
 * unidades, escala e opacidade. `andando` (0 a 1) é quanto o elemento anda na
 * cena: a perna ("anda") só mexe andando.
 */
export function movimentoDaParte2d(parte: ParteDaSilhueta, t: number, andando: number) {
  const m = movimentoDaParte({ ...parte, eixo: "z", pivo: [0, 0, 0], forca: parte.forca ?? 0.3, vel: parte.vel ?? 1, fase: parte.fase ?? 0 }, t);
  // No 3D o giro em z é anti-horário com y para cima; na tela (y para baixo) é o contrário
  const giro = (-m.giro * 180) / Math.PI;
  if (parte.mov === "anda") return { giro: andando > 0 ? giro * andando : 0, sobe: 0, escala: 1, opacidade: 1 };
  if (parte.mov === "pisca") {
    // Apaga quase toda (no 3D a peça só escurece): a luz de aviso da torre
    const opacidade = 0.15 + 0.85 * Math.max(0, Math.sin((t / 30) * 3 * (parte.vel ?? 1) + (parte.fase ?? 0) * Math.PI * 2));
    return { giro: 0, sobe: 0, escala: 1, opacidade };
  }
  return { giro, sobe: m.sobe * UNIDADES_POR_METRO, escala: m.escala, opacidade: 1 };
}

// ---------- Onde o elemento fica na paisagem ----------

/**
 * Pixels do desenho por unidade, na escala 1 de cada camada. A pessoa de escala 1
 * tem 155 × 1,4 px (Paisagem: ALTURA_DA_PESSOA × ESCALA_DA_FIGURA): no perto, um
 * elemento de 100 unidades tem a altura exata da pessoa da composição. O meio, o
 * longe e a frente não dependem de onde a pessoa está (escala de referência 0,9).
 */
export const PX_DA_PESSOA = (155 * 1.4) / 100;
export const FATOR_DA_CAMADA: Record<CamadaDoElemento, number> = { perto: 1, meio: 0.42, longe: 0.22, frente: 1.6 };
/** O parallax de cada camada (o k das Camadas da Paisagem) */
export const K_DA_CAMADA: Record<CamadaDoElemento, number> = { perto: 1, meio: 0.7, longe: 0.4, frente: 1.35 };
const ESCALA_DE_REFERENCIA = 0.9;
/** Quanto o elemento afunda no chão (some a fresta entre o pé e a linha) */
const AFUNDA: Record<CamadaDoElemento, number> = { perto: 2, meio: 4, longe: 3, frente: 0 };
const XS_DO_MEIO = [300, 780, 540, 160, 920, 640];
const XS_DO_LONGE = [760, 320, 540, 160, 920, 640];

/** O pedido da cena já com a camada resolvida */
export type ElementoPosto = { def: DefDoElemento; camada: CamadaDoElemento; x?: number; escala?: number; virada?: 1 | -1; sobe?: number; anda?: [number, number] };

export type PosicaoDoElemento = {
  /** A origem do elemento (x = 0, y = 0 dele) no desenho */
  x: number;
  y: number;
  /** Pixels do desenho por unidade */
  px: number;
  virada: 1 | -1;
  /** O parallax da camada */
  k: number;
  /** O meio do elemento (x) no desenho */
  meio: number;
};

const linhaDaPessoa = (comp: Composicao) => comp.chao.pessoa ?? [[-200, comp.pessoa.y] as P, [1290, comp.pessoa.y] as P];

/** Quanto o chão sobe e desce embaixo do elemento (do pé de trás ao da frente) */
const desnivel = (linha: ReadonlyArray<P>, x: number, largura: number) => {
  const ys = [x - largura * 0.4, x, x + largura * 0.4].map((q) => chaoNo(linha, q));
  return Math.max(...ys) - Math.min(...ys);
};
/**
 * O chão embaixo do elemento: o mais baixo entre o pé de trás, o meio e o da frente.
 * Na encosta, o pé de cima afunda um pouco no morro, em vez de o de baixo flutuar no céu.
 */
export const chaoSob = (linha: ReadonlyArray<P>, x: number, largura: number) => Math.max(...[x - largura * 0.35, x, x + largura * 0.35].map((q) => chaoNo(linha, q)));

/**
 * Os x de reserva do meio e do longe, os mais planos primeiro (a ordem da lista desempata);
 * no meio, longe da pessoa (atrás dela as duas silhuetas se misturam)
 */
function xsPlanos(lista: number[], linha: ReadonlyArray<P>, largura: number, fugir: number | null) {
  const nota = (x: number) => Math.round(desnivel(linha, x, Math.max(60, largura)) / 12) + (fugir !== null && Math.abs(x - fugir) < 90 + largura / 2 ? 50 : 0);
  return lista.map((x, i) => ({ x, i, s: nota(x) })).sort((a, b) => a.s - b.s || a.i - b.i).map((q) => q.x);
}

/**
 * Onde cada elemento da cena fica no desenho (sem espelho), no progresso `p` (0 a
 * 1) da cena. Sem x: perto fica na frente de onde a pessoa olha (o 2º do outro
 * lado, o 3º mais longe; sem pessoa, o 1º no lugar dela), meio e longe nos x mais
 * planos da linha de chão, frente nas beiras. Com "anda", o x anda e o y segue o chão.
 */
export function posicoesDosElementos(comp: Composicao, lista: ReadonlyArray<ElementoPosto>, temPessoa: boolean, p: number): PosicaoDoElemento[] {
  const vezes: Record<CamadaDoElemento, number> = { perto: 0, meio: 0, longe: 0, frente: 0 };
  return lista.map((e) => {
    const camada = e.camada;
    const ordem = e.x === undefined ? vezes[camada]++ : 0;
    const m = e.def.medidas;
    const escalaDaPessoa = camada === "perto" ? comp.pessoa.escala : ESCALA_DE_REFERENCIA;
    const px = PX_DA_PESSOA * escalaDaPessoa * FATOR_DA_CAMADA[camada] * (e.escala ?? 1);
    const olhar = comp.pessoa.virada ?? 1;
    // Sem virada: quem anda olha para onde vai; o do perto olha para onde a pessoa olha
    const virada: 1 | -1 = e.virada ?? (e.anda && e.anda[0] !== 0 ? (e.anda[0] > 0 ? 1 : -1) : camada === "perto" ? olhar : 1);
    const largura = m.largura * px;
    const linha = camada === "perto" ? linhaDaPessoa(comp) : camada === "meio" ? comp.chao.meio : comp.chao.longe;
    let meio: number;
    if (e.x !== undefined) meio = e.x;
    else if (camada === "perto") {
      if (!temPessoa && ordem === 0) meio = comp.pessoa.x;
      else {
        const n = temPessoa ? ordem : ordem - 1;
        // Meia largura do elemento, meia largura da pessoa (uns 45 unidades com o manto) e uma folga
        const distancia = largura / 2 + 45 * PX_DA_PESSOA * comp.pessoa.escala + 25 + Math.floor(n / 2) * (largura + 40);
        const lados = n % 2 === 0 ? [olhar, -olhar] : [-olhar, olhar];
        // Na frente de onde a pessoa olha, mas sem cair fora da tela, na encosta ou num chão de outra
        // altura (o mar, o pé do penhasco): procura dos dois lados, um pouco mais longe a cada passo,
        // e fica com o lugar de nota menor (a ordem desempata: a frente e o mais perto primeiro)
        let melhor = { x: comp.pessoa.x + lados[0] * distancia, nota: Infinity };
        lados.forEach((lado, l) => {
          for (let mais = 0; mais <= 320; mais += 40) {
            const x = comp.pessoa.x + lado * (distancia + mais);
            const fora = Math.max(0, 40 - (x - largura / 2), x + largura / 2 - 1040);
            const nota = fora * 3 + desnivel(linha, x, largura) + Math.abs(chaoNo(linha, x) - comp.pessoa.y) * 0.6 + mais * 0.15 + l * 25;
            if (nota < melhor.nota) melhor = { x, nota };
          }
        });
        meio = melhor.x;
      }
    } else if (camada === "meio") meio = xsPlanos(XS_DO_MEIO, linha, largura, temPessoa ? comp.pessoa.x : null)[ordem % XS_DO_MEIO.length];
    else if (camada === "longe") meio = xsPlanos(XS_DO_LONGE, linha, largura, null)[ordem % XS_DO_LONGE.length];
    else meio = [90, 990][ordem % 2];
    if (e.anda) meio += e.anda[0] * p;
    const chao = camada === "frente" ? 1960 : chaoSob(linha, meio, largura) + AFUNDA[camada];
    const y = chao + (e.anda ? e.anda[1] * p : 0) - (e.sobe ?? 0) * px;
    // A origem: o meio da caixa cai no x pedido
    const x = meio - ((m.x0 + m.x1) / 2) * px * virada;
    return { x, y, px, virada, k: K_DA_CAMADA[camada], meio };
  });
}
