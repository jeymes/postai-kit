// Silhueta: a pessoa pequena da paisagem, montada por articulações (cabeça,
// pescoço, quadril, joelhos, pés, cotovelos, mãos e a barra do manto). Cada
// pose é um conjunto de pontos; um gesto na palavra leva de uma pose para a
// outra misturando os pontos (sem salto). Desde 09/12/2026 o corpo é uma
// silhueta de verdade (cabeça de perfil com pano e barba, manto com barra,
// braços e pernas afinando, mãos e sandálias) e a borda de luz fica só do lado
// de onde vem a luz (antes: palito com uma bola e um halo em volta).

import React from "react";
import type { PoseDaFigura } from "./schema";

type Pt = [number, number];
export interface Pose {
  cabeca: Pt;
  pescoco: Pt;
  quadril: Pt;
  joelhoA: Pt;
  peA: Pt;
  joelhoB: Pt;
  peB: Pt;
  cotoveloA: Pt;
  maoA: Pt;
  cotoveloB: Pt;
  maoB: Pt;
  barraA: Pt;
  barraB: Pt;
}

// Os pés no (0, 0), virada para a direita (+x); A é o lado de trás, B o da frente
const DE_PE: Pose = {
  cabeca: [3, -140],
  pescoco: [0, -125],
  quadril: [0, -76],
  joelhoA: [-3, -38],
  peA: [-6, 0],
  joelhoB: [3, -38],
  peB: [6, 0],
  cotoveloA: [-12, -98],
  maoA: [-10, -74],
  cotoveloB: [14, -99],
  maoB: [20, -78],
  barraA: [-29, -1],
  barraB: [27, -1],
};

export const POSES: Record<PoseDaFigura, Pose> = {
  "de-pe": DE_PE,
  caminhando: { ...DE_PE, cabeca: [8, -138], pescoco: [4, -123], maoA: [-8, -75], maoB: [18, -76], barraA: [-27, -5], barraB: [29, -5] },
  "bracos-abertos": { ...DE_PE, cabeca: [1, -141], cotoveloA: [-24, -136], maoA: [-42, -166], cotoveloB: [24, -136], maoB: [42, -166] },
  ajoelhada: {
    cabeca: [8, -111],
    pescoco: [5, -95],
    quadril: [-2, -50],
    joelhoA: [22, -6],
    peA: [-24, -2],
    joelhoB: [24, -8],
    peB: [-22, -3],
    cotoveloA: [14, -70],
    maoA: [20, -86],
    cotoveloB: [16, -72],
    maoB: [21, -88],
    barraA: [-28, -1],
    barraB: [28, -2],
  },
  // 11/12/2026: era um bloco escuro com o braço torto (a cabeça sumia atrás do manto). Agora é
  // de joelhos, sentada nos calcanhares, as costas curvas, a testa perto do chão e as mãos à frente
  prostrada: {
    cabeca: [44, -18],
    pescoco: [27, -37],
    quadril: [-12, -35],
    joelhoA: [14, -5],
    peA: [-30, -2],
    joelhoB: [16, -5],
    peB: [-28, -3],
    cotoveloA: [40, -14],
    maoA: [60, -3],
    cotoveloB: [42, -15],
    maoB: [64, -3],
    barraA: [-30, -1],
    barraB: [20, -2],
  },
  // 11/12/2026: "aparece em pé": o tronco subia reto e o manto fechava até o chão, parecia
  // agachada. Agora o tronco inclina para trás, apoiada numa mão, e as pernas esticam à frente
  sentada: {
    cabeca: [-10, -84],
    pescoco: [-10, -67],
    quadril: [-14, -18],
    joelhoA: [22, -30],
    peA: [44, -1],
    joelhoB: [26, -26],
    peB: [50, -1],
    cotoveloA: [-26, -40],
    maoA: [-34, -4],
    cotoveloB: [6, -46],
    maoB: [24, -32],
    barraA: [-34, -1],
    barraB: [24, -22],
  },
};

const CHAVES = Object.keys(DE_PE) as Array<keyof Pose>;
const misturarPose = (a: Pose, b: Pose, k: number): Pose =>
  Object.fromEntries(CHAVES.map((c) => [c, [a[c][0] + (b[c][0] - a[c][0]) * k, a[c][1] + (b[c][1] - a[c][1]) * k]])) as unknown as Pose;
const suave = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/** Quadros que a troca de pose leva */
export const QUADROS_DO_GESTO = 16;

/**
 * A pose no quadro `t` da cena: começa em `inicial` e, em cada gesto (quadro em
 * que a palavra é dita, um tico antes), vai suave para a pose nova. `andando`
 * (0 a 1) diz o quanto ela está caminhando (as pernas e o braço balançam).
 */
export function poseNoTempo(inicial: PoseDaFigura, gestos: ReadonlyArray<{ quadro: number; pose: PoseDaFigura }>, t: number) {
  let pose = POSES[inicial];
  let andando = inicial === "caminhando" ? 1 : 0;
  for (const g of [...gestos].sort((a, b) => a.quadro - b.quadro)) {
    const k = suave((t - (g.quadro - 4)) / QUADROS_DO_GESTO);
    if (k <= 0) break;
    pose = misturarPose(pose, POSES[g.pose], k);
    andando = andando + ((g.pose === "caminhando" ? 1 : 0) - andando) * k;
  }
  return { pose, andando };
}

/** A pose com o passo (as pernas e os braços balançando) e a respiração */
function comMovimento(p: Pose, andando: number, t: number): Pose {
  const f = Math.sin(t / 7);
  const sobe = Math.max(0, Math.cos(t / 7));
  const r = Math.sin(t / 26) * 1.2;
  const q = { ...p };
  const mexe = (pt: Pt, dx: number, dy = 0): Pt => [pt[0] + dx, pt[1] + dy];
  if (andando > 0.01) {
    q.peA = mexe(p.peA, -f * 15 * andando, -sobe * 3 * andando);
    q.peB = mexe(p.peB, f * 15 * andando, -(1 - sobe) * 3 * andando);
    q.joelhoA = mexe(p.joelhoA, -f * 8 * andando);
    q.joelhoB = mexe(p.joelhoB, f * 8 * andando);
    q.maoA = mexe(p.maoA, f * 7 * andando);
    q.maoB = mexe(p.maoB, -f * 7 * andando);
    q.barraA = mexe(p.barraA, -Math.abs(f) * 4 * andando);
    q.barraB = mexe(p.barraB, Math.abs(f) * 4 * andando);
  }
  // Respira: o tronco e a cabeça sobem e descem de leve
  q.cabeca = mexe(q.cabeca, 0, r);
  q.pescoco = mexe(q.pescoco, 0, r * 0.8);
  return q;
}

const f1 = (n: number) => n.toFixed(1);

/**
 * Um membro afinando (braço, perna): um contorno que vai da largura `l0` em `a`
 * a `l1` em `b` e `l2` em `c`, com as pontas redondas. Antes era um traço da
 * mesma grossura (09/12/2026: "a sombra está feia", parecia um boneco de palito).
 */
function membro(a: Pt, b: Pt, c: Pt, l0: number, l1: number, l2: number): string {
  const perp = (u: Pt, v: Pt): Pt => {
    const dx = v[0] - u[0];
    const dy = v[1] - u[1];
    const n = Math.hypot(dx, dy) || 1;
    return [-dy / n, dx / n];
  };
  const n0 = perp(a, b);
  const n2 = perp(b, c);
  const soma: Pt = [n0[0] + n2[0], n0[1] + n2[1]];
  const ns = Math.hypot(soma[0], soma[1]) || 1;
  const n1: Pt = [soma[0] / ns, soma[1] / ns];
  const em = (q: Pt, n: Pt, l: number, sinal: number): string => `${f1(q[0] + n[0] * (l / 2) * sinal)} ${f1(q[1] + n[1] * (l / 2) * sinal)}`;
  // Os dois lados do membro em linha (o cotovelo e o joelho arredondados por um círculo por cima)
  return (
    `M${em(a, n0, l0, 1)} L${em(b, n1, l1, 1)} L${em(c, n2, l2, 1)} ` +
    `A${f1(l2 / 2)} ${f1(l2 / 2)} 0 0 1 ${em(c, n2, l2, -1)} L${em(b, n1, l1, -1)} L${em(a, n0, l0, -1)} ` +
    `A${f1(l0 / 2)} ${f1(l0 / 2)} 0 0 1 ${em(a, n0, l0, 1)} Z ` +
    `M${f1(b[0] - l1 / 2)} ${f1(b[1])} a${f1(l1 / 2)} ${f1(l1 / 2)} 0 1 0 ${f1(l1)} 0 a${f1(l1 / 2)} ${f1(l1 / 2)} 0 1 0 ${f1(-l1)} 0 Z`
  );
}

/**
 * A cabeça de perfil, virada para +x, centro no (0, 0) e o alto para -y: o
 * pano na cabeça caindo atrás até o ombro, a testa, o nariz, a barba. Vira junto
 * com o pescoço (na prostrada ela fica quase deitada).
 */
const CABECA =
  "M-13 6 C-17 -6 -13 -17 -1 -18 C9 -18.5 13.5 -12 13 -4 L16.5 1.5 L13.2 3.6 C13.8 6 13.4 8.6 11.6 10.2 C10.6 14 7.4 17.6 2.6 18.4 C-0.6 19 -3.6 17.6 -5 15.4 L-8.6 26 C-12.6 25.6 -16.6 22 -17.4 16.6 C-17.8 12.8 -15.6 9.4 -13 6 Z";

/** O corpo inteiro numa cor */
const Corpo: React.FC<{ p: Pose; cor: string }> = ({ p, cor }) => {
  // O tronco: a largura vai na perpendicular da linha quadril → pescoço
  const dx = p.pescoco[0] - p.quadril[0];
  const dy = p.pescoco[1] - p.quadril[1];
  const n = Math.hypot(dx, dy) || 1;
  const nx = -dy / n;
  const ny = dx / n;
  const ombro: Pt = [p.pescoco[0] + (p.quadril[0] - p.pescoco[0]) * 0.12, p.pescoco[1] + (p.quadril[1] - p.pescoco[1]) * 0.12];
  // O manto: ombros largos, cintura, e a barra abrindo em curva até os pés (com uma dobra na barra)
  const ombroA: Pt = [p.pescoco[0] + nx * 18, p.pescoco[1] + ny * 18 + 3];
  const ombroB: Pt = [p.pescoco[0] - nx * 18, p.pescoco[1] - ny * 18 + 3];
  const cinturaA: Pt = [p.quadril[0] + nx * 17, p.quadril[1] + ny * 17];
  const cinturaB: Pt = [p.quadril[0] - nx * 17, p.quadril[1] - ny * 17];
  // A barra do lado de cada ombro (o lado +n é o dos ombroA/cinturaA): sem isso o manto cruzava (virava uma ampulheta)
  const ladoDe = (q: Pt) => (q[0] - p.quadril[0]) * nx + (q[1] - p.quadril[1]) * ny;
  const [barraDoA, barraDoB] = ladoDe(p.barraA) >= ladoDe(p.barraB) ? [p.barraA, p.barraB] : [p.barraB, p.barraA];
  const meioDaBarra: Pt = [(p.barraA[0] + p.barraB[0]) / 2, (p.barraA[1] + p.barraB[1]) / 2 + 2.5];
  const manto =
    `M${f1(ombroA[0])} ${f1(ombroA[1])} ` +
    `Q${f1(p.pescoco[0] + nx * 3)} ${f1(p.pescoco[1] + ny * 3 - 6)} ${f1(ombroB[0])} ${f1(ombroB[1])} ` +
    `C${f1(ombroB[0] - nx * 4)} ${f1(ombroB[1] + 14)} ${f1(cinturaB[0] - nx * 1)} ${f1(cinturaB[1] - 10)} ${f1(cinturaB[0])} ${f1(cinturaB[1])} ` +
    `C${f1(cinturaB[0] + (barraDoB[0] - cinturaB[0]) * 0.35)} ${f1(cinturaB[1] + (barraDoB[1] - cinturaB[1]) * 0.5)} ${f1(barraDoB[0] - 2)} ${f1(barraDoB[1] - 14)} ${f1(barraDoB[0])} ${f1(barraDoB[1])} ` +
    `Q${f1((barraDoB[0] + meioDaBarra[0]) / 2)} ${f1(meioDaBarra[1] + 3)} ${f1(meioDaBarra[0])} ${f1(meioDaBarra[1])} ` +
    `Q${f1((barraDoA[0] + meioDaBarra[0]) / 2)} ${f1(meioDaBarra[1] - 2)} ${f1(barraDoA[0])} ${f1(barraDoA[1])} ` +
    `C${f1(barraDoA[0] + 2)} ${f1(barraDoA[1] - 14)} ${f1(cinturaA[0] + (barraDoA[0] - cinturaA[0]) * 0.35)} ${f1(cinturaA[1] + (barraDoA[1] - cinturaA[1]) * 0.5)} ${f1(cinturaA[0])} ${f1(cinturaA[1])} ` +
    `C${f1(cinturaA[0] + nx * 1)} ${f1(cinturaA[1] - 10)} ${f1(ombroA[0] + nx * 4)} ${f1(ombroA[1] + 14)} ${f1(ombroA[0])} ${f1(ombroA[1])} Z`;
  // A cabeça gira com o pescoço
  const ang = (Math.atan2(p.cabeca[1] - p.pescoco[1], p.cabeca[0] - p.pescoco[0]) * 180) / Math.PI + 90;
  // O pé (sandália) aponta para a frente (+x)
  const pe = (q: Pt) => `M${f1(q[0] - 4)} ${f1(q[1] + 1)} L${f1(q[0] - 4)} ${f1(q[1] - 5)} Q${f1(q[0] + 6)} ${f1(q[1] - 6)} ${f1(q[0] + 11)} ${f1(q[1] - 1)} L${f1(q[0] + 11)} ${f1(q[1] + 1)} Z`;
  const mao = (m: Pt, cot: Pt) => {
    const a = Math.atan2(m[1] - cot[1], m[0] - cot[0]);
    return <ellipse cx={m[0] + Math.cos(a) * 1.5} cy={m[1] + Math.sin(a) * 1.5} rx={5} ry={3.8} transform={`rotate(${f1((a * 180) / Math.PI)} ${f1(m[0] + Math.cos(a) * 1.5)} ${f1(m[1] + Math.sin(a) * 1.5)})`} />;
  };
  return (
    <g fill={cor}>
      <path d={membro(p.quadril, p.joelhoA, p.peA, 14, 10, 7)} />
      <path d={membro(p.quadril, p.joelhoB, p.peB, 14, 10, 7)} />
      <path d={pe(p.peA)} />
      <path d={pe(p.peB)} />
      {/* O braço de trás fica atrás do manto */}
      <path d={membro(ombro, p.cotoveloA, p.maoA, 12, 10, 9)} />
      {mao(p.maoA, p.cotoveloA)}
      <path d={manto} />
      {/* O pescoço */}
      <path d={membro(p.pescoco, [(p.pescoco[0] + p.cabeca[0]) / 2, (p.pescoco[1] + p.cabeca[1]) / 2], p.cabeca, 10, 9, 9)} />
      <path d={CABECA} transform={`translate(${f1(p.cabeca[0])} ${f1(p.cabeca[1])}) rotate(${f1(ang)}) scale(0.8)`} />
      {/* O braço da frente, com a manga larga, por cima */}
      <path d={membro(ombro, p.cotoveloB, p.maoB, 13, 11, 10)} />
      {mao(p.maoB, p.cotoveloB)}
    </g>
  );
};

export const FiguraArticulada: React.FC<{
  inicial: PoseDaFigura;
  gestos: ReadonlyArray<{ quadro: number; pose: PoseDaFigura }>;
  t: number;
  x: number;
  y: number;
  escala: number;
  cor: string;
  luz?: string;
  forcaDaLuz?: number;
  /**
   * De que lado da tela vem a luz (1 = da direita, -1 = da esquerda), já com o
   * espelho da paisagem: a borda de luz fica só desse lado, como no contraluz de
   * verdade (antes era a figura inteira maior atrás, um halo que borrava tudo).
   */
  ladoDaLuz?: 1 | -1;
  /** A paisagem está espelhada (a borda troca de lado dentro do espelho) */
  espelhada?: boolean;
  /** Quanto a tela aumenta a figura além da escala (câmera e plano): a borda fica fina em qualquer plano */
  zoomDaTela?: number;
  virada?: 1 | -1;
  /** Andar pela cena: quanto anda (x, y) do começo ao fim e o progresso (0 a 1) */
  anda?: { dx: number; dy: number; p: number; encolhe?: number };
}> = ({ inicial, gestos, t, x, y, escala, cor, luz, forcaDaLuz = 0.5, ladoDaLuz = 1, espelhada = false, zoomDaTela = 1, virada = 1, anda }) => {
  const { pose, andando } = poseNoTempo(inicial, gestos, t);
  const p = comMovimento(pose, andando, t);
  const ax = anda ? anda.dx * anda.p * andando : 0;
  const ay = anda ? anda.dy * anda.p * andando : 0;
  const e = escala * (anda?.encolhe ? 1 - anda.encolhe * anda.p * andando : 1);
  // A borda: 2,6 px na tela, para o lado da luz e um tico para cima
  const lado = ladoDaLuz * (espelhada ? -1 : 1) * virada;
  const desloca = (2.6 + Math.min(3, zoomDaTela - 1) * 0.7) / (e * zoomDaTela);
  return (
    <g transform={`translate(${x + ax} ${y + ay}) scale(${e * virada} ${e})`}>
      {luz && (
        <>
          {/* Um brilho largo e fraco (a luz que vaza pela borda) e o fio de luz forte */}
          <g opacity={forcaDaLuz * 0.28} transform={`translate(${f1(lado * desloca * 2.4)} ${f1(-desloca * 0.8)})`}>
            <Corpo p={p} cor={luz} />
          </g>
          <g opacity={Math.min(1, forcaDaLuz * 1.25)} transform={`translate(${f1(lado * desloca)} ${f1(-desloca * 0.45)})`}>
            <Corpo p={p} cor={luz} />
          </g>
        </>
      )}
      <Corpo p={p} cor={cor} />
    </g>
  );
};
