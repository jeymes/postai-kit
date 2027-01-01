import * as THREE from "three";
import { z } from "zod";
import type { TipoSom } from "../../componentes/audio/Som";
import { PALETAS, type Ambiente, type LuzDaHora } from "./ambientes.ts";
import { sorteio } from "./animacao.ts";
import { quadroDaAcao } from "./atuacao.ts";
import type { Ponto } from "./camera.ts";
import { planejarFilmagem, type CenaDoPlano, type EntradaDoPlano } from "./plano.ts";

// Os acontecimentos do Mundo 3D (09/12/2026): chuva, tempestade, neve, poeira, fogo,
// explosão, fumaça, névoa, enchente, terremoto, raio, arco-íris, meteoros, escurecer e
// clarear, no campo "eventos" de cada cena. A equipe escreve só DADOS (o tipo, a palavra da
// fala, a força e onde); o kit desenha (Eventos3D.tsx) e muda o céu, a névoa e a luz do
// mundo (Mundo.tsx) pelo "clima" de cada quadro.
//
// Aqui fica só a conta, sem React: o molde e o conferir calculam igual. Tudo é função do
// quadro e da semente (nada de Math.random): o mesmo quadro sai sempre igual, em qualquer
// aba do render.

export const TIPOS_DE_EVENTO = [
  "chuva",
  "tempestade",
  "neve",
  "poeira",
  "fogo",
  "explosao",
  "fumaca",
  "nevoa",
  "enchente",
  "terremoto",
  "raio",
  "arco-iris",
  "meteoros",
  "escurecer",
  "clarear",
] as const;
export type TipoDeEvento = (typeof TIPOS_DE_EVENTO)[number];

/** Usam "onde" (um ponto no chão); os outros valem para o lugar inteiro */
export const COM_ONDE: readonly TipoDeEvento[] = ["fogo", "explosao", "fumaca", "raio", "terremoto"];
/** Ficam até o lugar mudar (ou até um oposto: clarear apaga o escurecer; enchente com forca 0 baixa a água) */
export const PERSISTEM: readonly TipoDeEvento[] = ["escurecer", "clarear", "enchente"];
/** Não aparecem em lugar fechado (o salão): ficam só o som e a luz */
export const SO_AO_AR_LIVRE: readonly TipoDeEvento[] = ["chuva", "tempestade", "neve", "poeira", "raio", "arco-iris", "meteoros"];
/** Acontecem num instante (o clarão e o tremor); o resto entra e sai devagar */
const IMPULSO: readonly TipoDeEvento[] = ["explosao", "raio"];

/**
 * Os limites (o render da nuvem é por software, pixel por pixel: transparência sobreposta
 * e luz a mais custam caro). claraoMaximo: a opacidade do clarão na tela;
 * quadrosEntreClaroes: no mínimo 1 s entre dois clarões (quem é sensível a luz piscando)
 */
export const LIMITES_DOS_EVENTOS = { porCena: 4, juntos: 3, particulas: 1500, fumaca: 40, luzes: 1, claraoMaximo: 0.35, quadrosEntreClaroes: 30 } as const;

const palavraOuSegundos = z.union([z.string().min(1), z.number().min(0)]);

export const eventoSchema = z.object({
  tipo: z
    .enum(TIPOS_DE_EVENTO)
    .describe(
      "chuva, tempestade (chuva, vento, raios longe e céu escuro), neve, poeira (vento de areia), fogo, explosao, fumaca, nevoa, enchente (a água sobe), terremoto (o chão treme e racha), raio (cai num ponto), arco-iris, meteoros (estrelas cadentes), escurecer (o céu fecha) ou clarear (o sol volta)",
    ),
  em: palavraOuSegundos.optional().describe("A palavra da fala em que começa (ou os segundos desde o começo da cena); sem isso, no começo da cena"),
  ate: palavraOuSegundos.optional().describe("A palavra (ou os segundos) em que acaba, sumindo em 20 quadros; sem isso, no fim da cena"),
  forca: z
    .preprocess((v) => (typeof v === "number" && v > 1 ? 1 : v), z.number().min(0).max(1).default(0.6)).describe("0,1 a 1 (0 para o mesmo tipo que vinha de antes: a chuva para, a água baixa)"),
  onde: z
    .union([z.tuple([z.number(), z.number()]), z.string().min(1)])
    .optional()
    .describe("Fogo, explosão, fumaça, raio e terremoto: [x, z] no chão, o id de um personagem ou o tipo de um objeto da cena; sem isso, atrás e ao lado do foco"),
  cor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional()
    .describe("A cor da fumaça, da névoa, da poeira ou do fogo (azul ou verde: fogo de magia)"),
  cresce: z.boolean().optional().describe("Fogo: começa pequeno e se espalha"),
  continua: z.boolean().optional().describe("Segue nas cenas seguintes até o lugar mudar (ou até o mesmo tipo vir com forca 0)"),
  som: z.boolean().optional().describe("O som do acontecimento (padrão: ligado)"),
});
export type Evento = z.infer<typeof eventoSchema>;

/** O campo da cena (Mundo3D.tsx): até 4 por cena */
export const eventosDaCenaSchema = z
  .array(eventoSchema)
  .max(LIMITES_DOS_EVENTOS.porCena)
  .optional()
  .describe("Acontecimentos na palavra da fala (chuva, fogo, explosão, enchente...): o kit desenha e muda o céu e a luz");

/** Quantos quadros cada tipo leva para chegar na força (a entrada) e para sumir (a saída) */
const ENTRADA: Record<TipoDeEvento, number> = {
  chuva: 45,
  tempestade: 45,
  neve: 60,
  poeira: 45,
  fogo: 20,
  explosao: 3,
  fumaca: 20,
  nevoa: 60,
  enchente: 90,
  terremoto: 10,
  raio: 1,
  "arco-iris": 45,
  meteoros: 30,
  escurecer: 45,
  clarear: 45,
};
const SAIDA = (tipo: TipoDeEvento) => (tipo === "enchente" ? 60 : 20);

export type EventoNoTempo = {
  tipo: TipoDeEvento;
  /** O quadro em que começa */
  inicio: number;
  /** O quadro em que já sumiu (a saída vai de fim - saida até fim) */
  fim: number;
  saida: number;
  /** A força de onde começa (o mesmo tipo que já vinha, sem cair a zero no meio) */
  de: number;
  forca: number;
  onde: [number, number] | null;
  cor: string | null;
  cresce: boolean;
  som: boolean;
  /** A cena de onde veio (0 = a primeira) */
  cena: number;
  semente: number;
  /** Num lugar fechado: chuva, neve, raio etc. não são desenhados (fica o som e a luz) */
  dentro: boolean;
  /** Até onde ficam as marcas (a rachadura, os destroços, a neve no chão): a troca de lugar */
  ateOLugar: number;
  /** Tempestade: os quadros dos raios longe */
  raios: number[];
  /** O clarão na tela (falso quando outro clarão veio há menos de 1 s) */
  clarao: boolean;
};

/** O que o planejamento precisa saber do roteiro (o molde e o conferir passam o mesmo) */
export type ContextoDosEventos = {
  /** [x, z] de um personagem ou de um objeto da cena (null: não existe) */
  ondeDe: (id: string, quadro: number) => [number, number] | null;
  /** [x, z] do foco da cena n (o personagem, o meio da multidão, a ponte ou o objeto) */
  focoDe: (n: number) => [number, number];
  lugarDaCena: (n: number) => string;
  /** A cena n é num lugar fechado (o salão)? */
  interior: (n: number) => boolean;
  /** De que lado a câmera olha na cena n (1: de x positivo): o padrão do "onde" fica no plano */
  ladoDe?: (n: number) => number;
};

type PalavraNaLinha = { texto: string; inicio: number; fim: number };
export type TrechoDosEventos = { inicio: number; fim: number; palavras: PalavraNaLinha[]; cena: { eventos?: unknown; foco?: string } };

/** O mesmo número da semente para o mesmo texto */
const misturar = (a: number, b: number) => ((Math.imul(a ^ (b + 0x9e3779b9), 2654435761) >>> 0) % 2147483647) + 1;

/**
 * Os acontecimentos do vídeo no tempo: a palavra vira quadro (a mesma conta das ações),
 * "continua" e os que persistem seguem até o lugar mudar, um evento do mesmo tipo com
 * forca 0 desliga o de antes (clarear desliga o escurecer e a tempestade), e o mesmo tipo
 * que chega de novo emenda sem cair a zero no meio.
 */
export function planejarEventos(linha: TrechoDosEventos[], ctx: ContextoDosEventos, semente: number): EventoNoTempo[] {
  if (!linha.some((t) => Array.isArray(t.cena.eventos) && t.cena.eventos.length)) return [];
  const fimDoVideo = linha[linha.length - 1].fim;
  const fimDoLugar = (n: number) => {
    let k = n;
    while (k + 1 < linha.length && ctx.lugarDaCena(k + 1) === ctx.lugarDaCena(n)) k++;
    return linha[k].fim;
  };
  const lista: EventoNoTempo[] = [];
  /** Os de um destes tipos que estão valendo no quadro q acabam ali (somem na saída do tipo) */
  const parar = (tipos: readonly TipoDeEvento[], q: number) => {
    for (const a of lista) {
      if (!tipos.includes(a.tipo) || a.inicio > q || a.fim <= q) continue;
      const s = SAIDA(a.tipo);
      if (q + s < a.fim) {
        a.fim = q + s;
        a.saida = s;
      }
    }
  };
  linha.forEach((t, n) => {
    const brutos = Array.isArray(t.cena.eventos) ? t.cena.eventos.slice(0, LIMITES_DOS_EVENTOS.porCena) : [];
    brutos.forEach((bruto, k) => {
      const lido = eventoSchema.safeParse(bruto);
      if (!lido.success) return;
      const e = lido.data;
      const inicio = e.em !== undefined ? (quadroDaAcao(t, e.em) ?? t.inicio) : t.inicio;
      // forca 0: só desliga o mesmo tipo que vinha de antes
      if (e.forca <= 0) {
        parar([e.tipo], inicio);
        return;
      }
      // O sol volta: acaba o céu fechado e a tempestade
      if (e.tipo === "clarear") parar(["escurecer", "tempestade"], inicio);
      const ateOLugar = fimDoLugar(n);
      const persiste = Boolean(e.continua) || PERSISTEM.includes(e.tipo);
      let saida = SAIDA(e.tipo);
      let fim: number;
      if (e.ate !== undefined) {
        const q = quadroDaAcao(t, e.ate);
        fim = q === null ? t.fim : Math.min(ateOLugar, Math.max(inicio + 2, q) + saida);
      } else if (persiste) {
        // Até a troca de lugar: ali o escurecer rápido esconde o corte
        fim = ateOLugar;
        saida = 0;
      } else fim = t.fim;
      fim = Math.min(fim, fimDoVideo);
      // O mesmo tipo que ainda está valendo: o de antes acaba aqui e o novo continua dele
      let de = 0;
      for (const a of lista) {
        if (a.tipo !== e.tipo || IMPULSO.includes(e.tipo) || a.inicio > inicio || a.fim <= inicio) continue;
        de = Math.max(de, intensidade(a, inicio));
        a.fim = inicio;
        a.saida = 0;
      }
      const sementeDoEvento = misturar(semente, n * 7 + k);
      const lado = ctx.ladoDe?.(n) ?? 1;
      let onde: [number, number] | null = null;
      if (COM_ONDE.includes(e.tipo)) {
        if (Array.isArray(e.onde)) onde = [e.onde[0], e.onde[1]];
        else if (typeof e.onde === "string") onde = ctx.ondeDe(e.onde, inicio);
        if (!onde) {
          const [fx, fz] = ctx.focoDe(n);
          // A câmera no próprio acontecimento ("foco": "fogo"): ao lado de quem está, um pouco atrás.
          // Senão, atrás do foco e um pouco para o lado que a câmera vê (aparece em volta da cabeça)
          if (t.cena.foco === e.tipo) onde = e.tipo === "explosao" ? [fx + 3, fz - 6] : [fx + 2.5, fz - 2];
          else if (e.tipo === "terremoto") onde = [fx, fz];
          else if (e.tipo === "explosao") onde = [fx - lado * 2, fz - 7];
          else onde = [fx - lado * 0.9, fz - 3.5];
        }
      }
      lista.push({
        tipo: e.tipo,
        inicio,
        fim: Math.max(inicio + 1, fim),
        saida,
        de: Math.min(de, e.forca),
        forca: e.forca,
        onde,
        cor: e.cor ?? null,
        cresce: Boolean(e.cresce),
        som: e.som !== false,
        cena: n,
        semente: sementeDoEvento,
        dentro: SO_AO_AR_LIVRE.includes(e.tipo) && ctx.interior(n),
        ateOLugar: Math.min(ateOLugar, fimDoVideo),
        raios: [],
        clarao: true,
      });
    });
  });
  // Os clarões: pelo menos 1 s entre um e outro (a explosão ou o raio que vem logo depois de
  // outro acontece igual, mas sem piscar a tela); os raios longe da tempestade entram nos vãos
  const entre = LIMITES_DOS_EVENTOS.quadrosEntreClaroes;
  const claroes: number[] = [];
  for (const a of [...lista].filter((x) => IMPULSO.includes(x.tipo)).sort((x, y) => x.inicio - y.inicio)) {
    if (claroes.some((c) => Math.abs(c - a.inicio) < entre)) a.clarao = false;
    else claroes.push(a.inicio);
  }
  for (const a of lista) {
    if (a.tipo !== "tempestade") continue;
    const r = sorteio(a.semente);
    let q = a.inicio + 25 + Math.floor(r() * 30);
    while (q < a.fim - 12) {
      if (claroes.every((c) => Math.abs(c - q) >= entre)) {
        a.raios.push(q);
        claroes.push(q);
      }
      q += 70 + Math.floor(r() * 41);
    }
  }
  return lista;
}

const suave = (t: number) => t * t * (3 - 2 * t);

/** A força do acontecimento no quadro (0 até a forca): a entrada, a saída e o impulso da explosão e do raio */
export function intensidade(ev: EventoNoTempo, q: number): number {
  if (q < ev.inicio || q >= ev.fim) return 0;
  const dt = q - ev.inicio;
  if (ev.tipo === "explosao") return ev.forca * (dt < 3 ? (dt + 1) / 4 : Math.exp(-(dt - 3) / 12));
  if (ev.tipo === "raio") return ev.forca * (dt < 6 ? 1 : Math.exp(-(dt - 6) / 4));
  const subida = Math.min(1, dt / ENTRADA[ev.tipo]);
  let v = ev.de + (ev.forca - ev.de) * suave(subida);
  if (ev.saida > 0 && q > ev.fim - ev.saida) v *= Math.max(0, (ev.fim - q) / ev.saida);
  return v;
}

/** O pico do clarão (0 a 1) dt quadros depois do raio: dois piscos, como o raio de verdade */
const PISCOS_DO_RAIO = [1, 0.55, 0.12, 0, 0.75, 0.3, 0.08];
const PISCOS_DA_EXPLOSAO = [1, 0.85, 0.55, 0.3, 0.12];

export type Clima = {
  /** O céu fechado (escurecer, tempestade): 0 a 1 */
  escuro: number;
  /** Puxa a luz para a do dia (clarear) */
  dia: number;
  nevoa: { forca: number; cor: string };
  vento: number;
  /** Quanto o vento já empurrou (a soma do vento até aqui): a chuva e a poeira andam de lado sem pular */
  deriva: number;
  chuva: number;
  neve: number;
  poeira: number;
  corDaPoeira: string;
  /** O chão tremendo (a câmera sacode) */
  tremor: number;
  /** A opacidade do clarão na tela (até LIMITES_DOS_EVENTOS.claraoMaximo) */
  clarao: number;
  corDoClarao: string;
  /** A altura da água (m) */
  agua: number;
  chaoBranco: number;
  estrelas: number;
  arco: number;
  meteoros: number;
};

export const CLIMA_NEUTRO: Clima = {
  escuro: 0,
  dia: 0,
  nevoa: { forca: 0, cor: "#C9CED6" },
  vento: 0,
  deriva: 0,
  chuva: 0,
  neve: 0,
  poeira: 0,
  corDaPoeira: "#D8B58A",
  tremor: 0,
  clarao: 0,
  corDoClarao: "#E8F0FF",
  agua: 0,
  chaoBranco: 0,
  estrelas: 0,
  arco: 0,
  meteoros: 0,
};

/** O vento de um acontecimento no quadro (a tempestade e a poeira ventam; a chuva, de leve) */
function ventoDe(ev: EventoNoTempo, q: number) {
  if (ev.dentro) return 0;
  if (ev.tipo === "tempestade" || ev.tipo === "poeira") return intensidade(ev, q) / Math.max(ev.forca, 0.01);
  if (ev.tipo === "chuva") return intensidade(ev, q) * 0.25;
  return 0;
}

/** O clima do quadro: o que os acontecimentos fazem com o céu, a luz, a câmera e o chão */
export function climaNoQuadro(eventos: EventoNoTempo[], q: number): Clima {
  if (!eventos.length) return CLIMA_NEUTRO;
  const c: Clima = { ...CLIMA_NEUTRO, nevoa: { ...CLIMA_NEUTRO.nevoa } };
  let clarao = 0;
  for (const ev of eventos) {
    // As marcas que ficam até o lugar mudar (a neve no chão)
    if (ev.tipo === "neve" && !ev.dentro && q >= ev.inicio && q < ev.ateOLugar) {
      const cobriu = Math.min(1, (Math.min(q, ev.fim) - ev.inicio) / 150);
      c.chaoBranco = Math.max(c.chaoBranco, 0.7 * ev.forca * suave(Math.max(0, cobriu)));
    }
    // A água que sobe fica até baixar (a saída da enchente)
    const i = intensidade(ev, q);
    // Os clarões (raio, explosão e os raios longe da tempestade)
    if (ev.clarao && (ev.tipo === "raio" || ev.tipo === "explosao")) {
      const dt = q - ev.inicio;
      const picos = ev.tipo === "raio" ? PISCOS_DO_RAIO : PISCOS_DA_EXPLOSAO;
      if (dt >= 0 && dt < picos.length) {
        const v = picos[dt] * Math.max(0.6, ev.forca);
        if (v > clarao) {
          clarao = v;
          c.corDoClarao = ev.tipo === "raio" ? "#E8F0FF" : "#FFB46B";
        }
      }
    }
    if (ev.tipo === "tempestade")
      for (const r of ev.raios) {
        const dt = q - r;
        if (dt >= 0 && dt < PISCOS_DO_RAIO.length && PISCOS_DO_RAIO[dt] * 0.7 > clarao) {
          clarao = PISCOS_DO_RAIO[dt] * 0.7;
          c.corDoClarao = "#E8F0FF";
        }
      }
    if (i <= 0) continue;
    const env = i / Math.max(ev.forca, 0.01);
    switch (ev.tipo) {
      case "escurecer":
        c.escuro = Math.max(c.escuro, i);
        // Bem escuro: as estrelas aparecem
        c.estrelas = Math.max(c.estrelas, Math.min(1, Math.max(0, (i - 0.68) / 0.2)));
        break;
      case "clarear":
        c.dia = Math.max(c.dia, env);
        break;
      case "tempestade":
        c.escuro = Math.max(c.escuro, env * Math.max(0.6, ev.forca));
        if (!ev.dentro) {
          c.chuva = Math.max(c.chuva, env * Math.max(0.85, ev.forca));
          c.vento = Math.max(c.vento, env);
        }
        break;
      case "chuva":
        c.escuro = Math.max(c.escuro, i * 0.35);
        if (!ev.dentro) c.chuva = Math.max(c.chuva, i * 0.75);
        c.vento = Math.max(c.vento, ventoDe(ev, q));
        break;
      case "neve":
        c.escuro = Math.max(c.escuro, i * 0.2);
        if (!ev.dentro) c.neve = Math.max(c.neve, i);
        c.nevoa = i * 0.35 > c.nevoa.forca ? { forca: i * 0.35, cor: "#DCE2EA" } : c.nevoa;
        break;
      case "poeira":
        if (!ev.dentro) {
          c.poeira = Math.max(c.poeira, i);
          c.vento = Math.max(c.vento, env);
        }
        if (ev.cor) c.corDaPoeira = ev.cor;
        if (i * 0.8 > c.nevoa.forca) c.nevoa = { forca: i * 0.8, cor: ev.cor ?? CLIMA_NEUTRO.corDaPoeira };
        break;
      case "nevoa":
        if (i > c.nevoa.forca) c.nevoa = { forca: i, cor: ev.cor ?? "#C9CED6" };
        break;
      case "enchente":
        // forca 0,3: pela canela; 0,6: pela cintura; 1: o dilúvio, até o peito (os bonecos têm ~1,75 m)
        c.agua = Math.max(c.agua, 1.2 * i);
        break;
      case "terremoto":
        c.tremor = Math.max(c.tremor, i);
        break;
      case "explosao":
        c.tremor = Math.max(c.tremor, i);
        break;
      case "raio":
        c.tremor = Math.max(c.tremor, i * 0.2);
        break;
      case "arco-iris":
        if (!ev.dentro) c.arco = Math.max(c.arco, i);
        break;
      case "meteoros":
        if (!ev.dentro) {
          c.meteoros = Math.max(c.meteoros, i);
          c.estrelas = Math.max(c.estrelas, 0.6 * env);
        }
        break;
      default:
        break;
    }
  }
  c.clarao = Math.min(LIMITES_DOS_EVENTOS.claraoMaximo, clarao * LIMITES_DOS_EVENTOS.claraoMaximo);
  // O vento empurra a chuva e a poeira de lado: a soma do vento até aqui (sem pulo quando ele muda)
  const comVento = eventos.filter((ev) => !ev.dentro && (ev.tipo === "tempestade" || ev.tipo === "poeira" || ev.tipo === "chuva"));
  for (const ev of comVento) for (let k = ev.inicio; k < Math.min(q, ev.fim); k++) c.deriva += ventoDe(ev, k);
  return c;
}

const ehNeutro = (c: Clima) =>
  !c.escuro && !c.dia && !c.nevoa.forca && !c.chuva && !c.neve && !c.poeira && !c.clarao && !c.estrelas && !c.agua && !c.chaoBranco && !c.tremor && !c.arco && !c.meteoros && !c.vento;

const cor = (a: string, b: string, t: number) => (t <= 0 ? a : new THREE.Color(a).lerp(new THREE.Color(b), Math.min(1, t)).getStyle());
const num = (a: number, b: number, t: number) => a + (b - a) * Math.min(1, Math.max(0, t));

export type LuzComClima = LuzDaHora & { nevoaPerto?: number; nevoaLonge?: number };

/**
 * A luz da hora mudada pelo clima: o céu fecha e escurece (escurecer, tempestade), o dia
 * volta (clarear), a névoa chega perto (névoa, poeira, chuva) e o clarão acende o mundo.
 * Sem clima, devolve a própria luz da hora (nada muda nos vídeos de antes).
 */
export function aplicarClima(luz: LuzDaHora, clima: Clima, luzDoDia: LuzDaHora, base: { perto: number; longe: number } = { perto: 22, longe: 140 }): LuzComClima {
  if (ehNeutro(clima)) return luz;
  let l: LuzComClima = { ...luz, direcaoDoSol: [...luz.direcaoDoSol] as [number, number, number] };
  if (clima.dia > 0) {
    const t = clima.dia;
    l = {
      ceuTopo: cor(l.ceuTopo, luzDoDia.ceuTopo, t),
      ceuHorizonte: cor(l.ceuHorizonte, luzDoDia.ceuHorizonte, t),
      nevoa: cor(l.nevoa, luzDoDia.nevoa, t),
      sol: cor(l.sol, luzDoDia.sol, t),
      forcaDoSol: num(l.forcaDoSol, luzDoDia.forcaDoSol, t),
      direcaoDoSol: l.direcaoDoSol.map((v, k) => num(v, luzDoDia.direcaoDoSol[k], t)) as [number, number, number],
      luzDoCeu: cor(l.luzDoCeu, luzDoDia.luzDoCeu, t),
      forcaDoCeu: num(l.forcaDoCeu, luzDoDia.forcaDoCeu, t),
      contraluz: cor(l.contraluz, luzDoDia.contraluz, t),
      forcaDaContraluz: num(l.forcaDaContraluz, luzDoDia.forcaDaContraluz, t),
    };
  }
  let perto = base.perto;
  let longe = base.longe;
  if (clima.escuro > 0) {
    const e = clima.escuro;
    const t = e * 0.85;
    l.ceuTopo = cor(l.ceuTopo, "#2B3038", t);
    l.ceuHorizonte = cor(l.ceuHorizonte, "#4A505A", t);
    l.nevoa = cor(l.nevoa, "#4E545D", t);
    l.sol = cor(l.sol, "#C9D2DC", t * 0.6);
    l.luzDoCeu = cor(l.luzDoCeu, "#A9B4C2", t * 0.6);
    l.forcaDoSol *= 1 - 0.85 * e;
    // A luz do céu nunca abaixo de 0,35: a pessoa não some no escuro (ainda mais de noite)
    l.forcaDoCeu = Math.max(Math.min(l.forcaDoCeu, 0.35), l.forcaDoCeu * (1 - 0.55 * e));
    l.forcaDaContraluz *= 1 - 0.6 * e;
    longe = num(longe, 95, e);
  }
  if (clima.chuva > 0) {
    longe = Math.min(longe, num(base.longe, 70, clima.chuva));
    perto = Math.min(perto, num(base.perto, 12, clima.chuva));
  }
  if (clima.nevoa.forca > 0) {
    const f = clima.nevoa.forca;
    l.nevoa = cor(l.nevoa, clima.nevoa.cor, f);
    l.ceuHorizonte = cor(l.ceuHorizonte, clima.nevoa.cor, f * 0.8);
    perto = Math.min(perto, num(base.perto, 3, f));
    longe = Math.min(longe, num(base.longe, 26, f));
  }
  if (clima.poeira > 0) longe = Math.min(longe, num(base.longe, 45, clima.poeira));
  // O clarão acende o mundo de uma vez (a luz do céu sobe junto)
  if (clima.clarao > 0) l.forcaDoCeu += (clima.clarao / LIMITES_DOS_EVENTOS.claraoMaximo) * 2.2;
  l.nevoaPerto = perto;
  l.nevoaLonge = Math.max(perto + 4, longe);
  return l;
}

/** A câmera sacudindo (terremoto, explosão): soma de ondas com semente, no máximo 0,12 m × forca */
export function tremorDaCamera(q: number, forca: number, semente: number): { dx: number; dy: number; dz: number; rolar: number } {
  if (forca <= 0) return { dx: 0, dy: 0, dz: 0, rolar: 0 };
  const r = sorteio(semente);
  const f = Array.from({ length: 8 }, () => r());
  const onda = (k: number) => Math.sin(q * (1.1 + f[k] * 0.9) + f[k + 1] * 6.28) * 0.6 + Math.sin(q * (2.3 + f[k + 1]) + f[k] * 6.28) * 0.4;
  const a = 0.12 * Math.min(1, forca);
  return { dx: a * onda(0), dy: a * 0.6 * onda(2), dz: a * 0.5 * onda(4), rolar: 0.012 * Math.min(1, forca) * onda(6) };
}

/** O meio da caixa das partículas: 7 m na frente da câmera (assim aparecem em todo plano) */
export function centroDasParticulas(posicao: Ponto, alvo: Ponto): [number, number] {
  const dx = alvo[0] - posicao[0];
  const dz = alvo[2] - posicao[2];
  const n = Math.hypot(dx, dz);
  if (n < 1e-6) return [posicao[0], posicao[2] - 7];
  return [posicao[0] + (dx / n) * 7, posicao[2] + (dz / n) * 7];
}

/** As caixas de cada tipo de partícula: lado (m), altura (m) e quão perto da lente ela ainda aparece */
export const CAIXAS = {
  chuva: { lado: 16, altura: 12, perto: 2 },
  neve: { lado: 16, altura: 10, perto: 1.8 },
  poeira: { lado: 16, altura: 4, perto: 1.5 },
} as const;
export type TipoDeParticula = keyof typeof CAIXAS;

/** a dobrado em [-L/2, L/2): a partícula volta do outro lado da caixa */
const dobra = (a: number, L: number) => ((((a % L) + L) % L) - L / 2);

/**
 * Onde está a partícula i no quadro: presa a uma grade do MUNDO (não da câmera), dobrada
 * numa caixa em volta do centro. Quando a câmera anda, a partícula fica onde estava; só as
 * da borda da caixa voltam do outro lado. Perto demais da lente, não desenha (null).
 */
export function particula(tipo: TipoDeParticula, i: number, q: number, centro: [number, number], lente: Ponto, semente: number, deriva = 0): Ponto | null {
  const { lado: L, altura: H, perto } = CAIXAS[tipo];
  const r = sorteio(misturar(semente, i * 3 + (tipo === "chuva" ? 0 : tipo === "neve" ? 1 : 2)));
  const x0 = r() * L;
  const z0 = r() * L;
  const y0 = r() * H;
  const fase = r() * Math.PI * 2;
  const v = 0.85 + r() * 0.3;
  let x: number;
  let y: number;
  let z: number;
  if (tipo === "chuva") {
    x = centro[0] + dobra(x0 + deriva * 0.12 + q * 0.01 - centro[0], L);
    z = centro[1] + dobra(z0 - centro[1], L);
    y = H - (((y0 + q * 0.34 * v) % H) + H) % H;
  } else if (tipo === "neve") {
    x = centro[0] + dobra(x0 + deriva * 0.05 + Math.sin(q * 0.045 + fase) * 0.3 - centro[0], L);
    z = centro[1] + dobra(z0 + Math.cos(q * 0.037 + fase) * 0.3 - centro[1], L);
    y = H - (((y0 + q * 0.03 * v) % H) + H) % H;
  } else {
    x = centro[0] + dobra(x0 + deriva * 0.3 * v + q * 0.03 - centro[0], L);
    z = centro[1] + dobra(z0 + Math.sin(q * 0.05 + fase) * 0.4 - centro[1], L);
    y = 0.15 + (y0 / H) * (H - 0.3) + Math.sin(q * 0.08 + fase) * 0.15;
  }
  if (Math.hypot(x - lente[0], y - lente[1], z - lente[2]) < perto) return null;
  return [x, y, z];
}

/** Quantas partículas de cada sistema neste quadro: a soma nunca passa do limite (corta todas na mesma proporção) */
export function particulasDoQuadro(clima: Clima, fixas = 0): { chuva: number; neve: number; poeira: number } {
  const pedido = { chuva: Math.round(clima.chuva * 1200), neve: Math.round(clima.neve * 800), poeira: Math.round(clima.poeira * 600) };
  const soma = pedido.chuva + pedido.neve + pedido.poeira;
  const cabe = Math.max(0, LIMITES_DOS_EVENTOS.particulas - fixas);
  if (soma <= cabe) return pedido;
  const k = cabe / soma;
  return { chuva: Math.floor(pedido.chuva * k), neve: Math.floor(pedido.neve * k), poeira: Math.floor(pedido.poeira * k) };
}

/** Os horários dos raios longe de uma tempestade (já com o vão mínimo entre clarões) */
export const raiosDaTempestade = (ev: EventoNoTempo) => ev.raios;

/** Os sons que repetem (o loop) e os de uma vez */
type SomDoEvento = { tipo: TipoSom; em: number; volume: number };
/** A duração de cada loop em quadros (a mesma de SONS em Som.tsx) e o volume de base */
const LOOPS: Partial<Record<TipoSom, { quadros: number; volume: number }>> = {
  chuva: { quadros: 120, volume: 0.2 },
  vento: { quadros: 120, volume: 0.18 },
  agua: { quadros: 90, volume: 0.22 },
  ronco: { quadros: 90, volume: 0.45 },
  brasa: { quadros: 60, volume: 0.35 },
};

/**
 * Os sons dos acontecimentos (no quadro do vídeo): os loops (chuva, vento, água, ronco,
 * brasa) emendados a cada (duração - 8) quadros, com o volume pela força, no máximo 3
 * loops ao mesmo tempo (os mais fortes); e os de uma vez (trovão, impacto, estalo...).
 */
export function sonsDosEventos(eventos: EventoNoTempo[]): SomDoEvento[] {
  const unicos: SomDoEvento[] = [];
  const trechos: Array<{ tipo: TipoSom; de: number; ate: number; volume: number; ev: EventoNoTempo }> = [];
  for (const ev of eventos) {
    if (!ev.som) continue;
    const loop = (tipo: TipoSom, fator = 1) => trechos.push({ tipo, de: ev.inicio, ate: ev.fim, volume: (LOOPS[tipo]?.volume ?? 0.2) * fator, ev });
    switch (ev.tipo) {
      case "chuva":
        loop("chuva", 0.6 + ev.forca * 0.4);
        break;
      case "tempestade":
        loop("chuva", 1);
        if (!ev.dentro) loop("vento", 0.8);
        ev.raios.forEach((q, k) => unicos.push({ tipo: "trovao", em: q + 20 + ((ev.semente + k * 7) % 21), volume: 0.35 }));
        break;
      case "neve":
        if (!ev.dentro) loop("vento", 0.45);
        break;
      case "poeira":
        if (!ev.dentro) loop("vento", 0.6 + ev.forca * 0.4);
        break;
      case "fogo":
        loop("brasa", 0.5 + ev.forca * 0.5);
        break;
      case "enchente":
        loop("agua", 0.6 + ev.forca * 0.4);
        break;
      case "terremoto":
        loop("ronco", 0.5 + ev.forca * 0.5);
        break;
      case "explosao":
        unicos.push({ tipo: "impacto", em: ev.inicio, volume: 0.55 + ev.forca * 0.3 });
        unicos.push({ tipo: "estalo", em: ev.inicio + 2, volume: 0.5 + ev.forca * 0.25 });
        break;
      case "raio":
        unicos.push({ tipo: "trovao", em: ev.inicio + 3, volume: 0.45 + ev.forca * 0.15 });
        break;
      case "arco-iris":
        if (!ev.dentro) unicos.push({ tipo: "sininho", em: ev.inicio + 10, volume: 0.15 });
        break;
      case "meteoros":
        if (!ev.dentro) for (const m of meteorosDoEvento(ev).slice(0, 3)) unicos.push({ tipo: "whoosh", em: m.inicio, volume: 0.1 });
        break;
      default:
        break;
    }
  }
  // Os loops: um pedaço a cada (duração - 8) quadros; no mesmo quadro, no máximo 3 tipos (os mais altos)
  const porTipo = new Map<TipoSom, Array<{ de: number; ate: number; volume: number; ev: EventoNoTempo }>>();
  for (const t of trechos) porTipo.set(t.tipo, [...(porTipo.get(t.tipo) ?? []), t]);
  const volumeNoQuadro = (tipo: TipoSom, q: number) =>
    Math.max(0, ...(porTipo.get(tipo) ?? []).filter((t) => q >= t.de && q < t.ate).map((t) => t.volume * Math.max(0.3, intensidade(t.ev, q + 10) / Math.max(t.ev.forca, 0.01))));
  const pedacos: SomDoEvento[] = [];
  for (const [tipo, lista] of porTipo) {
    const passo = (LOOPS[tipo]?.quadros ?? 90) - 8;
    const de = Math.min(...lista.map((t) => t.de));
    const ate = Math.max(...lista.map((t) => t.ate));
    for (let q = de; q < ate - 8; q += passo) {
      const v = volumeNoQuadro(tipo, q);
      if (v > 0.005) pedacos.push({ tipo, em: q, volume: v });
    }
  }
  // No máximo 3 loops tocando juntos: na ordem do tempo (o mais alto primeiro), cada pedaço só
  // entra se, com ele, os tipos tocando no trecho dele não passam de 3
  const duracao = (p: SomDoEvento) => (LOOPS[p.tipo]?.quadros ?? 90) - 8;
  const ficam: SomDoEvento[] = [];
  for (const p of [...pedacos].sort((a, b) => a.em - b.em || b.volume - a.volume)) {
    const juntos = new Set(ficam.filter((x) => x.em < p.em + duracao(p) && p.em < x.em + duracao(x)).map((x) => x.tipo));
    juntos.add(p.tipo);
    if (juntos.size <= 3) ficam.push(p);
  }
  return [...ficam, ...unicos].sort((a, b) => a.em - b.em);
}

/** Os meteoros de um evento: quando cada um cruza o céu e por onde (na tela da câmera) */
export function meteorosDoEvento(ev: EventoNoTempo): Array<{ inicio: number; duracao: number; de: [number, number]; para: [number, number] }> {
  const r = sorteio(ev.semente);
  const quantos = Math.max(1, Math.round(12 * ev.forca));
  const trecho = Math.max(30, ev.fim - ev.inicio - 30);
  return Array.from({ length: quantos }, (_, k) => {
    const inicio = ev.inicio + 8 + Math.floor(((k + r() * 0.8) / quantos) * trecho);
    // Do alto da tela, cruzando na diagonal (a fração da largura e da altura da tela)
    const esquerda = r() < 0.5;
    const x0 = esquerda ? 0.1 + r() * 0.4 : 0.5 + r() * 0.4;
    const y0 = 0.05 + r() * 0.25;
    const ang = (20 + r() * 25) * (Math.PI / 180);
    const comprimento = 0.25 + r() * 0.25;
    const dx = Math.cos(ang) * comprimento * (esquerda ? 1 : -1);
    const dy = Math.sin(ang) * comprimento;
    return { inicio, duracao: 18 + Math.floor(r() * 10), de: [x0, y0] as [number, number], para: [x0 + dx, y0 + dy] as [number, number] };
  });
}

/** O tamanho do acontecimento para a câmera mostrar inteiro ("foco": "fogo") */
export function tamanhoDoEvento(ev: Pick<EventoNoTempo, "tipo" | "forca" | "cresce">): { altura: number; largura: number } {
  switch (ev.tipo) {
    case "fogo":
      return { altura: Math.max(1.2, 2.5 * ev.forca), largura: ev.cresce ? Math.max(2, 6 * ev.forca) : Math.max(1.2, 2.4 * ev.forca) };
    case "explosao":
      return { altura: 6, largura: 6 };
    case "fumaca":
      return { altura: 8, largura: 3 };
    case "raio":
      return { altura: 10, largura: 2 };
    default:
      return { altura: 2, largura: 4 };
  }
}

/**
 * Os alvos da câmera: a cena com "foco": "<tipo do evento>" (fogo, explosão, fumaça, raio,
 * terremoto) enquadra o acontecimento pelo tamanho, como um objeto. A chave é "tipo@cena"
 * (o mesmo tipo pode estar em lugares diferentes em cenas diferentes).
 */
export function alvosDosEventos(eventos: EventoNoTempo[], linha: TrechoDosEventos[]): Record<string, { base: [number, number]; altura: number; largura: number }> {
  const alvos: Record<string, { base: [number, number]; altura: number; largura: number }> = {};
  linha.forEach((t, n) => {
    const foco = t.cena.foco ?? "";
    if (!COM_ONDE.includes(foco as TipoDeEvento)) return;
    const ev =
      eventos.find((e) => e.tipo === foco && e.cena === n && e.onde) ?? eventos.find((e) => e.tipo === foco && e.onde && e.inicio < t.fim && Math.max(e.fim, e.ateOLugar) > t.inicio);
    if (!ev?.onde) return;
    alvos[`${foco}@${n}`] = { base: ev.onde, ...tamanhoDoEvento(ev) };
  });
  return alvos;
}

/** O lugar é fechado (o salão)? Os lugares próprios dizem pela base deles */
export const lugarFechado = (lugar: string) => Boolean(PALETAS[lugar as Ambiente]?.interior);

/** O que o plano de filmagem já sabe (planejarFilmagem) e que os eventos usam */
type PlanoParaEventos = {
  ids: string[];
  presentes: (n: number) => string[];
  ondeNoChao: (id: string, quadro: number) => [number, number];
  meioDoGrupo: (foco: string) => Ponto | null;
  lugarDaCena: (n: number) => string;
  tomadas: Array<{ cena: number; lado: number }>;
};

/** O contexto dos eventos tirado do plano de filmagem (o molde e o conferir usam o mesmo) */
export function contextoDoPlano(
  plano: PlanoParaEventos,
  linha: TrechoDosEventos[],
  objetos: Array<{ tipo: string; onde?: [number, number]; perto?: string; lado?: string }>,
  fechado: (lugar: string) => boolean = lugarFechado,
): ContextoDosEventos {
  return {
    ondeDe: (id, q) => {
      if (plano.ids.includes(id)) return plano.ondeNoChao(id, q);
      const o = objetos.find((x) => x.tipo === id);
      if (o?.onde) return [o.onde[0], o.onde[1]];
      if (o?.perto && plano.ids.includes(o.perto)) {
        const [x, z] = plano.ondeNoChao(o.perto, q);
        return [x + (o.lado === "esquerda" ? -0.75 : 0.75), z + 0.25];
      }
      return null;
    },
    focoDe: (n) => {
      const t = linha[n];
      const foco = t?.cena.foco ?? "";
      if (plano.ids.includes(foco)) return plano.ondeNoChao(foco, t.inicio);
      const grupo = COM_ONDE.includes(foco as TipoDeEvento) ? null : plano.meioDoGrupo(foco);
      if (grupo) return [grupo[0], grupo[2]];
      const alguem = plano.presentes(n)[0];
      return alguem ? plano.ondeNoChao(alguem, t?.inicio ?? 0) : [0, 2.5];
    },
    lugarDaCena: plano.lugarDaCena,
    interior: (n) => fechado(plano.lugarDaCena(n)),
    ladoDe: (n) => plano.tomadas.find((t) => t.cena === n)?.lado ?? 1,
  };
}

/**
 * O plano de filmagem com os acontecimentos (o molde e o conferir usam este): planeja as
 * tomadas, os eventos (o "onde" padrão fica do lado que a câmera vê) e, se alguma cena
 * tem o foco num acontecimento ("foco": "fogo"), planeja de novo com esse alvo.
 */
export function filmarComEventos<C extends CenaDoPlano & { eventos?: unknown }>(entrada: EntradaDoPlano<C>, fechado: (lugar: string) => boolean = lugarFechado) {
  const primeiro = planejarFilmagem(entrada);
  const eventos = planejarEventos(entrada.linha, contextoDoPlano(primeiro, entrada.linha, entrada.objetos, fechado), entrada.semente);
  const alvos = alvosDosEventos(eventos, entrada.linha);
  const plano = Object.keys(alvos).length ? planejarFilmagem({ ...entrada, alvos }) : primeiro;
  return { ...plano, eventos, alvos };
}
