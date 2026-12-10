// Lugares criados pela equipe (09/12/2026): o planeta vermelho, a floresta de
// pinheiros, a estação espacial, a cidade de neon... qualquer lugar que a história
// pede e que não está entre os 11 do kit. Sem código: o lugar parte de uma "base"
// (um dos 11, que dá a estrutura: rio, mar, estrada, castelo, sala, a roupa e os
// figurantes) e troca a paleta (chão, céu, névoa, luz, montanhas, plantas, casas,
// astros) e espalha objetos (do kit, os embutidos no lugar ou os de objetosProprios)
// fora do palco e do caminho da câmera. A modeladora cria e o que uma conta cria
// fica na biblioteca do Postaí (espécie "lugar") para as próximas.
// Sem React: o molde, o conferir, o npm run objeto e o npm run objetos usam a mesma regra.

import * as THREE from "three";
import { z } from "zod";
import { ACESSORIOS, AMBIENTES, FIGURINOS, HORAS, PALETAS, sementeDoTexto, type Ambiente, type Hora, type Paleta } from "./ambientes.ts";
import { sorteio } from "./animacao.ts";
import { OBJETOS } from "./nomes-dos-objetos.ts";
import { medidasDoObjeto, objetoDePecasSchema, type ObjetoDePecas } from "./pecas.ts";

export const LIMITES_DO_LUGAR = { objetos: 4, espalhar: 6, fixos: 12, quantos: 24, perto: 4, pecasEspalhadas: 1500, pecasPorCopia: 40, bytes: 60000, astros: 3 } as const;

const cor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "cor em #RRGGBB");
const idDoLugar = z.string().regex(/^(?!.*--)[a-z0-9][a-z0-9-]{1,39}$/, 'id em minúsculas, sem acento, com hífen simples (ex.: "planeta-vermelho")');

/** As zonas do espalhar, em metros (o palco fica em x -4,5 a 4,5 e z -3 a 7,5; a câmera vem de z positivo) */
export const ZONAS = {
  fundo: { x: [-30, 30], z: [-40, -12] },
  lados: { x: [7, 16], z: [-4, 8], dosDoisLados: true },
  longe: { x: [-60, 60], z: [-80, -40] },
  perto: { x: [4.5, 8], z: [-2, 5], dosDoisLados: true },
} as const;
export type Zona = keyof typeof ZONAS;
/** Num lugar fechado (base salao), as zonas ficam dentro da sala (34 × 32 m, com as colunas em x ±6,5) */
export const ZONAS_DA_SALA: Record<Zona, { x: readonly [number, number]; z: readonly [number, number]; dosDoisLados?: boolean }> = {
  fundo: { x: [-13, 13], z: [-13.5, -7] },
  lados: { x: [8, 15], z: [-12, 9], dosDoisLados: true },
  longe: { x: [-13, 13], z: [-13.5, -10] },
  perto: { x: [4.5, 5.6], z: [-2, 5], dosDoisLados: true },
};

const salaSchema = z
  .object({
    parede: cor,
    chao: cor,
    linhas: cor.describe("As linhas das lajotas do chão"),
    tapete: z.union([cor, z.null()]).describe("null = sem tapete"),
    colunas: z.union([cor, z.null()]).describe("null = sem colunas"),
    tochas: z.union([cor, z.null()]).describe("A luz nas colunas (tocha, lâmpada, cristal); null = apagadas"),
    trono: z.boolean(),
    estandartes: z.union([cor, z.null()]),
    janela: z.enum(["estrelas", "ceu", "nenhuma"]).describe("Uma janela grande na parede do fundo"),
    luz: cor.describe("A cor da luz da sala (quente na corte, fria numa nave)"),
  })
  .partial();
export type Sala = z.infer<typeof salaSchema>;

export const lugarProprioSchema = z
  .object({
    especie: z.literal("lugar").optional(),
    id: idDoLugar,
    nome: z.string().trim().min(1).max(40),
    base: z.enum(AMBIENTES).describe("De onde vêm a estrutura (rio, mar, estrada, castelo, sala), a roupa, os figurantes e a placa"),
    descricao: z.string().max(200).optional(),
    etiquetas: z.array(z.string().min(1).max(30)).max(12).optional(),
    hora: z.enum(HORAS).optional().describe("A hora deste lugar (a cidade de neon: noite); sem isso, a do roteiro"),
    chao: z.object({ cor, margem: cor, luz: cor, textura: z.enum(["manchas", "rachado", "pedras", "liso"]) }).partial().optional(),
    ceu: z
      .object({
        topo: cor,
        horizonte: cor,
        nevoa: cor,
        nevoaPerto: z.number().min(2).max(80),
        nevoaLonge: z.number().min(20).max(300),
        nuvens: z.union([cor, z.literal(false)]),
        estrelas: z.boolean(),
        astros: z
          .array(
            z.object({
              cor,
              tamanho: z.number().min(0.5).max(20).describe("1 = uma estrela grande; 6 = uma lua; 15 = um planeta enorme"),
              onde: z.tuple([z.number().min(-60).max(60), z.number().min(5).max(70)]).describe("[graus para a direita, graus de altura] vistos de onde a câmera costuma estar"),
              brilho: z.boolean().optional().describe("Um halo em volta (sol, lua cheia)"),
            }),
          )
          .max(LIMITES_DO_LUGAR.astros),
      })
      .partial()
      .optional(),
    luz: z.object({ sol: cor, forcaDoSol: z.number().min(0).max(4), ceu: cor, forcaDoCeu: z.number().min(0).max(2), contraluz: cor }).partial().optional(),
    montanhas: z.object({ cor, baixas: z.boolean(), quantas: z.number().int().min(0).max(16) }).partial().optional(),
    plantas: z.enum(["arvores", "pinheiros", "palmeiras", "redondas", "caatinga", "nenhuma"]).optional(),
    maisPlantas: z.boolean().optional().describe("Mais plantas no fundo (floresta, mata fechada)"),
    corDasPlantas: cor.optional(),
    grama: z.union([cor, z.null()]).optional().describe("A cor da grama em 3D na frente; null = sem grama"),
    casas: z.enum(["barro", "palha", "coloridas", "taipa", "predios", "nenhuma"]).optional(),
    janelas: cor.optional().describe("A cor das janelas acesas dos prédios (brilham de noite)"),
    pedras: z.boolean().optional(),
    rio: z.boolean().optional(),
    tendas: z.boolean().optional(),
    muralha: z.boolean().optional(),
    sala: salaSchema.optional().describe("Só com base salao: a sala (nave, igreja, caverna, palácio...)"),
    objetos: z.array(objetoDePecasSchema).max(LIMITES_DO_LUGAR.objetos).optional().describe("Os objetos feitos de peças que só este lugar usa (vão junto na biblioteca)"),
    espalhar: z
      .array(
        z.object({
          tipo: z.string().min(1).describe("Um objeto do kit, de objetos (acima) ou de objetosProprios do roteiro"),
          quantos: z.number().int().min(1).max(LIMITES_DO_LUGAR.quantos),
          onde: z.enum(["fundo", "lados", "longe", "perto"]),
          escala: z.union([z.number().min(0.3).max(4), z.tuple([z.number().min(0.3).max(4), z.number().min(0.3).max(4)])]).default(1),
          giro: z.enum(["livre", "frente"]).default("livre"),
        }),
      )
      .max(LIMITES_DO_LUGAR.espalhar)
      .optional(),
    fixos: z
      .array(z.object({ tipo: z.string().min(1), onde: z.tuple([z.number().min(-90).max(90), z.number().min(-90).max(30)]), escala: z.number().min(0.3).max(4).default(1), giro: z.number().default(0).describe("Graus") }))
      .max(LIMITES_DO_LUGAR.fixos)
      .optional(),
    roupa: z.object({ figurino: z.enum(FIGURINOS), acessorio: z.enum(ACESSORIOS) }).partial().optional(),
    figurantes: z.boolean().optional(),
    placa: z.enum(["cidade", "rua", "aviso", "loja", "madeira"]).optional(),
  })
  .superRefine((l, ctx) => {
    if ((AMBIENTES as readonly string[]).includes(l.id)) ctx.addIssue({ code: "custom", path: ["id"], message: `"${l.id}" já é um lugar do kit (use ele direto em cenario.ambiente ou em lugar)` });
    if (l.sala && l.base !== "salao") ctx.addIssue({ code: "custom", path: ["sala"], message: 'sala só com base "salao" (o lugar fechado)' });
    for (const [i, o] of (l.objetos ?? []).entries())
      if ((OBJETOS as readonly string[]).includes(o.id)) ctx.addIssue({ code: "custom", path: ["objetos", i, "id"], message: `"${o.id}" já é um objeto do kit (use outro id)` });
    const bytes = JSON.stringify(l).length;
    if (bytes > LIMITES_DO_LUGAR.bytes) ctx.addIssue({ code: "custom", message: `o lugar tem ${bytes} letras (até ${LIMITES_DO_LUGAR.bytes}): use objetos com menos peças` });
  });

export type LugarProprio = z.infer<typeof lugarProprioSchema>;
type Espalhar = NonNullable<LugarProprio["espalhar"]>[number];
type Fixo = NonNullable<LugarProprio["fixos"]>[number];

export type ExtrasDoLugar = {
  objetos: ObjetoDePecas[];
  espalhar: Espalhar[];
  fixos: Fixo[];
  roupa?: LugarProprio["roupa"];
  figurantes?: boolean;
  placa?: LugarProprio["placa"];
};

export type LugarResolvido = {
  id: string;
  /** O lugar do kit de onde vem a estrutura (o próprio id, se for do kit) */
  base: Ambiente;
  paleta: Paleta;
  hora?: Hora;
  /** Criado pela equipe (lugaresProprios)? */
  proprio: boolean;
  extras: ExtrasDoLugar;
};

export const ehLugarDoKit = (id: string): id is Ambiente => (AMBIENTES as readonly string[]).includes(id);

const hsl = (hex: string) => {
  const c = { h: 0, s: 0, l: 0 };
  new THREE.Color(hex).getHSL(c);
  return c;
};

/** A paleta do lugar: a da base, com o que o lugar troca */
export function paletaDoLugar(l: LugarProprio): Paleta {
  const b = PALETAS[l.base];
  const p: Paleta = { ...b, montanhas: { ...b.montanhas } };
  if (l.chao?.cor) p.chao = l.chao.cor;
  if (l.chao?.margem) p.margem = l.chao.margem;
  if (l.chao?.luz) p.luzDoChao = l.chao.luz;
  if (l.chao?.textura) p.textura = l.chao.textura;
  const ceu = l.ceu ?? {};
  if (ceu.topo) {
    p.ceuTopo = ceu.topo;
    p.ceu = ceu.topo;
  }
  // A névoa da cor do horizonte (o fundo se funde no céu), a não ser que o lugar diga outra
  if (ceu.horizonte) p.horizonte = ceu.horizonte;
  if (ceu.nevoa || ceu.horizonte) p.nevoa = ceu.nevoa ?? ceu.horizonte ?? b.nevoa;
  if (ceu.nevoaPerto !== undefined) p.nevoaPerto = ceu.nevoaPerto;
  if (ceu.nevoaLonge !== undefined) p.nevoaLonge = Math.max(ceu.nevoaLonge, (ceu.nevoaPerto ?? 22) + 10);
  if (ceu.nuvens !== undefined) p.nuvens = ceu.nuvens;
  if (ceu.estrelas !== undefined) p.estrelas = ceu.estrelas;
  if (ceu.astros?.length) p.astros = ceu.astros;
  if (l.luz) p.luz = { ...l.luz };
  if (l.luz?.sol) p.luzDoSol = l.luz.sol;
  if (l.montanhas?.cor) {
    const m = hsl(l.montanhas.cor);
    // O kit sorteia a luz de cada montanha entre luz e luz + 0,1: a cor pedida fica no meio
    p.montanhas = { ...p.montanhas, matiz: m.h, saturacao: m.s, luz: Math.max(0, m.l - 0.05) };
  }
  if (l.montanhas?.baixas !== undefined) p.montanhas.baixas = l.montanhas.baixas;
  if (l.montanhas?.quantas !== undefined) p.quantasMontanhas = l.montanhas.quantas;
  if (l.plantas) p.plantas = l.plantas;
  if (l.corDasPlantas) p.corDasPlantas = l.corDasPlantas;
  if (l.maisPlantas) p.maisPlantas = true;
  if (l.grama !== undefined) p.grama = l.grama === null ? null : hsl(l.grama).h;
  if (l.casas) p.casas = l.casas === "nenhuma" ? null : l.casas;
  if (l.janelas) p.janelas = l.janelas;
  if (l.pedras !== undefined) p.pedras = l.pedras;
  if (l.rio !== undefined) p.rio = l.rio;
  if (l.tendas !== undefined) p.tendas = l.tendas;
  if (l.muralha !== undefined) p.muralha = l.muralha;
  if (l.sala) p.sala = { ...l.sala };
  return p;
}

const SEM_EXTRAS: ExtrasDoLugar = { objetos: [], espalhar: [], fixos: [] };

/**
 * O lugar pelo id: um dos 11 do kit (a paleta de sempre, igual) ou um dos lugares
 * próprios do roteiro. Um id desconhecido vira o campo (nunca quebra o render; o
 * conferir acusa como erro da modeladora).
 */
export function resolverLugar(id: string, proprios: readonly LugarProprio[] = []): LugarResolvido {
  if (ehLugarDoKit(id)) return { id, base: id, paleta: PALETAS[id], proprio: false, extras: SEM_EXTRAS };
  const l = proprios.find((x) => x.id === id);
  if (!l) return { id, base: "campo", paleta: PALETAS.campo, proprio: false, extras: SEM_EXTRAS };
  return {
    id,
    base: l.base,
    paleta: paletaDoLugar(l),
    hora: l.hora,
    proprio: true,
    extras: { objetos: l.objetos ?? [], espalhar: l.espalhar ?? [], fixos: l.fixos ?? [], roupa: l.roupa, figurantes: l.figurantes, placa: l.placa },
  };
}

/** Os tipos que o lugar espalha ou fixa e que não vêm com ele (do kit ou de objetosProprios) */
export function objetosDoLugar(l: Pick<LugarProprio, "objetos" | "espalhar" | "fixos">): string[] {
  const embutidos = new Set((l.objetos ?? []).map((o) => o.id));
  return [...new Set([...(l.espalhar ?? []), ...(l.fixos ?? [])].map((e) => e.tipo))].filter((t) => !embutidos.has(t) && !(OBJETOS as readonly string[]).includes(t));
}

/** A largura e o fundo do chão que os objetos do kit ocupam (os mesmos da sombra de contato), e quantas peças valem */
const MEDIDAS_DO_KIT: Record<string, [number, number]> = {
  ovelha: [1.0, 0.6],
  cordeiro: [0.7, 0.42],
  altar: [1.3, 1.1],
  "altar-com-fogo": [1.3, 1.1],
  fogueira: [1.0, 0.9],
  "cesto-de-frutos": [0.6, 0.5],
  "feixe-de-trigo": [0.5, 0.45],
  cajado: [0.35, 0.3],
  serpente: [0.9, 0.5],
  jarro: [0.45, 0.4],
  "arvore-com-frutos": [1.8, 1.6],
  "pedra-grande": [1.7, 1.3],
  "caixinha-de-alianca": [0.8, 0.7],
  buque: [0.8, 0.7],
  bolo: [0.8, 0.7],
  presente: [0.6, 0.55],
  "terno-no-cabide": [0.7, 0.6],
};

export type MedidaParaEspalhar = { raio: number; pecas: number };

/** O raio no chão e o número de peças de um tipo (do kit ou feito de peças); null = não existe */
export function medidaDoTipo(tipo: string, objetos: ReadonlyMap<string, ObjetoDePecas>): MedidaParaEspalhar | null {
  const o = objetos.get(tipo);
  if (o) {
    const m = medidasDoObjeto(o);
    return { raio: Math.max(0.2, Math.max(m.largura, m.fundo) / 2), pecas: o.pecas.length };
  }
  const k = MEDIDAS_DO_KIT[tipo];
  // Os do kit são desenhados um por um (não juntam): valem 8 peças cada
  return k ? { raio: Math.max(k[0], k[1]) / 2, pecas: 8 } : null;
}

/** Uma cópia no chão; `fixo`: veio de "fixos" (são poucos: as partes mexem, como as teclas que piscam) */
export type Espalhado = { tipo: string; x: number; z: number; escala: number; giro: number; fixo?: boolean };

const NO_PALCO = (x: number, z: number) => Math.abs(x) < 4.5 && z > -3 && z < 7.5;

/**
 * Onde cada cópia fica: sorteio com a semente do episódio e do lugar (o mesmo vídeo,
 * os mesmos lugares). Confere os 4 cantos da caixa no `livre` (o caminho da câmera, o
 * rio, o mar), fica fora do palco (a não ser "perto", que é na beira dele), a 1,5 m de
 * quem está em cena ou de um objeto do roteiro e sem encavalar em outra cópia. Para
 * quando as peças somadas passam de 1.500 (o render por software continua leve).
 */
export function espalharNoLugar(
  l: Pick<LugarProprio, "id" | "espalhar" | "fixos">,
  opcoes: {
    semente: number;
    livre?: (x: number, z: number) => boolean;
    ocupados?: ReadonlyArray<readonly [number, number]>;
    medida: (tipo: string) => MedidaParaEspalhar | null;
    /** Lugar fechado: espalha dentro da sala */
    interior?: boolean;
  },
): Espalhado[] {
  const livre = opcoes.livre ?? (() => true);
  const ocupados = opcoes.ocupados ?? [];
  const lista: Array<Espalhado & { raio: number }> = [];
  let pecas = 0;
  // Os fixos primeiro (o lugar escolheu onde): só saem do caminho da câmera
  for (const f of l.fixos ?? []) {
    const m = opcoes.medida(f.tipo);
    if (!m) continue;
    const raio = m.raio * f.escala;
    const [x, z] = f.onde;
    if (!livre(x, z) || pecas + m.pecas > LIMITES_DO_LUGAR.pecasEspalhadas) continue;
    pecas += m.pecas;
    lista.push({ tipo: f.tipo, x, z, escala: f.escala, giro: (f.giro * Math.PI) / 180, raio, fixo: true });
  }
  let pertoUsados = 0;
  (l.espalhar ?? []).forEach((e, k) => {
    const m = opcoes.medida(e.tipo);
    if (!m) return;
    const zona: { x: readonly [number, number]; z: readonly [number, number]; dosDoisLados?: boolean } = (opcoes.interior ? ZONAS_DA_SALA : ZONAS)[e.onde];
    const r = sorteio(opcoes.semente + sementeDoTexto(`${l.id}:${k}`));
    const quantos = e.onde === "perto" ? Math.min(e.quantos, LIMITES_DO_LUGAR.perto - pertoUsados) : e.quantos;
    let postos = 0;
    for (let tentativa = 0; tentativa < quantos * 10 && postos < quantos; tentativa++) {
      const escala = typeof e.escala === "number" ? e.escala : e.escala[0] + r() * (e.escala[1] - e.escala[0]);
      const lado = zona.dosDoisLados ? (r() < 0.5 ? -1 : 1) : 1;
      const x = lado * (zona.x[0] + r() * (zona.x[1] - zona.x[0]));
      const z = zona.z[0] + r() * (zona.z[1] - zona.z[0]);
      const giroLivre = r() * Math.PI * 2;
      const raio = m.raio * escala;
      if (pecas + m.pecas > LIMITES_DO_LUGAR.pecasEspalhadas) return;
      if (e.onde !== "perto" && NO_PALCO(x, z)) continue;
      if (![[0, 0], [raio, raio], [-raio, raio], [raio, -raio], [-raio, -raio]].every(([dx, dz]) => livre(x + dx, z + dz))) continue;
      if (ocupados.some(([ox, oz]) => Math.hypot(ox - x, oz - z) < 1.5 + raio)) continue;
      if (lista.some((o) => Math.hypot(o.x - x, o.z - z) < 0.6 * (o.raio + raio))) continue;
      // "frente": virado para onde a câmera costuma estar (na frente do palco), sem virar demais
      const giro = e.giro === "frente" ? Math.max(-0.6, Math.min(0.6, Math.atan2(-x, 12 - z) * 0.7)) : giroLivre;
      lista.push({ tipo: e.tipo, x, z, escala, giro, raio });
      pecas += m.pecas;
      postos++;
    }
    if (e.onde === "perto") pertoUsados += postos;
  });
  return lista.map((o) => ({ tipo: o.tipo, x: o.x, z: o.z, escala: o.escala, giro: o.giro, ...(o.fixo && { fixo: true }) }));
}

/** A luz de uma cor como a gente vê (0 a 1, em sRGB), para o contraste entre o chão e o horizonte */
const luzDe = (hex: string) => {
  const c = { h: 0, s: 0, l: 0 };
  new THREE.Color(hex).getHSL(c, THREE.SRGBColorSpace);
  return c.l;
};

/** O que está estranho no lugar (não impede de usar; a modeladora corrige) */
export function avisosDoLugar(l: LugarProprio, conhecidos: Iterable<string> = []): string[] {
  const avisos: string[] = [];
  const p = paletaDoLugar(l);
  const horizonte = p.horizonte ?? p.nevoa;
  if (!p.interior && Math.abs(luzDe(p.chao) - luzDe(horizonte)) < 0.08)
    avisos.push(`o chão (${p.chao}) e o horizonte (${horizonte}) têm quase a mesma luz: a pessoa não se destaca do fundo (escureça o chão)`);
  const cores = JSON.stringify({ ...l, objetos: undefined }).match(/#[0-9a-fA-F]{6}/g) ?? [];
  if (cores.some((c) => c.toUpperCase() === "#000000")) avisos.push("preto puro: fica um buraco na tela (de noite, use #1E2230)");
  if (cores.some((c) => c.toUpperCase() === "#FFFFFF")) avisos.push("branco puro: estoura na luz (use #F2F4F7)");
  if (l.ceu?.nevoaLonge !== undefined && l.ceu.nevoaLonge < 40) avisos.push(`nevoaLonge ${l.ceu.nevoaLonge}: o fundo some todo (use 40 ou mais; para neblina de verdade, o acontecimento "nevoa")`);
  if (l.base === "salao" && !l.sala) avisos.push('base salao sem "sala": sai o salão do trono do kit (escreva a sala: parede, chão, colunas, luz)');
  const perto = (l.espalhar ?? []).filter((e) => e.onde === "perto").reduce((s, e) => s + e.quantos, 0);
  if (perto > LIMITES_DO_LUGAR.perto) avisos.push(`${perto} objetos "perto" (até ${LIMITES_DO_LUGAR.perto}: o resto não sai; perto demais tapa as pessoas)`);
  const objetos = new Map((l.objetos ?? []).map((o) => [o.id, o]));
  const sabidos = new Set<string>([...conhecidos, ...objetos.keys(), ...OBJETOS]);
  for (const e of [...(l.espalhar ?? []), ...(l.fixos ?? [])]) if (!sabidos.has(e.tipo)) avisos.push(`"${e.tipo}" não existe (nem no kit, nem nos objetos do lugar): crie com a modeladora (espécie objeto)`);
  for (const [id, o] of objetos)
    if (o.pecas.length > LIMITES_DO_LUGAR.pecasPorCopia && (l.espalhar ?? []).some((e) => e.tipo === id))
      avisos.push(`"${id}" tem ${o.pecas.length} peças e é espalhado: use até ${LIMITES_DO_LUGAR.pecasPorCopia} (aparece muitas vezes)`);
  const pecas = (l.espalhar ?? []).reduce((s, e) => s + e.quantos * (objetos.get(e.tipo)?.pecas.length ?? 8), 0);
  if (pecas > LIMITES_DO_LUGAR.pecasEspalhadas) avisos.push(`uns ${pecas} pedaços espalhados (até ${LIMITES_DO_LUGAR.pecasEspalhadas}: o que passar não sai); espalhe menos`);
  return avisos;
}
