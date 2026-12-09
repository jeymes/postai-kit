// Desenha um objeto feito de peças (pecas.ts) no Mundo3D: cada peça é uma forma
// simples com o material fosco do kit (o mesmo dos bichos e objetos feitos à
// mão), as peças de uma parte giram juntas em volta do pivô dela, e o que
// brilha não escurece. Por software (a nuvem), sombra de contato no chão.

import React from "react";
import { useCurrentFrame } from "remotion";
import { sombraMacia } from "./BonecoDePecas";
import { medidasDoObjeto, movimentoDaParte, type ObjetoDePecas, type PecaDoObjeto } from "./pecas";
import { Fosco, useSoftware } from "./software";

const GRAU = Math.PI / 180;

const Forma: React.FC<{ peca: PecaDoObjeto }> = ({ peca }) => {
  const [w, h, d] = peca.tam;
  switch (peca.forma) {
    case "caixa":
      return <boxGeometry args={[w, h, d]} />;
    case "esfera":
      return <sphereGeometry args={[0.5, 14, 10]} />;
    case "cilindro":
      return <cylinderGeometry args={[0.5, 0.5, 1, 12]} />;
    case "cone":
      return <coneGeometry args={[0.5, 1, 12]} />;
    case "capsula":
      return <capsuleGeometry args={[0.5, 1, 4, 10]} />;
    case "pedra":
      return <dodecahedronGeometry args={[0.5, 0]} />;
    case "facetada":
      return <icosahedronGeometry args={[0.5, 1]} />;
    case "piramide":
      return <coneGeometry args={[0.5, 1, 4]} />;
    case "anel":
      return <torusGeometry args={[0.5, 0.12, 8, 20]} />;
  }
};

/** A escala da forma (as que não são caixa têm tamanho 1 e crescem até `tam`) */
function escalaDa(peca: PecaDoObjeto): [number, number, number] {
  const [w, h, d] = peca.tam;
  if (peca.forma === "caixa") return [1, 1, 1];
  if (peca.forma === "capsula") return [w, h / 2, d];
  if (peca.forma === "anel") return [w, h, d * 4];
  return [w, h, d];
}

const Peca: React.FC<{ peca: PecaDoObjeto; luz: number }> = ({ peca, luz }) => {
  const rot = peca.rot ?? [0, 0, 0];
  return (
    <mesh castShadow position={peca.pos} rotation={[rot[0] * GRAU, rot[1] * GRAU, rot[2] * GRAU]} scale={escalaDa(peca)}>
      <Forma peca={peca} />
      {peca.brilho ? (
        <meshBasicMaterial color={peca.cor} transparent={luz < 1} opacity={luz} toneMapped={false} />
      ) : (
        <Fosco color={peca.cor} roughness={1} flatShading />
      )}
    </mesh>
  );
};

export const ObjetoDePecas3D: React.FC<{ objeto: ObjetoDePecas; posicao: [number, number, number]; giro?: number; escala?: number; semSombra?: boolean }> = ({
  objeto,
  posicao,
  giro = 0,
  escala = 1,
  semSombra,
}) => {
  const frame = useCurrentFrame();
  const software = useSoftware();
  const soltas = objeto.pecas.filter((p) => !p.parte);
  const partes = Object.entries(objeto.partes ?? {});
  const m = medidasDoObjeto(objeto);
  return (
    <group position={posicao} rotation={[0, giro, 0]} scale={escala}>
      {software && !semSombra && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[m.centro[0], 0.012, m.centro[2]]} renderOrder={1}>
          <planeGeometry args={[m.largura * 1.15, m.fundo * 1.15]} />
          <meshBasicMaterial map={sombraMacia(true)} transparent depthWrite={false} />
        </mesh>
      )}
      {soltas.map((p, i) => (
        <Peca key={`s${i}`} peca={p} luz={1} />
      ))}
      {partes.map(([nome, parte]) => {
        const mov = movimentoDaParte(parte, frame);
        const eixo = parte.eixo ?? "z";
        const giroDaParte: [number, number, number] = [eixo === "x" ? mov.giro : 0, eixo === "y" ? mov.giro : 0, eixo === "z" ? mov.giro : 0];
        return (
          // Leva o pivô para a origem, gira e devolve: a parte mexe em volta do pivô
          <group key={nome} position={[parte.pivo[0], parte.pivo[1] + mov.sobe, parte.pivo[2]]} rotation={giroDaParte} scale={mov.escala}>
            <group position={[-parte.pivo[0], -parte.pivo[1], -parte.pivo[2]]}>
              {objeto.pecas
                .filter((p) => p.parte === nome)
                .map((p, i) => (
                  <Peca key={`${nome}${i}`} peca={p} luz={mov.luz} />
                ))}
            </group>
          </group>
        );
      })}
    </group>
  );
};
