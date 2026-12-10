// Silhueta: o desenho de um elemento da paisagem (09/12/2026), o do kit ou o
// criado pela equipe (elementos.ts). As formas viram <path> na cor do tom (a cor
// da camada, a face clara, o vão do céu ou a luz); as partes mexem pelo quadro; a
// borda de luz do lado do sol é feita como na pessoa (FiguraArticulada): cópias na
// cor da luz, deslocadas para o lado da luz. Sem filtro, degradê, máscara nem
// Math.random (o render da nuvem é por software).

import React from "react";
import { misturar, type CoresDaCena } from "./cores";
import { caminhoDaForma, movimentoDaParte2d, type DefDoElemento, type TomDaSilhueta } from "./elementos";

const f2 = (n: number) => n.toFixed(2);

/** A cor de cada tom, pela cor da camada e pelas cores da cena */
export function corDoTom(tom: TomDaSilhueta | undefined, cor: string, c: CoresDaCena) {
  switch (tom) {
    case "claro":
      return misturar(cor, c.luz, 0.1);
    case "ceu":
      return misturar(c.ceuBase, c.luz, 0.5);
    case "luz":
      return c.luz;
    default:
      return cor;
  }
}

export const ElementoNaPaisagem: React.FC<{
  def: DefDoElemento;
  /** A origem do elemento no desenho e os pixels por unidade */
  pos: { x: number; y: number; px: number };
  virada: 1 | -1;
  t: number;
  /** O quanto o elemento anda na cena (0 ou 1): as pernas ("anda") só mexem andando */
  andando: number;
  /** A cor da camada */
  cor: string;
  c: CoresDaCena;
  /** A borda de luz: 2 cópias (perto), 1 (meio no contraluz) ou nenhuma */
  borda: { forca: number; copias: 0 | 1 | 2 };
  /** De que lado da tela vem a luz (já com o espelho) */
  ladoDaLuz: 1 | -1;
  espelhada: boolean;
  /** Quanto a tela aumenta o elemento além da escala (câmera e plano): a borda fica fina em qualquer plano */
  zoomDaTela: number;
  opacidade: number;
  /** O desenho dos elementos do kit (vem da Paisagem, que tem os componentes) */
  kit?: (cor: string, porta: string) => React.ReactNode;
}> = ({ def, pos, virada, t, andando, cor, c, borda, ladoDaLuz, espelhada, zoomDaTela, opacidade, kit }) => {
  const el = def.el;
  // As partes: a conta de cada uma uma vez por quadro
  const partes = new Map(
    Object.entries(el?.partes ?? {}).map(([nome, parte]) => {
      const m = movimentoDaParte2d(parte, t, andando);
      const [px, py] = parte.pivo;
      const giro = Math.abs(m.giro) > 0.01;
      const mexe = giro || Math.abs(m.sobe) > 0.01 || Math.abs(m.escala - 1) > 0.001;
      return [
        nome,
        {
          transform: mexe ? `translate(${f2(px)} ${f2(py - m.sobe)}) rotate(${f2(m.giro)}) scale(${m.escala.toFixed(4)}) translate(${f2(-px)} ${f2(-py)})` : undefined,
          opacidade: m.opacidade,
        },
      ];
    }),
  );
  const caminhos = el ? el.formas.map((f) => ({ f, ...caminhoDaForma(f) })) : [];
  const formas = (corUnica: string | null) =>
    el
      ? caminhos.map(({ f, d, traco }, i) => {
          // Na borda de luz não entram a luz, o vão do céu e o que pede para ficar fora
          if (corUnica && (f.tom === "luz" || f.tom === "ceu" || f.semBorda)) return null;
          const tinta = corUnica ?? corDoTom(f.tom, cor, c);
          const parte = f.parte ? partes.get(f.parte) : undefined;
          const juntas = (parte?.opacidade ?? 1) * (f.opacidade ?? 1);
          const op = juntas < 1 ? Number(juntas.toFixed(3)) : undefined;
          return traco ? (
            <path key={i} d={d} fill="none" stroke={tinta} strokeWidth={traco} strokeLinecap="round" strokeLinejoin="round" transform={parte?.transform} strokeOpacity={op} />
          ) : (
            <path key={i} d={d} fill={tinta} transform={parte?.transform} fillOpacity={op} />
          );
        })
      : kit?.(corUnica ?? cor, corUnica ?? misturar(c.ceuBase, c.luz, 0.4));
  // A borda: 2,6 px na tela, para o lado da luz e um tico para cima (como a pessoa)
  const lado = ladoDaLuz * (espelhada ? -1 : 1) * virada;
  const desloca = (2.6 + Math.min(3, zoomDaTela - 1) * 0.7) / (pos.px * zoomDaTela);
  const corpo = (
    <g transform={`translate(${f2(pos.x)} ${f2(pos.y)}) scale(${(pos.px * virada).toFixed(4)} ${pos.px.toFixed(4)})`}>
      {borda.copias >= 2 && (
        <g opacity={borda.forca * 0.28} transform={`translate(${f2(lado * desloca * 2.4)} ${f2(-desloca * 0.8)})`}>
          {formas(c.luz)}
        </g>
      )}
      {borda.copias >= 1 && (
        <g opacity={Math.min(1, borda.forca * 1.25)} transform={`translate(${f2(lado * desloca)} ${f2(-desloca * 0.45)})`}>
          {formas(c.luz)}
        </g>
      )}
      {formas(null)}
    </g>
  );
  // A camada de opacidade só na entrada (no resto do tempo, nenhuma camada a mais no render)
  return opacidade < 1 ? <g opacity={opacidade.toFixed(3)}>{corpo}</g> : corpo;
};
