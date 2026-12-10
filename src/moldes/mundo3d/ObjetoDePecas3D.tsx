// Desenha um objeto feito de peças (pecas.ts) no Mundo3D: cada peça é uma forma
// simples com o material fosco do kit (o mesmo dos bichos e objetos feitos à
// mão), as peças de uma parte giram juntas em volta do pivô dela, e o que
// brilha não escurece. Por software (a nuvem), sombra de contato no chão.

import React, { useLayoutEffect, useMemo, useRef } from "react";
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { sombraMacia } from "./BonecoDePecas";
import { poseParada, type PoseDaParte } from "./criatura";
import { medidasDoObjeto, type ObjetoDePecas, type PecaDoObjeto } from "./pecas";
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

/** A sombra de contato no chão, por software (a nuvem: lá o sol não faz sombra) */
export const SombraDoObjeto: React.FC<{ medidas: ReturnType<typeof medidasDoObjeto>; tamanho?: number }> = ({ medidas: m, tamanho = 1 }) => {
  const software = useSoftware();
  if (!software) return null;
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[m.centro[0], 0.012, m.centro[2]]} scale={tamanho} renderOrder={1}>
      <planeGeometry args={[m.largura * 1.15, m.fundo * 1.15]} />
      <meshBasicMaterial map={sombraMacia(true)} transparent depthWrite={false} />
    </mesh>
  );
};

/**
 * As peças do objeto, cada parte girando em volta do pivô dela com a pose do quadro.
 * As partes com mãe (`pais`: a boca e os olhos da criatura, presos na cabeça, 09/12/2026)
 * são desenhadas dentro da mãe: vão junto quando ela vira.
 */
export const PecasDoObjeto: React.FC<{ objeto: ObjetoDePecas; poses: Record<string, PoseDaParte>; pais?: Record<string, string> }> = ({ objeto, poses, pais = {} }) => {
  const soltas = objeto.pecas.filter((p) => !p.parte);
  const partes = Object.keys(objeto.partes ?? {});
  return (
    <>
      {soltas.map((p, i) => (
        <Peca key={`s${i}`} peca={p} luz={1} />
      ))}
      {partes
        .filter((nome) => !pais[nome])
        .map((nome) => (
          <ParteDoObjeto key={nome} nome={nome} objeto={objeto} poses={poses} pais={pais} partes={partes} />
        ))}
    </>
  );
};

const ParteDoObjeto: React.FC<{ nome: string; objeto: ObjetoDePecas; poses: Record<string, PoseDaParte>; pais: Record<string, string>; partes: string[] }> = ({
  nome,
  objeto,
  poses,
  pais,
  partes,
}) => {
  const parte = objeto.partes?.[nome];
  const pose = poses[nome];
  if (!parte || !pose) return null;
  return (
    // Leva o pivô para a origem, gira e devolve: a parte mexe em volta do pivô
    <group position={[parte.pivo[0], parte.pivo[1] + pose.sobe, parte.pivo[2]]} rotation={pose.giro} scale={pose.escala}>
      <group position={[-parte.pivo[0], -parte.pivo[1], -parte.pivo[2]]}>
        {objeto.pecas
          .filter((p) => p.parte === nome)
          .map((p, i) => (
            <Peca key={`${nome}${i}`} peca={p} luz={pose.luz} />
          ))}
        {partes
          .filter((filha) => pais[filha] === nome)
          .map((filha) => (
            <ParteDoObjeto key={filha} nome={filha} objeto={objeto} poses={poses} pais={pais} partes={partes} />
          ))}
      </group>
    </group>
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
  const m = medidasDoObjeto(objeto);
  // Cada parte com o movimento dela (o "mov"), sem mãe: o mesmo desenho de antes
  const poses = Object.fromEntries(Object.entries(objeto.partes ?? {}).map(([nome, parte]) => [nome, poseParada(parte, frame)]));
  return (
    <group position={posicao} rotation={[0, giro, 0]} scale={escala}>
      {!semSombra && <SombraDoObjeto medidas={m} />}
      <PecasDoObjeto objeto={objeto} poses={poses} />
    </group>
  );
};

// ---------- Muitas cópias de uma vez (lugares criados, 09/12/2026) ----------
// O lugar espalha o mesmo objeto 10, 20 vezes (as rochas do planeta, os prédios de
// cristal): desenhar peça por peça seriam centenas de desenhos por quadro, caro no
// render por software. Aqui todas as peças viram uma geometria só (com a cor em cada
// vértice), e as cópias saem num InstancedMesh: 1 desenho para o fosco e 1 para o que
// brilha, por tipo. As partes não mexem: é cenário.

/** A geometria de uma peça já no lugar (o mesmo tamanho, giro e posição do <Peca>), com a cor em cada vértice */
function geometriaDaPeca(p: PecaDoObjeto): THREE.BufferGeometry {
  const [w, h, d] = p.tam;
  const g =
    p.forma === "caixa"
      ? new THREE.BoxGeometry(w, h, d)
      : p.forma === "esfera"
        ? new THREE.SphereGeometry(0.5, 14, 10)
        : p.forma === "cilindro"
          ? new THREE.CylinderGeometry(0.5, 0.5, 1, 12)
          : p.forma === "cone"
            ? new THREE.ConeGeometry(0.5, 1, 12)
            : p.forma === "capsula"
              ? new THREE.CapsuleGeometry(0.5, 1, 4, 10)
              : p.forma === "pedra"
                ? new THREE.DodecahedronGeometry(0.5, 0)
                : p.forma === "facetada"
                  ? new THREE.IcosahedronGeometry(0.5, 1)
                  : p.forma === "piramide"
                    ? new THREE.ConeGeometry(0.5, 1, 4)
                    : new THREE.TorusGeometry(0.5, 0.12, 8, 20);
  // A mesma ordem do mesh: escala, giro e posição
  g.scale(...escalaDa(p));
  const rot = p.rot ?? [0, 0, 0];
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rot[0] * GRAU, rot[1] * GRAU, rot[2] * GRAU)));
  g.translate(...p.pos);
  // Todas sem índice (o dodecaedro e o icosaedro já vêm assim): só assim juntam
  const solta = g.index ? g.toNonIndexed() : g;
  const cor = new THREE.Color(p.cor);
  const cores = new Float32Array(solta.attributes.position.count * 3);
  for (let i = 0; i < cores.length; i += 3) cor.toArray(cores, i);
  solta.setAttribute("color", new THREE.BufferAttribute(cores, 3));
  return solta;
}

const juntas = new Map<string, { fosca: THREE.BufferGeometry | null; brilho: THREE.BufferGeometry | null }>();
/** As peças do objeto juntas em duas geometrias (a fosca e a que brilha), feitas uma vez por objeto */
export function geometriaJunta(objeto: ObjetoDePecas) {
  const chave = `${objeto.id}:${JSON.stringify(objeto.pecas)}`;
  const pronta = juntas.get(chave);
  if (pronta) return pronta;
  const juntar = (pecas: PecaDoObjeto[]) => (pecas.length ? mergeGeometries(pecas.map(geometriaDaPeca), false) : null);
  const feita = { fosca: juntar(objeto.pecas.filter((p) => !p.brilho)), brilho: juntar(objeto.pecas.filter((p) => p.brilho)) };
  juntas.set(chave, feita);
  return feita;
}

type Copia = { x: number; z: number; escala: number; giro: number };

const Copias: React.FC<{ geometria: THREE.BufferGeometry; copias: Copia[]; children: React.ReactNode; renderOrder?: number }> = ({ geometria, copias, children, renderOrder }) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const malha = ref.current;
    if (!malha) return;
    const m = new THREE.Object3D();
    copias.forEach((c, i) => {
      m.position.set(c.x, 0, c.z);
      m.rotation.set(0, c.giro, 0);
      m.scale.setScalar(c.escala);
      m.updateMatrix();
      malha.setMatrixAt(i, m.matrix);
    });
    malha.instanceMatrix.needsUpdate = true;
    malha.computeBoundingSphere();
  }, [copias]);
  return (
    <instancedMesh ref={ref} args={[geometria, undefined, copias.length]} renderOrder={renderOrder} frustumCulled={false}>
      {children}
    </instancedMesh>
  );
};

/** Várias cópias de um objeto feito de peças, paradas, como cenário (um desenho por material) */
export const ObjetosEspalhados: React.FC<{ objeto: ObjetoDePecas; copias: Copia[] }> = ({ objeto, copias }) => {
  const software = useSoftware();
  const { fosca, brilho } = geometriaJunta(objeto);
  // A sombra de contato (por software o sol não faz sombra): um plano macio debaixo de cada cópia
  const sombra = useMemo(() => {
    const m = medidasDoObjeto(objeto);
    const g = new THREE.PlaneGeometry(m.largura * 1.15, m.fundo * 1.15);
    g.rotateX(-Math.PI / 2);
    g.translate(m.centro[0], 0.012, m.centro[2]);
    return g;
  }, [objeto]);
  if (!copias.length) return null;
  return (
    <>
      {software && (
        <Copias geometria={sombra} copias={copias} renderOrder={1}>
          <meshBasicMaterial map={sombraMacia(true)} transparent depthWrite={false} />
        </Copias>
      )}
      {fosca && (
        <Copias geometria={fosca} copias={copias}>
          <Fosco vertexColors roughness={1} flatShading />
        </Copias>
      )}
      {brilho && (
        <Copias geometria={brilho} copias={copias}>
          <meshBasicMaterial vertexColors toneMapped={false} />
        </Copias>
      )}
    </>
  );
};
