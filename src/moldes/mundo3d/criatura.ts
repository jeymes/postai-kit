// Criaturas que atuam (09/12/2026): o dragão, o robô, o leão que fala, o monstro.
// Uma criatura é um objeto feito de peças (pecas.ts) com o campo "ator", que diz
// qual parte é a cabeça, a boca, os olhos, as pernas, as asas e os braços. No
// roteiro, um personagem com "criatura": "<id>" vira esse objeto: anda pelas
// mesmas trilhas dos bonecos (atuacao.ts), olha para quem fala, mexe a boca com a
// voz (as formas do Rhubarb), pisca, alterna as pernas pelo chão andado (o pé não
// escorrega), bate as asas e reage às ações (pular, rugir, tremer, girar, cair...).
// A câmera mira o rosto dela e abre o plano pelo tamanho (o dragão de 7 m cabe).
//
// Tudo aqui é conta pura (sem React): o molde, o plano da câmera, o conferir e as
// ferramentas usam a mesma. O mesmo quadro dá sempre a mesma pose (sem sorteio).
// Convenções do objeto: a frente olha para +x, os pés em y = 0 e a direita em +z.

import { alturaDoPlano, type Plano, type Ponto } from "./camera.ts";
import { ruido, suave } from "./animacao.ts";
import { medidasDoObjeto, movimentoDaParte, type ObjetoDePecas, type ParteDoObjeto } from "./pecas.ts";

const GRAU = Math.PI / 180;
const limitar = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export type MedidasDaCriatura = {
  /** O ponto mais alto (metros) */
  alto: number;
  largura: number;
  fundo: number;
  /** O meio da caixa do corpo, no objeto */
  centro: Ponto;
  /** O ponto que a câmera mira, no objeto */
  rosto: Ponto;
  /** O meio da boca, no objeto (o "detalhe" mira aqui) */
  boca: Ponto;
  /** O tamanho da cabeça (metros): o close abre por ele */
  cabeca: number;
  /** O raio do corpo no chão (sem a ponta do rabo e das asas): ninguém para dentro dele */
  raio: number;
  /** A altura do quadril (o pivô das pernas) */
  quadril: number;
  /** Quanto ela anda num ciclo de passos (metros), andando */
  passada: number;
  /** O lado do corpo em que ela tomba (z da borda, no objeto) */
  borda: number;
  escala: number;
};

/** As medidas da criatura, já na escala do roteiro */
export function medidasDaCriatura(o: ObjetoDePecas, escala = 1): MedidasDaCriatura {
  const m = medidasDoObjeto(o);
  const ator = o.ator ?? {};
  const caixaDas = (nomes: Array<string | undefined>) => {
    const pecas = o.pecas.filter((p) => p.parte && nomes.includes(p.parte));
    return pecas.length ? medidasDoObjeto({ pecas }) : null;
  };
  const doRosto = caixaDas([ator.olhos, ator.boca]);
  const daCabeca = caixaDas([ator.cabeca]);
  const rosto: Ponto = ator.rosto ?? doRosto?.centro ?? daCabeca?.centro ?? [m.centro[0] + m.largura * 0.35, m.alto * 0.85, 0];
  const boca: Ponto = caixaDas([ator.boca])?.centro ?? rosto;
  const cabeca = Math.max(
    0.3,
    doRosto ? 1.5 * Math.max(doRosto.largura, doRosto.altura, doRosto.fundo) : daCabeca ? Math.max(daCabeca.largura, daCabeca.altura, daCabeca.fundo) : m.alto * 0.25,
  );
  const pivos = (ator.pernas ?? []).map((n) => o.partes?.[n]?.pivo).filter((p): p is [number, number, number] => Boolean(p));
  const quadril = pivos.length ? pivos.reduce((s, p) => s + p[1], 0) / pivos.length : m.alto * 0.4;
  const borda = pivos.length ? Math.max(...pivos.map((p) => Math.abs(p[2]))) + 0.15 : Math.max(0.2, (m.fundo / 2) * 0.6);
  const k = escala;
  const vezes = (p: Ponto): Ponto => [p[0] * k, p[1] * k, p[2] * k];
  return {
    alto: m.alto * k,
    largura: m.largura * k,
    fundo: m.fundo * k,
    centro: vezes(m.centro),
    rosto: vezes(rosto),
    boca: vezes(boca),
    cabeca: cabeca * k,
    raio: ((0.75 * Math.max(m.largura, m.fundo)) / 2) * k,
    quadril: quadril * k,
    // A mesma razão do boneco (CICLO_ANDANDO 0,86 para o quadril de 0,5 m)
    passada: 1.75 * quadril * k,
    borda: borda * k,
    escala: k,
  };
}

/** A criatura de cada personagem do roteiro (só as que existem em objetosProprios e têm ator) */
export function criaturasDoElenco(
  personagens: ReadonlyArray<{ id: string; criatura?: string; escala?: number }>,
  proprios: Iterable<ObjetoDePecas>,
): Map<string, { objeto: ObjetoDePecas; medidas: MedidasDaCriatura }> {
  const porId = new Map<string, ObjetoDePecas>();
  for (const o of proprios) porId.set(o.id, o);
  const mapa = new Map<string, { objeto: ObjetoDePecas; medidas: MedidasDaCriatura }>();
  for (const p of personagens) {
    const o = p.criatura ? porId.get(p.criatura) : undefined;
    if (o?.ator) mapa.set(p.id, { objeto: o, medidas: medidasDaCriatura(o, p.escala ?? 1) });
  }
  return mapa;
}

/** As partes presas na cabeça (vão junto quando ela vira): boca, olhos e naCabeca */
export function paisDasPartes(o: ObjetoDePecas): Record<string, string> {
  const a = o.ator;
  if (!a?.cabeca) return {};
  const pais: Record<string, string> = {};
  for (const nome of [a.boca, a.olhos, ...(a.naCabeca ?? [])]) if (nome) pais[nome] = a.cabeca;
  return pais;
}

/** Quanto a boca abre em cada forma do Rhubarb (X e nenhuma: fechada) */
export const ABERTURA_DA_BOCA: Record<string, number> = { A: 0.05, B: 0.25, C: 0.55, D: 0.95, E: 0.6, F: 0.3, G: 0.2, H: 0.5 };
export const aberturaDaForma = (forma: string | null | undefined) => (forma ? (ABERTURA_DA_BOCA[forma] ?? 0) : 0);
/** A boca parada pela expressão (a surpresa fica de boca aberta) */
const BOCA_DA_EXPRESSAO: Record<string, number> = { surpresa: 0.35, medo: 0.25, radiante: 0.45 };

/** Parada, a criatura fica de três quartos (a silhueta lê melhor que de frente); andando, vira para onde vai */
export const TRES_QUARTOS = 0.6;

/**
 * O giro desenhado (radianos, em y) a partir do rumo do corpo do boneco (0 = de frente
 * para a câmera, +z). O objeto olha para +x e o boneco para +z: tira 90°. Parada, ela
 * vira mais um pouco para o lado em que já está virada (para quem está junto); sem
 * lado, para a direita (com espelhar, para a esquerda).
 */
export function rumoDaCriatura(rumo: number, andando: number, espelhar = false) {
  const base = espelhar ? -1 : 1;
  const lado = limitar((Math.sin(rumo) + base * 0.15) / 0.15, -1, 1);
  return rumo + lado * TRES_QUARTOS * (1 - limitar(andando, 0, 1)) - Math.PI / 2;
}

/** Um ponto do objeto no mundo, com os pés em `pes` e o giro desenhado */
export function noMundo(p: Ponto, pes: Ponto, giro: number): Ponto {
  const c = Math.cos(giro);
  const s = Math.sin(giro);
  return [pes[0] + p[0] * c + p[2] * s, pes[1] + p[1], pes[2] - p[0] * s + p[2] * c];
}

/** O rosto no mundo (caída, ele desce) */
export function pontoDoRosto(m: MedidasDaCriatura, pes: Ponto, giro: number, tombo = 0): Ponto {
  const r = noMundo(m.rosto, pes, giro);
  return [r[0], pes[1] + m.rosto[1] * (1 - 0.6 * tombo), r[2]];
}

/** Os planos que mostram o corpo inteiro (e quanto de folga em volta) */
const INTEIRO: Partial<Record<string, number>> = { aberto: 1.25, "por-cima": 1.1, "medio-aberto": 1.3, "de-baixo": 1.2 };

/** O ponto que a câmera mira: o meio do corpo nos planos inteiros, a boca no detalhe, o rosto nos outros */
export function pontoDaMira(m: MedidasDaCriatura, pes: Ponto, giro: number, plano: string, tombo = 0): Ponto {
  if (INTEIRO[plano]) {
    const c = noMundo(m.centro, pes, giro);
    // Na altura do rosto, sem passar de 70% do bicho (o dragão de cabeça alta cortava as patas)
    return [c[0], pes[1] + Math.min(m.rosto[1], m.alto * 0.7) * (1 - 0.6 * tombo), c[2]];
  }
  if (plano === "detalhe") {
    const b = noMundo(m.boca, pes, giro);
    return [b[0], pes[1] + m.boca[1] * (1 - 0.6 * tombo), b[2]];
  }
  return pontoDoRosto(m, pes, giro, tombo);
}

/**
 * Quanto o plano abre para a criatura (1 = o plano de sempre). Nos planos inteiros, o
 * corpo inteiro cabe (a tela tem 0,56 da altura de largura); no close, a cabeça; no
 * médio, a cabeça e o peito. Do tamanho de um boneco, fica perto de 1.
 */
export function escalaDaCriatura(m: MedidasDaCriatura, plano: string): number {
  const folga = INTEIRO[plano];
  if (folga) {
    // Parada de três quartos, o comprimento aparece encurtado
    const largo = Math.max(m.largura, m.fundo) * 0.85;
    const precisa = Math.max(m.alto * 1.45, (largo * folga) / 0.5625);
    return Math.max(1, precisa / alturaDoPlano(plano as Plano));
  }
  const cabeca = m.cabeca / 0.5;
  if (plano === "medio") return Math.max(1, cabeca * 1.2);
  // A criatura grande (cabeça maior que a do boneco) fecha um pouco mais: o close
  // abria até a perna da frente (10/12/2026: o dragão com a pata embaixo da cabeça)
  return limitar(cabeca > 1 ? Math.max(1, cabeca * 0.75) : cabeca, 0.6, 6);
}

// ---------- As reações (as ações do roteiro no corpo da criatura) ----------
export type TipoDeReacao =
  | "pular"
  | "comemorar"
  | "tremer"
  | "assustar"
  | "girar"
  | "rugir"
  | "acenar"
  | "apontar"
  | "cair"
  | "reverencia"
  | "olhar-cima"
  | "olhar-baixo"
  | "chorar"
  | "pensar"
  | "normal";
export type Reacao = { tipo: TipoDeReacao; /** Quantos quadros dura (as que ficam: a entrada) */ quadros: number; /** Fica até outra pose de pé */ fica?: boolean };

const golpe = (tipo: TipoDeReacao, quadros: number): Reacao => ({ tipo, quadros });
const fica = (tipo: TipoDeReacao): Reacao => ({ tipo, quadros: 14, fica: true });
/**
 * Como a criatura entende cada ação e pose do roteiro. As que não estão aqui (cintura,
 * celular, cruzar-bracos, abraço, entregar, receber) são de mão: ela fica como está, e o
 * conferir avisa. "normal" e "levantar" terminam as que ficam (levanta do tombo).
 */
export const REACOES: Record<string, Reacao> = {
  pular: golpe("pular", 18),
  comemorar: golpe("comemorar", 44),
  comemorando: golpe("comemorar", 44),
  "levantar-bracos": golpe("comemorar", 44),
  tremer: golpe("tremer", 24),
  cabeca: golpe("tremer", 24),
  assustar: golpe("assustar", 20),
  girar: golpe("girar", 36),
  rugir: golpe("rugir", 40),
  acenar: golpe("acenar", 30),
  apontar: golpe("apontar", 40),
  apontando: golpe("apontar", 40),
  mostrar: golpe("apontar", 40),
  explicando: golpe("apontar", 40),
  explicar: golpe("apontar", 40),
  cair: fica("cair"),
  caido: fica("cair"),
  sentar: fica("reverencia"),
  sentado: fica("reverencia"),
  ajoelhar: fica("reverencia"),
  orar: fica("reverencia"),
  "ajoelhar-orando": fica("reverencia"),
  "olhar-cima": fica("olhar-cima"),
  "olhar-baixo": fica("olhar-baixo"),
  chorar: fica("chorar"),
  pensando: fica("pensar"),
  pensar: fica("pensar"),
  normal: { tipo: "normal", quadros: 14 },
  levantar: { tipo: "normal", quadros: 14 },
};
/** As poses e ações que a criatura não faz (ficam como estão): as de mão */
export const IGNORADAS_PELA_CRIATURA = ["cintura", "celular", "celular-baixo", "cruzar-bracos", "abraco", "abracar", "entregar", "receber"] as const;

export const reacaoDaCriatura = (nome: string): Reacao | null => REACOES[nome] ?? null;

export type ReacoesAgora = {
  /** As poses que ficam, com o quanto (0 a 1): a de agora entrando e a de antes saindo */
  fica: Array<{ tipo: TipoDeReacao; quanto: number }>;
  /** A reação de agora (pular, rugir...), desde quantos quadros */
  golpe: { tipo: TipoDeReacao; desde: number; quadros: number } | null;
};

/** As reações no quadro, pelas chaves da trilha (o nome de cada chave é a ação ou a pose do roteiro) */
export function reacoesNoQuadro(chaves: ReadonlyArray<{ quadro: number; nome: string }>, quadro: number): ReacoesAgora {
  let atual = null as { tipo: TipoDeReacao; inicio: number } | null;
  let saiu = null as { tipo: TipoDeReacao; inicio: number; fim: number } | null;
  let ultimo = null as { tipo: TipoDeReacao; inicio: number; quadros: number } | null;
  for (const c of chaves) {
    if (c.quadro > quadro) break;
    const r = REACOES[c.nome];
    if (!r) continue;
    if (r.tipo === "normal" || r.fica) {
      if (atual?.tipo === r.tipo) continue;
      if (atual) saiu = { ...atual, fim: c.quadro };
      atual = r.tipo === "normal" ? null : { tipo: r.tipo, inicio: c.quadro };
      continue;
    }
    ultimo = { tipo: r.tipo, inicio: c.quadro, quadros: r.quadros };
  }
  const entra = (desde: number) => suave(desde / 14);
  const lista: ReacoesAgora["fica"] = [];
  if (atual) lista.push({ tipo: atual.tipo, quanto: entra(quadro - atual.inicio) });
  if (saiu) {
    const quanto = entra(saiu.fim - saiu.inicio) * (1 - entra(quadro - saiu.fim));
    if (quanto > 0) lista.push({ tipo: saiu.tipo, quanto });
  }
  const g = ultimo && quadro - ultimo.inicio < ultimo.quadros ? { tipo: ultimo.tipo, desde: quadro - ultimo.inicio, quadros: ultimo.quadros } : null;
  return { fica: lista, golpe: g };
}

/** Quanto ela está caída (0 a 1): a câmera mira o rosto mais baixo */
export const tomboNoQuadro = (chaves: ReadonlyArray<{ quadro: number; nome: string }>, quadro: number) =>
  reacoesNoQuadro(chaves, quadro)
    .fica.filter((f) => f.tipo === "cair")
    .reduce((s, f) => s + f.quanto, 0);

// ---------- A pose de cada parte no quadro ----------
export type PoseDaParte = { giro: [number, number, number]; sobe: number; escala: [number, number, number]; luz: number };

/** O movimento de sempre da parte (o "mov" dela), no formato da pose: o objeto parado sai igual ao de antes */
export function poseParada(p: ParteDoObjeto, quadro: number): PoseDaParte {
  const mov = movimentoDaParte(p, quadro);
  const eixo = p.eixo ?? "z";
  return {
    giro: [eixo === "x" ? mov.giro : 0, eixo === "y" ? mov.giro : 0, eixo === "z" ? mov.giro : 0],
    sobe: mov.sobe,
    escala: [mov.escala, mov.escala, mov.escala],
    luz: mov.luz,
  };
}

export type EstadoDaCriatura = {
  quadro: number;
  semente: number;
  /** 0 parada, 1 andando */
  andando: number;
  correndo: boolean;
  /** Quanto já andou (metros): a fase das pernas */
  distancia: number;
  /** Para onde a cabeça quer virar, relativo ao corpo (graus; + para a esquerda dela) */
  olharLado: number;
  /** Para cima (negativo) ou para baixo (positivo), em graus, como no boneco */
  olharCima: number;
  /** A boca agora (0 fechada, 1 toda aberta), pela fala */
  abertura: number;
  /** As batidas da fala (0 a 1): a cabeça acena */
  batida: number;
  reacoes: ReacoesAgora;
  expressao?: string;
};

export type PosesDaCriatura = {
  partes: Record<string, PoseDaParte>;
  corpo: {
    /** Quanto o corpo sobe (pulo) ou desce (o passo), em metros do objeto (antes da escala) */
    sobe: number;
    /** O giro do corpo [x tremor/tombo de lado, y volta, z para a frente e para trás], em radianos */
    giro: [number, number, number];
    /** O quanto tombou de lado (0 a 1): gira na borda do corpo */
    tombo: number;
    /** A respiração (escala em y) */
    respira: number;
  };
};

/** Uma curva que entra rápido, fica e sai: 0 no começo e no fim, 1 no meio (k de 0 a 1) */
const envelope = (k: number) => (k <= 0 || k >= 1 ? 0 : Math.min(1, k / 0.2) * Math.min(1, (1 - k) / 0.3));

const lado = (o: ObjetoDePecas, nome: string, i: number) => {
  const pecas = o.pecas.filter((p) => p.parte === nome);
  const z = pecas.length ? pecas.reduce((s, p) => s + p.pos[2], 0) / pecas.length : 0;
  return Math.abs(z) > 0.01 ? Math.sign(z) : i % 2 ? -1 : 1;
};

/** A pose de cada parte e do corpo da criatura no quadro (puro: o teste e o desenho usam a mesma) */
export function posesDaCriatura(o: ObjetoDePecas, m: MedidasDaCriatura, e: EstadoDaCriatura): PosesDaCriatura {
  const ator = o.ator ?? {};
  const t = e.quadro / 30;
  const s = e.semente;
  const partes: Record<string, PoseDaParte> = {};
  for (const [nome, p] of Object.entries(o.partes ?? {})) partes[nome] = poseParada(p, e.quadro);
  const pose = (giro: [number, number, number], extra: Partial<PoseDaParte> = {}): PoseDaParte => ({ giro, sobe: 0, escala: [1, 1, 1], luz: 1, ...extra });

  // As reações de agora
  const quanto = (tipo: TipoDeReacao) => e.reacoes.fica.filter((f) => f.tipo === tipo).reduce((soma, f) => soma + f.quanto, 0);
  const g = e.reacoes.golpe;
  const k = g ? g.desde / g.quadros : 0;
  const no = (tipo: TipoDeReacao) => (g && g.tipo === tipo ? envelope(k) : 0);
  const forte = Math.max(no("pular"), no("comemorar"), no("rugir"), no("acenar"));

  // O corpo: o passo (desce quando as pernas abrem, para o pé ficar no chão), o pulo e os giros
  const andando = limitar(e.andando, 0, 1);
  const fase = (e.distancia / (m.passada * (e.correndo ? 1.7 : 1))) * Math.PI * 2;
  const amplitude = (p?: ParteDoObjeto) => (p && (p.forca ?? 0) > 0 ? (p.forca as number) : e.correndo ? 0.7 : 0.45);
  const temPernas = Boolean(ator.pernas?.length);
  let sobe = temPernas ? -(m.quadril / m.escala) * (1 - Math.cos(amplitude() * andando * Math.sin(fase))) : 0;
  if (g?.tipo === "pular") sobe += Math.sin(Math.min(1, k) * Math.PI) * 0.35 * (m.quadril / m.escala);
  if (g?.tipo === "comemorar") sobe += Math.abs(Math.sin(k * Math.PI * 2)) * 0.16 * (m.quadril / m.escala);
  const giro: [number, number, number] = [0, 0, 0];
  if (g?.tipo === "tremer") giro[0] += Math.sin(g.desde * 1.9) * 3 * GRAU * (1 - k);
  if (g?.tipo === "assustar") {
    giro[0] += Math.sin(g.desde * 2.1) * 2 * GRAU * (1 - k);
    giro[2] += 8 * GRAU * envelope(k);
  }
  if (g?.tipo === "girar") giro[1] += Math.PI * 2 * suave(k);
  giro[2] -= 5 * GRAU * no("rugir");
  giro[2] -= 10 * GRAU * quanto("reverencia");
  const tombo = quanto("cair");
  const respira = 1 + Math.sin(t * 2.5 + s) * 0.012;

  // A cabeça: olha para quem fala (até 45° de lado e 25° para cima ou para baixo), acena nas batidas
  if (ator.cabeca && partes[ator.cabeca]) {
    const ladoDaCabeca = limitar(e.olharLado, -45, 45) * GRAU + ruido(t * 0.4, s + 2) * 3 * GRAU;
    let cima = limitar(-e.olharCima, -25, 25) * GRAU + ruido(t * 0.5, s + 9) * 3 * GRAU - e.batida * 6 * GRAU;
    cima += 25 * GRAU * (quanto("olhar-cima") - quanto("olhar-baixo"));
    cima -= 25 * GRAU * quanto("reverencia");
    cima -= 20 * GRAU * quanto("chorar") + (quanto("chorar") > 0 ? Math.max(0, Math.sin(t * Math.PI * 2 * 1.6)) ** 3 * 5 * GRAU : 0);
    cima += 22 * GRAU * no("rugir") + 15 * GRAU * no("comemorar") + 12 * GRAU * no("assustar");
    // Apontar sem braços: a cabeça acena uma vez para a frente
    if (g?.tipo === "apontar" && !ator.bracos?.length) cima -= Math.sin(Math.min(1, k * 1.6) * Math.PI) * 15 * GRAU;
    if (e.expressao === "brava") cima -= 6 * GRAU;
    const inclina = 12 * GRAU * quanto("pensar");
    partes[ator.cabeca] = pose([inclina, ladoDaCabeca, cima]);
  }

  // A boca: pela fala, pela expressão (parada) e no rugido
  if (ator.boca && partes[ator.boca]) {
    const rugido = g?.tipo === "rugir" ? (g.desde >= 6 && g.desde <= 30 ? Math.min(1, (g.desde - 6) / 4, (30 - g.desde) / 4 + 0.2) : 0) : 0;
    const abre = limitar(Math.max(e.abertura, BOCA_DA_EXPRESSAO[e.expressao ?? ""] ?? 0, rugido, 0.6 * no("comemorar")), 0, 1);
    if (ator.bocaJeito === "acende") partes[ator.boca] = pose([0, 0, 0], { escala: [1, 0.35 + 1.85 * abre, 1], luz: 0.7 + 0.3 * abre });
    else partes[ator.boca] = pose([0, 0, -abre * (ator.bocaAbre ?? 26) * GRAU]);
  }

  // Os olhos piscam (cada criatura no seu tempo, pela semente)
  if (ator.olhos && partes[ator.olhos]) {
    const ciclo = 96 + (Math.abs(s) % 5) * 9;
    const noCiclo = (((e.quadro + s * 37) % ciclo) + ciclo) % ciclo;
    partes[ator.olhos] = pose([0, 0, 0], { escala: [1, noCiclo < 4 ? 0.12 : 1, 1] });
  }

  // As pernas: alternam pela distância andada (par com fase 0, ímpar com meia volta: o trote em diagonal)
  (ator.pernas ?? []).forEach((nome, i) => {
    if (!partes[nome]) return;
    const a = amplitude(o.partes?.[nome]) * andando;
    partes[nome] = pose([0, 0, a * Math.sin(fase + (i % 2) * Math.PI)]);
  });

  // As asas: batem devagar parada, mais andando, forte no pulo, na festa e no rugido (abertas)
  (ator.asas ?? []).forEach((nome, i) => {
    if (!partes[nome]) return;
    const amp = 0.12 + 0.1 * andando + 0.45 * forte;
    const vel = 0.8 + 1.1 * andando + 1.6 * forte;
    const abertas = 0.35 * no("rugir") + 0.1 * forte;
    const bate = abertas + amp * Math.sin(t * Math.PI * 2 * vel + s);
    partes[nome] = pose([-lado(o, nome, i) * bate, 0, 0]);
  });

  // Os braços: balançam ao contrário das pernas; sobem na festa; o primeiro aponta e acena
  (ator.bracos ?? []).forEach((nome, i) => {
    if (!partes[nome]) return;
    const l = lado(o, nome, i);
    let frente = -amplitude() * 0.6 * andando * Math.sin(fase + (i % 2) * Math.PI) + ruido(t * 0.6, s + i * 5) * 3 * GRAU;
    let abre = 4 * GRAU + 150 * GRAU * no("comemorar");
    if (i === 0) {
      frente += 80 * GRAU * no("apontar");
      abre += 140 * GRAU * no("acenar") + (g?.tipo === "acenar" ? Math.sin(g.desde * 0.45) * 15 * GRAU * no("acenar") : 0);
    }
    partes[nome] = pose([-l * abre, 0, frente]);
  });

  return { partes, corpo: { sobe, giro, tombo, respira } };
}
