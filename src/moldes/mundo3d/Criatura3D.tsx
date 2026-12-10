// Desenha uma criatura que atua (09/12/2026): o objeto de peças com "ator" (pecas.ts)
// no lugar de um boneco. A conta da pose é de criatura.ts (pura); aqui só a boca pela
// voz (as formas do Rhubarb, como no BonecoDePecas) e o desenho: as mesmas peças e o
// mesmo material fosco do ObjetoDePecas3D, com a boca e os olhos presos na cabeça.
// Sem partícula e sem geometria nova: custa o mesmo que um objeto próprio.

import React, { useMemo } from "react";
import { useCurrentFrame } from "remotion";
import { FALANDO, formaDoRhubarb, type FormaDaBoca, type Palavra } from "../../componentes/personagens/Boneco";
import { aberturaDaForma, paisDasPartes, posesDaCriatura, type EstadoDaCriatura, type MedidasDaCriatura } from "./criatura";
import { PecasDoObjeto, SombraDoObjeto } from "./ObjetoDePecas3D";
import { medidasDoObjeto, type ObjetoDePecas } from "./pecas";

const GRAU = Math.PI / 180;

export const Criatura3D: React.FC<{
  objeto: ObjetoDePecas;
  medidas: MedidasDaCriatura;
  /** Os pés no mundo */
  posicao: [number, number, number];
  /** O giro desenhado (rumoDaCriatura) */
  giro: number;
  estado: Omit<EstadoDaCriatura, "abertura">;
  /** As palavras que ela diz agora (a boca mexe) */
  palavras: Palavra[];
  boca?: FormaDaBoca[];
}> = ({ objeto, medidas, posicao, giro, estado, palavras, boca }) => {
  const frame = useCurrentFrame();
  // A boca: a forma do Rhubarb da voz; sem a voz (na prévia), o ciclo de quem fala
  const falando = palavras.some((q) => q.inicio <= frame && frame < q.fim);
  const forma = boca?.length ? formaDoRhubarb(boca, frame) : falando ? FALANDO[Math.floor(frame / 3) % FALANDO.length] : null;
  const poses = posesDaCriatura(objeto, medidas, { ...estado, abertura: aberturaDaForma(forma) });
  const pais = useMemo(() => paisDasPartes(objeto), [objeto]);
  const m = useMemo(() => medidasDoObjeto(objeto), [objeto]);
  const { corpo } = poses;
  const k = medidas.escala;
  // O tombo gira na borda do corpo (do lado direito); o resto gira no quadril, no meio do corpo
  const borda = medidas.borda / k;
  const quadril = medidas.quadril / k;
  const meio = m.centro[0];
  return (
    <group position={posicao} rotation={[0, giro, 0]} scale={k}>
      {/* A sombra fica no chão e diminui quando ela pula */}
      <SombraDoObjeto medidas={m} tamanho={1 - Math.min(0.4, Math.max(0, corpo.sobe) / Math.max(0.5, m.alto))} />
      <group position={[0, 0, borda]} rotation={[corpo.tombo * 75 * GRAU, 0, 0]}>
        <group position={[0, 0, -borda]}>
          <group position={[meio, quadril + corpo.sobe, 0]} rotation={corpo.giro} scale={[1, corpo.respira, 1]}>
            <group position={[-meio, -quadril, 0]}>
              <PecasDoObjeto objeto={objeto} poses={poses.partes} pais={pais} />
            </group>
          </group>
        </group>
      </group>
    </group>
  );
};
