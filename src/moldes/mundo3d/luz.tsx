// A luz do céu (cena.luz: Deus falando, um milagre) dentro do mundo 3D: o feixe dourado que
// desce sobre o foco, um brilho no chão e uma luz quente de cima.
//
// O feixe é o mesmo trapézio de antes na tela (estreito no alto do quadro, largo no chão), mas
// desenhado DENTRO do mundo, num plano logo atrás de quem está no foco: o boneco 3D tampa o
// feixe, e o palito, desenhado por cima do mundo, também fica na frente dele. Antes o trapézio
// ia por cima da tela inteira (modo "screen") e o rosto de quem estava na luz ficava branco,
// com a borda dura atravessando a cara no close (crítica de 08/12/2026). Um cone de tamanho
// fixo no mundo não serve: no plano médio e no close o boneco ocupa quase o quadro todo e o
// cone virava um véu branco sem forma.

import React, { useMemo } from "react";
import * as THREE from "three";

type Ponto = [number, number, number];

/** O trapézio na tela (px de um quadro 1080x1920): a meia largura no alto e no chão */
const MEIA_NO_ALTO = 90;
const MEIA_NO_CHAO = 300;
/** Quanto atrás de quem está no foco fica o plano do feixe (m): atrás das costas */
const ATRAS = 0.7;

const VERTICE = /* glsl */ `
  attribute float lado;
  attribute float meia;
  varying vec2 vUv;
  varying float vLado;
  varying float vMeia;
  void main() {
    vUv = uv;
    vLado = lado;
    vMeia = meia;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Como antes: do alto (forte, claro) ao chão (fraco, mais dourado), mas com as bordas dos lados
// macias. A mistura é a de "screen" (o claro clareia sem estourar): ver blending abaixo
const FRAGMENTO_DO_FEIXE = /* glsl */ `
  uniform float forca;
  varying vec2 vUv;
  varying float vLado;
  varying float vMeia;
  void main() {
    float t = abs(vLado / max(vMeia, 0.0001));
    float lados = 1.0 - smoothstep(0.45, 1.0, t);
    // O pé do feixe também aparece (antes só o alto se via); a força acima de 1 deixa mais intenso
    float a = min(1.0, forca * mix(0.22, 0.85, vUv.y) * lados);
    vec3 cor = mix(vec3(1.0, 0.898, 0.541), vec3(1.0, 0.965, 0.812), vUv.y);
    gl_FragColor = vec4(cor * a, 1.0);
  }
`;

const VERTICE_DO_CHAO = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENTO_DO_CHAO = /* glsl */ `
  uniform float forca;
  varying vec2 vUv;
  void main() {
    float d = clamp(distance(vUv, vec2(0.5)) * 2.0, 0.0, 1.0);
    gl_FragColor = vec4(vec3(1.0, 0.953, 0.69) * forca * 0.7 * pow(1.0 - d, 2.0), 1.0);
  }
`;

/** "screen": 1 - (1 - a)(1 - b) = a + b(1 - a), o mesmo modo do desenho antigo */
const material = (vertexShader: string, fragmentShader: string) =>
  new THREE.ShaderMaterial({
    uniforms: { forca: { value: 0 } },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneMinusDstColorFactor,
    blendDst: THREE.OneFactor,
    side: THREE.DoubleSide,
  });

/**
 * Os 4 cantos do feixe no mundo: o trapézio da tela posto num plano de frente para a câmera,
 * na distância de quem está no foco mais ATRAS. null se o foco está atrás da câmera.
 */
export function cantosDoFeixe(camera: THREE.PerspectiveCamera, chao: Ponto, largura: number, altura: number): Ponto[] | null {
  const naCamera = new THREE.Vector3(...chao).applyMatrix4(camera.matrixWorldInverse);
  if (naCamera.z > -0.5) return null;
  const fundo = -naCamera.z + ATRAS;
  // A distância focal em px (a altura do quadro cobre o fov vertical)
  const focal = altura / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const tela = new THREE.Vector3(...chao).project(camera);
  const x = ((tela.x + 1) / 2) * largura;
  const y = ((1 - tela.y) / 2) * altura;
  const yDoChao = Math.min(altura, Math.max(altura * 0.36, y + altura * 0.0625));
  const escala = largura / 1080;
  const noMundo = (px: number, py: number): Ponto => {
    const p = new THREE.Vector3(((px - largura / 2) * fundo) / focal, (-(py - altura / 2) * fundo) / focal, -fundo).applyMatrix4(camera.matrixWorld);
    return [p.x, p.y, p.z];
  };
  // Alto-esquerda, alto-direita, chão-direita, chão-esquerda
  return [
    noMundo(x - MEIA_NO_ALTO * escala, 0),
    noMundo(x + MEIA_NO_ALTO * escala, 0),
    noMundo(x + MEIA_NO_CHAO * escala, yDoChao),
    noMundo(x - MEIA_NO_CHAO * escala, yDoChao),
  ];
}

/**
 * A luz do céu sobre quem está no foco (`chao`: o pé dele). `forca` de 0 a 1: entra devagar,
 * pulsa de leve e sai antes da troca de cena (quem chama calcula).
 */
export const FeixeDoCeu: React.FC<{ camera: THREE.PerspectiveCamera; chao: Ponto; forca: number; largura: number; altura: number }> = ({ camera, chao, forca, largura, altura }) => {
  const feixe = useMemo(() => material(VERTICE, FRAGMENTO_DO_FEIXE), []);
  const brilho = useMemo(() => material(VERTICE_DO_CHAO, FRAGMENTO_DO_CHAO), []);
  const alvo = useMemo(() => new THREE.Object3D(), []);
  const geometria = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(12), 3));
    // y do uv: 1 no alto, 0 no chão; lado e meia: a distância ao meio e a meia largura (px), que
    // variam em linha reta nos dois triângulos (as bordas macias saem retas, sem dobra na diagonal)
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([0, 1, 1, 1, 1, 0, 0, 0]), 2));
    g.setAttribute("lado", new THREE.BufferAttribute(new Float32Array([-MEIA_NO_ALTO, MEIA_NO_ALTO, MEIA_NO_CHAO, -MEIA_NO_CHAO]), 1));
    g.setAttribute("meia", new THREE.BufferAttribute(new Float32Array([MEIA_NO_ALTO, MEIA_NO_ALTO, MEIA_NO_CHAO, MEIA_NO_CHAO]), 1));
    g.setIndex([0, 3, 2, 0, 2, 1]);
    return g;
  }, []);
  const cantos = cantosDoFeixe(camera, chao, largura, altura);
  if (cantos) {
    (geometria.attributes.position.array as Float32Array).set(cantos.flat());
    geometria.attributes.position.needsUpdate = true;
  }
  feixe.uniforms.forca.value = forca;
  brilho.uniforms.forca.value = forca;
  // O brilho no chão: do tamanho da base do feixe na tela, na distância do foco
  const distancia = camera.position.distanceTo(new THREE.Vector3(...chao));
  const focal = altura / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const raio = Math.max(0.35, (MEIA_NO_CHAO * (largura / 1080) * distancia) / focal);
  return (
    <>
      {cantos && <mesh geometry={geometria} material={feixe} renderOrder={5} frustumCulled={false} />}
      <group position={chao}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} material={brilho} renderOrder={4}>
          <circleGeometry args={[raio, 48]} />
        </mesh>
        {/* A luz quente de cima: acende a cabeça e os ombros de quem está na luz, sem lavar o rosto */}
        <primitive object={alvo} />
        <spotLight position={[0, 10, 0]} target={alvo} angle={0.3} penumbra={0.8} decay={0} distance={0} intensity={0.9 * forca} color="#FFE2A0" />
      </group>
    </>
  );
};
