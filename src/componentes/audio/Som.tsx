import { Audio } from "@remotion/media";
import React, { createContext, useContext } from "react";
import { interpolate, Sequence, staticFile } from "remotion";
import { arquivo } from "../base";

// Efeitos sonoros (public/sfx), feitos por código no Laços e trazidos para o
// kit. Copiado e adaptado do Som.tsx do Laços.

/** Liga/desliga os efeitos de tudo que está dentro (prop `efeitos` do molde) */
export const EfeitosContexto = createContext(true);

export const SONS = {
  toque: { volume: 0.55, quadros: 3 },
  transicao: { volume: 0.35, quadros: 14 },
  sucesso: { volume: 0.45, quadros: 24 },
  notificacao: { volume: 0.4, quadros: 14 },
  alerta: { volume: 0.45, quadros: 7 },
  chamada: { volume: 0.5, quadros: 36 },
  impacto: { volume: 0.7, quadros: 33 },
  congela: { volume: 0.5, quadros: 10 },
  brasa: { volume: 0.35, quadros: 60 },
  moeda: { volume: 0.45, quadros: 21 },
  brinde: { volume: 0.5, quadros: 30 },
  grilo: { volume: 0.4, quadros: 48 },
  tictac: { volume: 0.45, quadros: 33 },
  sininho: { volume: 0.4, quadros: 42 },
  fogos: { volume: 0.45, quadros: 66 },
  // Os do mundo 3D (npm run sons:mundo)
  passos: { volume: 0.5, quadros: 60 },
  rangido: { volume: 0.45, quadros: 42 },
  estalo: { volume: 0.75, quadros: 36 },
  // Os acontecimentos do Mundo 3D (09/12/2026, npm run sons:mundo): os loops emendam a cada (quadros - 8)
  chuva: { volume: 0.2, quadros: 120 },
  trovao: { volume: 0.5, quadros: 90 },
  vento: { volume: 0.18, quadros: 120 },
  agua: { volume: 0.22, quadros: 90 },
  ronco: { volume: 0.45, quadros: 90 },
  // Os do Quadro de evidências (npm run sons:evidencias): baixinhos, por baixo da voz
  datilografia: { volume: 0.2, quadros: 42 },
  carimbo: { volume: 0.42, quadros: 21 },
  risco: { volume: 0.2, quadros: 18 },
  whoosh: { volume: 0.16, quadros: 27 },
  projetor: { volume: 0.13, quadros: 120 },
} as const;

export type TipoSom = keyof typeof SONS;

/** Toca um efeito no quadro `em` da sequência atual */
export const Som: React.FC<{ tipo: TipoSom; em: number; volume?: number }> = ({ tipo, em, volume }) => {
  const ligado = useContext(EfeitosContexto);
  if (!ligado) return null;
  return (
    <Sequence from={Math.max(0, Math.round(em))} durationInFrames={SONS[tipo].quadros} layout="none" name={`Som: ${tipo}`}>
      <Audio src={staticFile(`sfx/${tipo}.wav`)} volume={() => volume ?? SONS[tipo].volume} />
    </Sequence>
  );
};

/** Música de fundo que baixa no último segundo. `volume` de 0 a 1 */
export const Musica: React.FC<{ src: string; total: number; volume?: number; inicioSeg?: number }> = ({
  src,
  total,
  volume = 0.6,
  inicioSeg = 0,
}) => (
  <Audio
    src={arquivo(src)}
    trimBefore={Math.round(inicioSeg * 30)}
    volume={(f) => interpolate(f, [0, 8, total - 30, total], [0, volume, volume, 0], { extrapolateRight: "clamp" })}
  />
);
