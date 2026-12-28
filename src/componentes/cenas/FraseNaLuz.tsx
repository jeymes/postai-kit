import React from "react";
import { AbsoluteFill, Audio, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { cores, fontes, marca } from "../../nucleo/marca";
import { FINAL_NA_LUZ, FPS } from "../../moldes/tempos";

// "Frase na luz": cena final escura, um feixe de luz desce do alto e a frase
// aparece grande na cor de destaque do canal, com brilho, palavra a palavra; a
// linha menor embaixo (autor, referência, fonte); o personagem pode aparecer
// no feixe; o logo da marca (se o canal tem logo) e o botão da chamada final do
// canal, tudo na mesma cena (09/12/2026: a receita da Bíblia pede "versículo na luz,
// referência embaixo, logo e botão", e sem o cartão do fim o logo não aparecia).
// Serve para qualquer estilo e qualquer canal (o campo "final"). Dura
// quadrosDoFinal (moldes/tempos.ts).

/**
 * A voz do narrador lendo a frase na luz (o npm run narrar grava em final.narracao):
 * entra quando o feixe já acendeu e sai suave, sem corte seco. Vai dentro da
 * Sequence do fim, em qualquer molde (o Silhueta desenha a luz do jeito dele).
 */
export const VozDoFinal: React.FC<{ narracao?: { audio: string; duracaoSeg: number } }> = ({ narracao }) => {
  if (!narracao) return null;
  const fim = Math.ceil(narracao.duracaoSeg * FPS);
  return (
    <Sequence from={FINAL_NA_LUZ.antesDaVoz} layout="none" name="Voz da frase">
      <Audio
        src={staticFile(narracao.audio)}
        volume={(f) => interpolate(f, [0, 2, fim - 4, fim], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}
      />
    </Sequence>
  );
};

/** Mistura a cor do canal (35%) com o amarelo claro da luz: o feixe e as partículas combinam com a frase */
const corDaLuz = (cor: string) => {
  const m = /^#([0-9a-f]{6})/i.exec(cor);
  if (!m) return "#FFF3C4";
  const n = parseInt(m[1], 16);
  const base = [255, 243, 196];
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return "#" + base.map((b, i) => Math.round(b * 0.65 + c[i] * 0.35).toString(16).padStart(2, "0")).join("");
};

export const FraseNaLuz: React.FC<{
  frase: string;
  linha?: string;
  /** A fala depois da frase (puxa o próximo vídeo), que entra em ganchoEm (10/12/2026) */
  gancho?: string;
  ganchoEm?: number;
  botao?: string;
  figura?: React.ReactNode;
  cor?: string;
}> = ({
  frase: versiculo,
  linha: referencia,
  gancho,
  ganchoEm = 0,
  botao,
  figura,
  cor = cores.destaque,
}) => {
  const DOURADO = cor;
  const luz = corDaLuz(cor);
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  // O feixe acende rápido e a frase entra logo (23/11/2026: o feixe ficava ~0,6 s
  // vazio e escuro antes da frase, e a frase demorava a aparecer inteira)
  const feixe = interpolate(frame, [0, 10], [0, 1], { extrapolateRight: "clamp" });
  const INICIO = 4;
  const PASSO = 2;
  const palavras = versiculo.split(/\s+/).filter(Boolean);
  const tamanho = versiculo.length > 110 ? 58 : versiculo.length > 70 ? 66 : 76;
  return (
    <AbsoluteFill style={{ background: "#0F1320" }}>
      <svg viewBox="0 0 1080 1920" width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
        <defs>
          <linearGradient id="feixe" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={luz} stopOpacity={0.55 * feixe} />
            <stop offset="1" stopColor={luz} stopOpacity={0} />
          </linearGradient>
        </defs>
        <polygon points="470,0 610,0 900,1920 180,1920" fill="url(#feixe)" />
        {Array.from({ length: 14 }, (_, i) => (
          <circle
            key={i}
            cx={330 + ((i * 97) % 420)}
            cy={(i * 173 + frame * (1.2 + (i % 3) * 0.4)) % 1920}
            r={3 + (i % 3)}
            fill={luz}
            opacity={0.25 * feixe}
          />
        ))}
      </svg>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: "0 110px", flexDirection: "column", gap: 40 }}>
        <div
          style={{
            fontFamily: fontes.titulo,
            fontWeight: 800,
            fontSize: tamanho,
            lineHeight: 1.25,
            color: DOURADO,
            textAlign: "center",
            // Contorno escuro: a cor do canal (rosé, laranja) quase sumia em cima do feixe claro
            WebkitTextStroke: `${Math.round(tamanho / 14)}px #0F1320`,
            paintOrder: "stroke fill",
            textShadow: `0 0 14px rgba(15,19,32,0.9), 0 0 30px ${cor}66`,
          }}
        >
          {palavras.map((palavra, i) => {
            const p = spring({ frame: frame - INICIO - i * PASSO, fps, config: { damping: 16 } });
            return (
              <span key={i} style={{ opacity: p, display: "inline-block", translate: `0 ${(1 - p) * 16}px`, marginRight: "0.28em" }}>
                {palavra}
              </span>
            );
          })}
        </div>
        {referencia && (
          <div
            style={{
              fontFamily: fontes.titulo,
              fontSize: 40,
              fontWeight: 700,
              letterSpacing: 2,
              color: "rgba(255,255,255,0.78)",
              opacity: interpolate(frame, [INICIO + palavras.length * PASSO, INICIO + 12 + palavras.length * PASSO], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
            }}
          >
            {referencia}
          </div>
        )}
        {gancho && (
          <div
            style={{
              fontFamily: fontes.titulo,
              fontSize: 44,
              fontWeight: 700,
              lineHeight: 1.2,
              color: "#FFFFFF",
              textAlign: "center",
              textShadow: "0 0 14px rgba(15,19,32,0.95)",
              opacity: interpolate(frame, [ganchoEm, ganchoEm + 10], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
              translate: `0 ${interpolate(frame, [ganchoEm, ganchoEm + 10], [16, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}px`,
            }}
          >
            {gancho}
          </div>
        )}
        {figura && (
          <div style={{ opacity: interpolate(frame, [2, 14], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }), marginTop: 10 }}>{figura}</div>
        )}
        {marca.logo && (
          <Img
            src={marca.logo}
            style={{
              width: 130,
              height: 130,
              borderRadius: "50%",
              objectFit: "cover",
              background: "#FFFFFF",
              border: `5px solid ${DOURADO}`,
              boxShadow: `0 0 34px ${cor}66`,
              opacity: interpolate(frame, [INICIO + 6 + palavras.length * PASSO, INICIO + 18 + palavras.length * PASSO], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
              scale: String(0.85 + 0.15 * spring({ frame: frame - INICIO - 6 - palavras.length * PASSO, fps, config: { damping: 14 } })),
            }}
          />
        )}
        {botao && (
          <div
            style={{
              marginTop: 30,
              background: DOURADO,
              color: cores.textoNoDestaque,
              fontFamily: fontes.titulo,
              fontWeight: 800,
              fontSize: 44,
              padding: "22px 56px",
              borderRadius: 60,
              scale: String(spring({ frame: frame - INICIO - 12 - palavras.length * PASSO, fps, config: { damping: 12 } })),
            }}
          >
            {botao}
          </div>
        )}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
