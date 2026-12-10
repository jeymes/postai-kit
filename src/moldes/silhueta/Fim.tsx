// Silhueta: o cartão do fim no mesmo visual do vídeo (2ª rodada, 28/11/2026).
// No lugar do cartão branco do kit: a última paisagem escurece, o logo pequeno
// num anel dourado, o nome da marca em versal, a chamada grande em serifa clara,
// um fio dourado e o botão discreto (contorno dourado). Tudo acima de 1540 px
// (embaixo ficam os botões do app). A regra do fim do kit continua: o
// renderizar tira este cartão quando o dono escolheu só a vinheta ou a luz.

import React from "react";
import { Easing, Img, interpolate, useCurrentFrame } from "remotion";
import { mesmoTexto } from "../../componentes/texto/destaque";
import { marca } from "../../nucleo/marca";
import type { CoresDaCena } from "./cores";
import { SERIFA, Versal } from "./Textos";

const entra = (t: number, de: number, d = 16) => interpolate(t, [de, de + d], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });

export const FimDaSilhueta: React.FC<{ chamada: string; botao: string; cores: Pick<CoresDaCena, "ouroDaLegenda"> }> = ({ chamada, botao, cores }) => {
  const t = useCurrentFrame();
  const ouro = cores.ouroDaLegenda;
  const tamanho = chamada.length > 60 ? 64 : chamada.length > 38 ? 72 : 82;
  const sobe = (de: number): React.CSSProperties => ({ opacity: entra(t, de), transform: `translateY(${(1 - entra(t, de)) * 24}px)` });
  const inicial = (marca.nome || "?").trim().charAt(0).toUpperCase();
  // O botão respira de leve (chama o olho sem gritar)
  const pulso = 1 + 0.025 * Math.sin(Math.max(0, t - 40) / 7);
  // A chamada e o botão com o mesmo texto (30/11/2026: saíam repetidos): fica só a chamada
  const comBotao = !mesmoTexto(chamada, botao);
  return (
    <div style={{ position: "absolute", inset: 0 }}>
      {/* A paisagem escurece por baixo (fica a lembrança do último quadro) */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          opacity: entra(t, 0, 20),
          background: "radial-gradient(ellipse 80% 55% at 50% 52%, rgba(8,6,4,0.72) 0%, rgba(8,6,4,0.86) 60%, rgba(8,6,4,0.94) 100%)",
        }}
      />
      <div style={{ position: "absolute", top: 520, left: 90, right: 90, display: "flex", flexDirection: "column", alignItems: "center", gap: 34 }}>
        <div style={{ ...sobe(4), width: 132, height: 132, borderRadius: "50%", border: `3px solid ${ouro}`, padding: 8, boxShadow: `0 0 40px ${ouro}40` }}>
          {marca.logo ? (
            <Img src={marca.logo} style={{ width: "100%", height: "100%", borderRadius: "50%", objectFit: "cover" }} />
          ) : (
            <div style={{ width: "100%", height: "100%", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: SERIFA, fontWeight: 700, fontSize: 64, color: ouro, background: "rgba(255,255,255,0.04)" }}>
              {inicial}
            </div>
          )}
        </div>
        <div style={sobe(10)}>
          <Versal texto={marca.nome} cor="#E9DFC9" fio={ouro} tamanho={28} />
        </div>
        <div style={{ ...sobe(16), fontFamily: SERIFA, fontWeight: 600, fontSize: tamanho, lineHeight: 1.08, color: "#FBF4E6", textAlign: "center", textShadow: "0 2px 18px rgba(0,0,0,0.6)" }}>{chamada}</div>
        <div style={{ width: 220 * entra(t, 24, 20), height: 2, background: ouro }} />
        {comBotao && (
          <div
            style={{
              ...sobe(30),
              transform: `${sobe(30).transform} scale(${pulso})`,
              border: `2px solid ${ouro}`,
              borderRadius: 60,
              padding: "16px 44px",
              fontFamily: SERIFA,
              fontWeight: 700,
              fontSize: 42,
              letterSpacing: "0.04em",
              color: ouro,
              background: "rgba(0,0,0,0.25)",
            }}
          >
            {botao}
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * A frase na luz do Silhueta (28/11/2026: "cada estilo com o seu fim"). No lugar da
 * cena escura genérica do kit: a última paisagem continua ao fundo, raios de luz
 * descem do alto, o versículo entra em serifa clara, a referência em versal dourada
 * e o botão com contorno dourado (o mesmo jeito do cartão do fim).
 */
export const FraseNaLuzDaSilhueta: React.FC<{
  frase: string;
  linha?: string;
  /** A fala depois da frase (puxa o próximo vídeo), que entra em ganchoEm */
  gancho?: string;
  ganchoEm?: number;
  botao: string;
  cores: Pick<CoresDaCena, "ouroDaLegenda">;
}> = ({ frase, linha, gancho, ganchoEm = 0, botao, cores }) => {
  const t = useCurrentFrame();
  const ouro = cores.ouroDaLegenda;
  const tamanho = frase.length > 110 ? 58 : frase.length > 70 ? 66 : 76;
  const sobe = (de: number): React.CSSProperties => ({ opacity: entra(t, de, 22), transform: `translateY(${(1 - entra(t, de, 22)) * 24}px)` });
  const brilho = entra(t, 0, 40);
  const pulso = 1 + 0.025 * Math.sin(Math.max(0, t - 60) / 7);
  return (
    <div style={{ position: "absolute", inset: 0 }}>
      <div style={{ position: "absolute", inset: 0, opacity: entra(t, 0, 24), background: "linear-gradient(180deg, rgba(8,6,4,0.35) 0%, rgba(8,6,4,0.6) 45%, rgba(8,6,4,0.9) 100%)" }} />
      {/* Os raios de luz descendo do alto, abrindo devagar */}
      <div
        style={{
          position: "absolute",
          left: -200,
          right: -200,
          top: -120,
          height: 1500,
          opacity: 0.6 * brilho,
          WebkitMaskImage: "linear-gradient(180deg, #000 0%, #000 45%, transparent 92%)",
          maskImage: "linear-gradient(180deg, #000 0%, #000 45%, transparent 92%)",
          background: `conic-gradient(from 150deg at 50% 0%, transparent 0deg, ${ouro}88 13deg, transparent 21deg, ${ouro}66 30deg, transparent 39deg, ${ouro}88 47deg, transparent 60deg, transparent 360deg)`,
          transform: `scaleX(${0.7 + 0.3 * brilho})`,
          transformOrigin: "50% 0%",
          mixBlendMode: "screen",
        }}
      />
      <div style={{ position: "absolute", top: 470, left: 90, right: 90, display: "flex", flexDirection: "column", alignItems: "center", gap: 36 }}>
        <div style={{ ...sobe(10), fontFamily: SERIFA, fontStyle: "italic", fontWeight: 500, fontSize: tamanho, lineHeight: 1.14, color: "#FBF4E6", textAlign: "center", textShadow: "0 2px 22px rgba(0,0,0,0.7)" }}>“{frase}”</div>
        {linha && (
          <div style={sobe(30)}>
            <Versal texto={linha} cor={ouro} fio={ouro} tamanho={30} />
          </div>
        )}
        {gancho && (
          <div style={{ ...sobe(Math.max(30, ganchoEm)), fontFamily: SERIFA, fontWeight: 600, fontSize: 40, lineHeight: 1.2, color: "#FBF4E6", textAlign: "center", textShadow: "0 2px 16px rgba(0,0,0,0.75)" }}>{gancho}</div>
        )}
        {/* O logo do canal, se houver, entre a referência e o botão (a luz não tem o cartão do fim) */}
        {marca.logo && (
          <div style={{ ...sobe(40), width: 120, height: 120, borderRadius: "50%", border: `3px solid ${ouro}`, padding: 7, boxShadow: `0 0 40px ${ouro}40` }}>
            <Img src={marca.logo} style={{ width: "100%", height: "100%", borderRadius: "50%", objectFit: "cover" }} />
          </div>
        )}
        <div
          style={{
            ...sobe(48),
            transform: `${sobe(48).transform} scale(${pulso})`,
            marginTop: 20,
            border: `2px solid ${ouro}`,
            borderRadius: 60,
            padding: "16px 44px",
            fontFamily: SERIFA,
            fontWeight: 700,
            fontSize: 42,
            letterSpacing: "0.04em",
            color: ouro,
            background: "rgba(0,0,0,0.3)",
          }}
        >
          {botao}
        </div>
      </div>
    </div>
  );
};
