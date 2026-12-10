// O que os acontecimentos põem POR CIMA do 3D (09/12/2026): o clarão do raio e da
// explosão (uma camada de cor que pisca, por cima de tudo, até do palito) e, só no estilo
// palito, a chuva, a neve ou a poeira em 2D na frente dos palitos: o palito é desenhado
// por cima do 3D e, sem isso, ficava "fora" da chuva. Tudo função do quadro, com sorteio fixo.

import React, { useMemo } from "react";
import { AbsoluteFill } from "remotion";
import { sorteio } from "./animacao";
import type { Clima } from "./eventos";

const RISCOS = 60;

export const CamadaDoClima: React.FC<{ clima: Clima; palito: boolean; quadro: number; largura: number; altura: number }> = ({ clima, palito, quadro, largura, altura }) => {
  const pontos = useMemo(() => {
    const r = sorteio(808);
    return Array.from({ length: RISCOS }, () => ({ x: r(), y: r(), v: 0.8 + r() * 0.4, f: r() * 6.28 }));
  }, []);
  const tipo = !palito ? null : clima.chuva > 0.02 ? "chuva" : clima.neve > 0.02 ? "neve" : clima.poeira > 0.02 ? "poeira" : null;
  const forca = tipo === "chuva" ? clima.chuva : tipo === "neve" ? clima.neve : clima.poeira;
  const quantos = Math.round(RISCOS * Math.min(1, forca));
  const inclina = 0.06 + 0.3 * clima.vento;
  return (
    <>
      {tipo && quantos > 0 && (
        <AbsoluteFill style={{ pointerEvents: "none" }}>
          <svg width={largura} height={altura} viewBox={`0 0 ${largura} ${altura}`}>
            {pontos.slice(0, quantos).map((p, i) => {
              if (tipo === "chuva") {
                const y = ((p.y * altura + quadro * 70 * p.v) % (altura + 120)) - 60;
                const x = (((p.x * largura + quadro * 70 * p.v * inclina) % largura) + largura) % largura;
                return <line key={i} x1={x} y1={y} x2={x - 90 * inclina} y2={y - 90} stroke="#E4ECF5" strokeOpacity={0.35} strokeWidth={3} strokeLinecap="round" />;
              }
              if (tipo === "neve") {
                const y = (p.y * altura + quadro * 5 * p.v) % altura;
                const x = (((p.x * largura + Math.sin(quadro * 0.05 + p.f) * 30 + quadro * 2 * clima.vento) % largura) + largura) % largura;
                return <circle key={i} cx={x} cy={y} r={5 + p.v * 4} fill="#FFFFFF" fillOpacity={0.85} />;
              }
              const x = (((p.x * largura + quadro * 30 * p.v) % (largura + 200)) + largura + 200) % (largura + 200) - 100;
              const y = p.y * altura + Math.sin(quadro * 0.08 + p.f) * 12;
              return <line key={i} x1={x} y1={y} x2={x - 60} y2={y} stroke={clima.corDaPoeira} strokeOpacity={0.4} strokeWidth={3} strokeLinecap="round" />;
            })}
          </svg>
        </AbsoluteFill>
      )}
      {clima.clarao > 0.005 && <AbsoluteFill style={{ backgroundColor: clima.corDoClarao, opacity: clima.clarao, mixBlendMode: "screen", pointerEvents: "none" }} />}
    </>
  );
};
