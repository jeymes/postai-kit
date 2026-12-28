// Os acontecimentos desenhados no Mundo 3D (09/12/2026): chuva, neve e poeira (partículas
// presas ao mundo em volta da câmera, então aparecem em todo plano e não pulam quando a
// câmera anda), fogo, explosão, fumaça, raio, água subindo, rachadura, arco-íris, meteoros
// e estrelas. A conta (quando, onde, quanto) está em eventos.ts; aqui só se desenha.
//
// Barato no render por software (a nuvem, SwiftShader): cada sistema de partículas é um
// InstancedMesh de material básico e sem sombra (até 1.500 partículas somando tudo), a
// fumaça tem no máximo 40 sprites pequenos, só 1 luz a mais (a do fogo ou da explosão), a
// água é opaca, nada faz sombra, e a geometria e o material são feitos uma vez: por quadro
// só mudam as matrizes e a opacidade.

import React, { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { sorteio } from "./animacao";
import {
  intensidade,
  LIMITES_DOS_EVENTOS,
  meteorosDoEvento,
  particula,
  particulasDoQuadro,
  centroDasParticulas,
  type Clima,
  type EventoNoTempo,
  type TipoDeParticula,
} from "./eventos";
import { useSoftware } from "./software";

type Ponto = [number, number, number];
const o = new THREE.Object3D();
const v = new THREE.Vector3();

/** O círculo macio da fumaça e da poeira (feito uma vez) */
let macia: THREE.CanvasTexture | null = null;
function texturaMacia() {
  if (macia) return macia;
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.45, "rgba(255,255,255,0.75)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  macia = new THREE.CanvasTexture(c);
  macia.colorSpace = THREE.SRGBColorSpace;
  return macia;
}

/** O risco do meteoro: forte na cabeça (direita) e sumindo no rabo */
let risco: THREE.CanvasTexture | null = null;
function texturaDoRisco() {
  if (risco) return risco;
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 8;
  const ctx = c.getContext("2d");
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 64, 0);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.85, "rgba(255,255,255,0.8)");
    g.addColorStop(1, "rgba(255,255,255,1)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 2, 64, 4);
  }
  risco = new THREE.CanvasTexture(c);
  risco.colorSpace = THREE.SRGBColorSpace;
  return risco;
}

// ---------- Chuva, neve e poeira ----------
const FORMA: Record<TipoDeParticula, { geometria: () => THREE.BufferGeometry; cor: string; opacidade: number; maximo: number }> = {
  chuva: { geometria: () => new THREE.PlaneGeometry(0.014, 0.6), cor: "#DCE6F0", opacidade: 0.42, maximo: 1200 },
  neve: { geometria: () => new THREE.CircleGeometry(0.035, 6), cor: "#F6F8FB", opacidade: 0.92, maximo: 800 },
  poeira: { geometria: () => new THREE.PlaneGeometry(0.22, 0.025), cor: "#D8B58A", opacidade: 0.5, maximo: 600 },
};

const Precipitacao: React.FC<{ tipo: TipoDeParticula; quantas: number; quadro: number; camera: THREE.PerspectiveCamera; semente: number; deriva: number; vento: number; cor?: string }> = ({
  tipo,
  quantas,
  quadro,
  camera,
  semente,
  deriva,
  vento,
  cor,
}) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  const forma = FORMA[tipo];
  const geometria = useMemo(() => forma.geometria(), [forma]);
  const material = useMemo(() => new THREE.MeshBasicMaterial({ color: forma.cor, transparent: true, opacity: forma.opacidade, depthWrite: false, side: THREE.DoubleSide }), [forma]);
  material.color.set(cor ?? forma.cor);
  useLayoutEffect(() => {
    const malha = ref.current;
    if (!malha) return;
    const lente: Ponto = [camera.position.x, camera.position.y, camera.position.z];
    camera.getWorldDirection(v);
    const centro = centroDasParticulas(lente, [lente[0] + v.x, lente[1] + v.y, lente[2] + v.z]);
    // A chuva cai inclinada pelo vento (o quanto anda de lado a cada quadro, sobre o quanto cai)
    const inclina = Math.atan((0.01 + 0.12 * vento) / 0.34);
    let n = 0;
    for (let i = 0; i < Math.min(quantas, forma.maximo); i++) {
      const p = particula(tipo, i, quadro, centro, lente, semente, deriva);
      if (!p) continue;
      o.position.set(p[0], p[1], p[2]);
      if (tipo === "chuva") {
        // Virada para a câmera só de lado (fica em pé), e deitada pelo vento
        const giro = Math.atan2(lente[0] - p[0], lente[2] - p[2]);
        o.rotation.set(0, giro, -inclina * Math.cos(giro), "YXZ");
      } else o.quaternion.copy(camera.quaternion);
      o.scale.setScalar(1);
      o.updateMatrix();
      malha.setMatrixAt(n++, o.matrix);
    }
    malha.count = n;
    malha.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geometria, material, forma.maximo]} frustumCulled={false} renderOrder={6} />;
};

// ---------- Fumaça (e a poeira que sobe do chão) ----------
/** Três faixas de opacidade (nova, meio, velha): o material básico não muda a opacidade por instância */
const FAIXAS = [0.55, 0.36, 0.17];

const Fumaca: React.FC<{
  onde: [number, number];
  desde: number;
  ate: number;
  quadro: number;
  camera: THREE.PerspectiveCamera;
  cor: string;
  quantos: number;
  /** Até onde sobe (m) */
  altura: number;
  /** O tamanho do sprite (m) */
  largura: number;
  /** Raio em volta do onde de onde nascem (a poeira do terremoto) */
  espalha?: number;
  semente: number;
  vento?: number;
  vida?: number;
}> = ({ onde, desde, ate, quadro, camera, cor, quantos, altura, largura, espalha = 0.25, semente, vento = 0, vida = 90 }) => {
  const refs = [useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null)];
  const geometria = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const materiais = useMemo(
    () => FAIXAS.map((op) => new THREE.MeshBasicMaterial({ map: texturaMacia(), color: cor, transparent: true, opacity: op, depthWrite: false })),
    [cor],
  );
  const n = Math.min(quantos, LIMITES_DOS_EVENTOS.fumaca);
  const sementes = useMemo(() => {
    const r = sorteio(semente);
    return Array.from({ length: n }, () => ({ a: r() * Math.PI * 2, d: Math.sqrt(r()) * espalha, f: r(), s: 0.75 + r() * 0.5 }));
  }, [semente, n, espalha]);
  useLayoutEffect(() => {
    const contas = [0, 0, 0];
    sementes.forEach((s, k) => {
      const nasce0 = desde + (k * vida) / n;
      if (quadro < nasce0) return;
      const idade = (quadro - nasce0) % vida;
      const nasceu = quadro - idade;
      if (nasceu > ate) return;
      const t = idade / vida;
      const faixa = Math.min(2, Math.floor(t * 3));
      const malha = refs[faixa].current;
      if (!malha) return;
      const sobe = 0.3 + t * altura;
      o.position.set(onde[0] + Math.cos(s.a) * (s.d + t * 0.5) + vento * t * 2.5, sobe, onde[1] + Math.sin(s.a) * (s.d + t * 0.5));
      o.quaternion.copy(camera.quaternion);
      o.rotateZ(s.f * 6.28 + t * 0.8);
      o.scale.setScalar(largura * s.s * (0.45 + 1.3 * t) * Math.min(1, idade / 6));
      o.updateMatrix();
      malha.setMatrixAt(contas[faixa]++, o.matrix);
    });
    refs.forEach((r, i) => {
      if (!r.current) return;
      r.current.count = contas[i];
      r.current.instanceMatrix.needsUpdate = true;
    });
  });
  return (
    <>
      {materiais.map((m, i) => (
        <instancedMesh key={i} ref={refs[i]} args={[geometria, m, n]} frustumCulled={false} renderOrder={7 + i} />
      ))}
    </>
  );
};

// ---------- Fogo ----------
/** A chama: um cone de 6 lados com a cor por vértice, clara embaixo e escura na ponta (sem luz: brilha igual de todo lado) */
function geometriaDaChama(base: string, meio: string, ponta: string) {
  const g = new THREE.ConeGeometry(0.5, 1, 6, 4);
  const cores: number[] = [];
  const pos = g.getAttribute("position");
  const a = new THREE.Color(base);
  const b = new THREE.Color(meio);
  const c = new THREE.Color(ponta);
  const k = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) + 0.5;
    if (t < 0.4) k.copy(a).lerp(b, t / 0.4);
    else k.copy(b).lerp(c, (t - 0.4) / 0.6);
    cores.push(k.r, k.g, k.b);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(cores, 3));
  return g;
}
const Fogo: React.FC<{ ev: EventoNoTempo; quadro: number; camera: THREE.PerspectiveCamera; vento: number }> = ({ ev, quadro, camera, vento }) => {
  const brasasRef = useRef<THREE.InstancedMesh>(null);
  const i = intensidade(ev, quadro);
  const env = i / Math.max(ev.forca, 0.01);
  const [ox, oz] = ev.onde ?? [0, 0];
  const raioMax = ev.cresce ? Math.max(0.8, 3 * ev.forca) : 0.3 + 0.9 * ev.forca;
  const tufos = useMemo(() => {
    const r = sorteio(ev.semente);
    return Array.from({ length: 8 }, (_, k) => {
      const ang = r() * Math.PI * 2;
      const dist = k === 0 ? 0 : raioMax * Math.sqrt(k / 8) * (0.75 + r() * 0.3);
      return { x: Math.cos(ang) * dist, z: Math.sin(ang) * dist, dist, tam: 0.75 + r() * 0.5, fase: r() * 6.28 };
    });
  }, [ev.semente, raioMax]);
  // Com "cresce", os tufos acendem do meio para fora (de 0,4 m até o raio todo em 5 s)
  const raioAgora = ev.cresce ? 0.4 + (raioMax - 0.4) * Math.min(1, Math.max(0, (quadro - ev.inicio) / 150)) : raioMax;
  // A chama: amarela embaixo, laranja no meio e vermelha na ponta (com cor: a cor no meio, clara embaixo)
  const chama = useMemo(() => {
    if (!ev.cor) return { grande: geometriaDaChama("#FFE27A", "#FF9A1F", "#E8401C"), lingua: geometriaDaChama("#FFF1A8", "#FFB43A", "#FF6A1F") };
    const claro = new THREE.Color(ev.cor).lerp(new THREE.Color("#FFFFFF"), 0.75).getStyle();
    const escuro = new THREE.Color(ev.cor).multiplyScalar(0.7).getStyle();
    return { grande: geometriaDaChama(claro, ev.cor, escuro), lingua: geometriaDaChama(claro, ev.cor, ev.cor) };
  }, [ev.cor]);
  const materialDaChama = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), []);
  const brilho = useMemo(
    () => new THREE.MeshBasicMaterial({ map: texturaMacia(), color: ev.cor ?? "#FF8A2A", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    [ev.cor],
  );
  const queimado = useMemo(
    () => new THREE.MeshBasicMaterial({ color: "#3B2E26", transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    [],
  );
  const brasaMaterial = useMemo(() => new THREE.MeshBasicMaterial({ color: ev.cor ?? "#FFB347", toneMapped: false }), [ev.cor]);
  const brasaGeometria = useMemo(() => new THREE.BoxGeometry(0.05, 0.05, 0.05), []);
  const ativos = tufos.filter((t) => t.dist <= raioAgora + 0.01);
  useLayoutEffect(() => {
    const malha = brasasRef.current;
    if (!malha) return;
    let n = 0;
    if (env > 0.05 && ativos.length) {
      const r = sorteio(ev.semente + 5);
      for (let j = 0; j < 120; j++) {
        const t = ativos[j % ativos.length];
        const fase = r();
        const lado = r() - 0.5;
        const vida = 45 + r() * 30;
        const idade = (quadro + fase * vida) % vida;
        const k = idade / vida;
        o.position.set(ox + t.x + lado * 0.5 + Math.sin(quadro * 0.1 + fase * 9) * 0.15 + vento * k * 1.5, 0.3 + k * (1.6 + 2.2 * ev.forca), oz + t.z + (r() - 0.5) * 0.5);
        o.quaternion.copy(camera.quaternion);
        o.scale.setScalar((1 - k) * env);
        o.updateMatrix();
        malha.setMatrixAt(n++, o.matrix);
      }
    }
    malha.count = n;
    malha.instanceMatrix.needsUpdate = true;
  });
  if (env <= 0 && quadro < ev.inicio) return null;
  // O chão queimado: escuro e macio embaixo do fogo; depois que apaga, fica mais claro até o lugar mudar
  queimado.opacity = quadro < ev.fim ? 0.6 : 0.4;
  const alturaDoFogo = (0.9 + 1.4 * ev.forca) * env;
  brilho.opacity = 0.4 * env;
  return (
    <group>
      {quadro >= ev.inicio && quadro < ev.ateOLugar && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[ox, 0.014, oz]} material={queimado} scale={Math.max(0.35, raioAgora * 0.85 + 0.15) * Math.min(1, (quadro - ev.inicio) / 20)}>
          <circleGeometry args={[1, 14]} />
        </mesh>
      )}
      {/* O brilho em volta (um sprite só, somando luz) */}
      {env > 0 && (
        <mesh position={[ox, alturaDoFogo * 0.45, oz]} quaternion={camera.quaternion.clone()} scale={(raioAgora * 2 + 1.6) * (1 + Math.sin(quadro * 0.5) * 0.04)} material={brilho} renderOrder={5}>
          <planeGeometry args={[1, 1]} />
        </mesh>
      )}
      {env > 0 &&
        ativos.map((t, k) => {
          const acende = ev.cresce ? Math.min(1, (raioAgora - t.dist) / 0.4 + 0.15) : 1;
          const tremula = 1 + Math.sin(quadro * 0.9 + t.fase) * 0.2 + Math.sin(quadro * 2.3 + t.fase * 2) * 0.1;
          const h = (0.9 + 1.4 * ev.forca) * t.tam * env * acende;
          const w = (0.5 + 0.45 * ev.forca) * t.tam * Math.max(0.3, acende);
          if (h < 0.02) return null;
          // Uma chama grande e duas línguas menores dos lados, cada uma balançando no seu tempo
          const linguas: Array<[number, number, number, number]> = [
            [0, 1, 1, 0],
            [w * 0.32, 0.62, 0.55, 0.35],
            [-w * 0.3, 0.5, 0.5, -0.3],
          ];
          return (
            <group key={k} position={[ox + t.x, 0, oz + t.z]} rotation={[0, t.fase, 0]}>
              {linguas.map(([dx, fh, fw, inclina], c) => {
                const hh = h * fh * (c ? 1 + Math.sin(quadro * 1.3 + t.fase + c * 2) * 0.18 : tremula);
                return (
                  <mesh
                    key={c}
                    geometry={c ? chama.lingua : chama.grande}
                    material={materialDaChama}
                    position={[dx, hh / 2, 0]}
                    rotation={[0, 0, inclina * 0.35 + Math.sin(quadro * 0.17 + t.fase + c) * 0.08 - vento * 0.25]}
                    scale={[w * fw, hh, w * fw]}
                  />
                );
              })}
            </group>
          );
        })}
      <instancedMesh ref={brasasRef} args={[brasaGeometria, brasaMaterial, 120]} frustumCulled={false} />
    </group>
  );
};

// ---------- Explosão ----------
const Explosao: React.FC<{ ev: EventoNoTempo; quadro: number; camera: THREE.PerspectiveCamera; vento: number }> = ({ ev, quadro, camera, vento }) => {
  const detritosRef = useRef<THREE.InstancedMesh>(null);
  const software = useSoftware();
  const dt = quadro - ev.inicio;
  const [ox, oz] = ev.onde ?? [0, 0];
  const bola = useMemo(() => new THREE.MeshBasicMaterial({ color: "#FFF2B0", toneMapped: false, transparent: true }), []);
  const anel = useMemo(() => new THREE.MeshBasicMaterial({ color: "#FFD08A", toneMapped: false, transparent: true, depthWrite: false, side: THREE.DoubleSide }), []);
  const pedaco = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const pedacoMaterial = useMemo(() => (software ? new THREE.MeshLambertMaterial({ color: "#4A3B30" }) : new THREE.MeshStandardMaterial({ color: "#4A3B30", roughness: 1 })), [software]);
  const voo = useMemo(() => {
    const r = sorteio(ev.semente + 11);
    return Array.from({ length: 20 }, () => {
      const ang = r() * Math.PI * 2;
      const vel = (0.06 + r() * 0.12) * (0.6 + ev.forca * 0.6);
      return { vx: Math.cos(ang) * vel, vz: Math.sin(ang) * vel, vy: 0.14 + r() * 0.2, tam: 0.12 + r() * 0.25, giro: r() * 0.4 };
    });
  }, [ev.semente, ev.forca]);
  useLayoutEffect(() => {
    const malha = detritosRef.current;
    if (!malha) return;
    let n = 0;
    if (dt >= 0 && quadro < ev.ateOLugar) {
      for (const d of voo) {
        // Sobe e cai (gravidade); no chão, fica
        const g = 0.012;
        const tChao = (2 * d.vy) / g;
        const t = Math.min(dt, tChao);
        o.position.set(ox + d.vx * t, Math.max(d.tam / 2, d.vy * t - (g * t * t) / 2 + 0.3), oz + d.vz * t);
        o.rotation.set(d.giro * t, d.giro * t * 0.7, 0);
        o.scale.setScalar(d.tam);
        o.updateMatrix();
        malha.setMatrixAt(n++, o.matrix);
      }
    }
    malha.count = n;
    malha.instanceMatrix.needsUpdate = true;
  });
  if (dt < 0) return null;
  // A bola de fogo cresce em 10 quadros, escurece e some até 40
  const k = ev.forca;
  const raio = 3.2 * k * (dt < 10 ? Math.sqrt((dt + 1) / 11) : 1 + (dt - 10) * 0.012);
  const corDaBola = dt < 4 ? "#FFF2B0" : dt < 14 ? new THREE.Color("#FFB347").lerp(new THREE.Color("#E8531F"), (dt - 4) / 10).getStyle() : new THREE.Color("#E8531F").lerp(new THREE.Color("#4A3A33"), Math.min(1, (dt - 14) / 20)).getStyle();
  bola.color.set(corDaBola);
  bola.opacity = dt < 14 ? 1 : Math.max(0, 1 - (dt - 14) / 26);
  anel.opacity = Math.max(0, 0.75 * (1 - dt / 22));
  return (
    <group>
      {dt < 40 && (
        <mesh position={[ox, raio * 0.55, oz]} scale={raio} material={bola} renderOrder={8}>
          <icosahedronGeometry args={[1, 1]} />
        </mesh>
      )}
      {dt < 22 && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[ox, 0.05, oz]} scale={1 + dt * 0.42 * k} material={anel} renderOrder={8}>
          <ringGeometry args={[0.75, 1, 24]} />
        </mesh>
      )}
      <instancedMesh ref={detritosRef} args={[pedaco, pedacoMaterial, 20]} frustumCulled={false} />
      <Fumaca onde={[ox, oz]} desde={ev.inicio + 6} ate={ev.fim} quadro={quadro} camera={camera} cor="#3E3A38" quantos={26} altura={7 * k + 2} largura={1.4 + 1.4 * k} espalha={0.8} semente={ev.semente + 3} vento={vento} vida={110} />
    </group>
  );
};

// ---------- Raio (o que cai num ponto e os de longe da tempestade) ----------
const PISCA = new Set([0, 1, 2, 4, 5]);

/** O zigue-zague do raio, de cima para baixo: os pontos (com semente) */
function zigueZague(semente: number, topo: Ponto, chao: Ponto, desvio: number): Ponto[] {
  const r = sorteio(semente);
  return Array.from({ length: 11 }, (_, k) => {
    const t = k / 10;
    const solto = k === 0 || k === 10 ? 0 : (r() - 0.5) * 2 * desvio * (1 - t * 0.5);
    return [topo[0] + (chao[0] - topo[0]) * t + solto, topo[1] + (chao[1] - topo[1]) * t, topo[2] + (chao[2] - topo[2]) * t + solto * 0.4] as Ponto;
  });
}

const cima = new THREE.Vector3(0, 1, 0);
const Faisca: React.FC<{ pontos: Ponto[]; grossura: number; materialForte: THREE.Material; materialBrilho: THREE.Material }> = ({ pontos, grossura, materialForte, materialBrilho }) => (
  <group>
    {pontos.slice(1).map((b, k) => {
      const a = pontos[k];
      const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const comprimento = dir.length();
      const q = new THREE.Quaternion().setFromUnitVectors(cima, dir.normalize());
      const meio: Ponto = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
      return (
        <group key={k} position={meio} quaternion={q}>
          <mesh scale={[grossura, comprimento * 1.04, grossura]} material={materialForte} renderOrder={9}>
            <boxGeometry args={[1, 1, 1]} />
          </mesh>
          <mesh scale={[grossura * 4, comprimento * 1.04, grossura * 4]} material={materialBrilho} renderOrder={9}>
            <boxGeometry args={[1, 1, 1]} />
          </mesh>
        </group>
      );
    })}
  </group>
);

const useMateriaisDoRaio = () =>
  useMemo(
    () => ({
      forte: new THREE.MeshBasicMaterial({ color: "#F4F8FF", toneMapped: false, fog: false }),
      brilho: new THREE.MeshBasicMaterial({ color: "#9FC3FF", toneMapped: false, fog: false, transparent: true, opacity: 0.32, depthWrite: false }),
      marca: new THREE.MeshBasicMaterial({ color: "#22201E", transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    }),
    [],
  );

const Raio: React.FC<{ ev: EventoNoTempo; quadro: number; camera: THREE.PerspectiveCamera }> = ({ ev, quadro, camera }) => {
  const m = useMateriaisDoRaio();
  const [ox, oz] = ev.onde ?? [0, 0];
  const pontos = useMemo(() => zigueZague(ev.semente, [ox + 1.5, 30, oz - 1], [ox, 0, oz], 1.4), [ev.semente, ox, oz]);
  const dt = quadro - ev.inicio;
  if (dt < 0 || ev.dentro) return null;
  return (
    <group>
      {PISCA.has(dt) && <Faisca pontos={pontos} grossura={0.09 * (0.7 + ev.forca * 0.5)} materialForte={m.forte} materialBrilho={m.brilho} />}
      {dt >= 2 && quadro < ev.ateOLugar && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[ox, 0.016, oz]} material={m.marca} scale={0.5 + 0.6 * ev.forca}>
          <circleGeometry args={[1, 12]} />
        </mesh>
      )}
      <Fumaca onde={[ox, oz]} desde={ev.inicio + 3} ate={ev.inicio + 90} quadro={quadro} camera={camera} cor="#5A5653" quantos={12} altura={3} largura={0.7} semente={ev.semente + 7} />
    </group>
  );
};

/** Os raios longe da tempestade: no céu, na frente da câmera (sem névoa, brilham através dela) */
const RaiosLonge: React.FC<{ ev: EventoNoTempo; quadro: number; camera: THREE.PerspectiveCamera }> = ({ ev, quadro, camera }) => {
  const m = useMateriaisDoRaio();
  const agora = ev.raios.findIndex((r) => PISCA.has(quadro - r));
  if (agora < 0 || ev.dentro) return null;
  const r = sorteio(ev.semente + agora * 13);
  camera.getWorldDirection(v);
  const n = Math.hypot(v.x, v.z) || 1;
  const fx = v.x / n;
  const fz = v.z / n;
  const lado = (r() - 0.5) * 36;
  const longe = 55 + r() * 20;
  const base: Ponto = [camera.position.x + fx * longe - fz * lado, 0, camera.position.z + fz * longe + fx * lado];
  const pontos = zigueZague(ev.semente + agora * 31, [base[0] + 4, 38, base[2]], base, 4);
  return <Faisca pontos={pontos} grossura={0.25} materialForte={m.forte} materialBrilho={m.brilho} />;
};

// ---------- Enchente ----------
/** As ondinhas da água (feito uma vez; a água anda mudando o deslocamento) */
let ondas: THREE.CanvasTexture | null = null;
function texturaDaAgua() {
  if (ondas) return ondas;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#E4EBF1";
    ctx.fillRect(0, 0, 128, 128);
    const r = sorteio(61);
    for (let k = 0; k < 46; k++) {
      const x = r() * 128;
      const y = r() * 128;
      const largura = 10 + r() * 26;
      const claro = r() < 0.6;
      ctx.strokeStyle = claro ? "rgba(255,255,255,0.9)" : "rgba(40,70,100,0.35)";
      ctx.lineWidth = 1.5 + r() * 1.5;
      for (const dx of [-128, 0, 128])
        for (const dy of [-128, 0, 128]) {
          ctx.beginPath();
          ctx.moveTo(x + dx, y + dy);
          ctx.quadraticCurveTo(x + dx + largura / 2, y + dy - 3, x + dx + largura, y + dy);
          ctx.stroke();
        }
    }
  }
  ondas = new THREE.CanvasTexture(c);
  ondas.wrapS = THREE.RepeatWrapping;
  ondas.wrapT = THREE.RepeatWrapping;
  ondas.colorSpace = THREE.SRGBColorSpace;
  return ondas;
}

const Agua: React.FC<{ altura: number; interior: boolean; escuro: number; quadro: number }> = ({ altura, interior, escuro, quadro }) => {
  const software = useSoftware();
  const cor = escuro > 0 ? new THREE.Color("#4A86B8").lerp(new THREE.Color("#2E4A60"), escuro * 0.7).getStyle() : "#4A86B8";
  const lado = interior ? 33 : 400;
  const mapa = texturaDaAgua();
  mapa.repeat.set(lado / 3, lado / 3);
  mapa.offset.set(quadro * 0.0011, quadro * 0.0007);
  if (altura < 0.035) return null;
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, altura + Math.sin(quadro * 0.08) * 0.015, 0]}>
      <planeGeometry args={interior ? [33, 31] : [400, 400]} />
      {software ? <meshLambertMaterial color={cor} map={mapa} /> : <meshStandardMaterial color={cor} map={mapa} roughness={0.6} metalness={0} />}
    </mesh>
  );
};

// ---------- Terremoto: a rachadura que cresce e a poeira que sobe ----------
const Terremoto: React.FC<{ ev: EventoNoTempo; quadro: number; camera: THREE.PerspectiveCamera }> = ({ ev, quadro, camera }) => {
  const [ox, oz] = ev.onde ?? [0, 0];
  const material = useMemo(() => new THREE.MeshBasicMaterial({ color: "#2A221C", polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), []);
  const trechos = useMemo(() => {
    const r = sorteio(ev.semente + 17);
    const lista: Array<{ x: number; z: number; giro: number; comprimento: number; largura: number; desde: number }> = [];
    // Dois braços saindo do onde, um para perto e outro para longe da câmera, na diagonal
    // (de lado, rente ao chão, a rachadura vira um fio e some)
    for (const sentido of [1, -1]) {
      let x = ox + sentido * 0.3;
      let z = oz + sentido * 0.3;
      let ang = sentido > 0 ? 1.0 : -2.1;
      let soma = 0;
      for (let k = 0; k < 7; k++) {
        ang += (r() - 0.5) * 0.9;
        const comprimento = 0.6 + r() * 0.5;
        const nx = x + Math.cos(ang) * comprimento;
        const nz = z + Math.sin(ang) * comprimento;
        lista.push({ x: (x + nx) / 2, z: (z + nz) / 2, giro: -Math.atan2(nz - z, nx - x), comprimento, largura: 0.3 * (1 - k / 9), desde: soma });
        soma += comprimento;
        x = nx;
        z = nz;
      }
    }
    return lista;
  }, [ev.semente, ox, oz]);
  const dt = quadro - ev.inicio;
  if (dt < 0 || quadro >= ev.ateOLugar) return null;
  const aberto = Math.min(1, dt / 50) * (2 + 5 * ev.forca);
  return (
    <group>
      {trechos.map((t, k) =>
        t.desde < aberto ? (
          <mesh key={k} rotation={[-Math.PI / 2, 0, t.giro]} position={[t.x, 0.013, t.z]} scale={[t.comprimento * Math.min(1, (aberto - t.desde) / t.comprimento), t.largura, 1]} material={material}>
            <planeGeometry args={[1, 1]} />
          </mesh>
        ) : null,
      )}
      {quadro < ev.fim && (
        <Fumaca onde={[ox, oz]} desde={ev.inicio} ate={ev.fim - 20} quadro={quadro} camera={camera} cor="#B9A58A" quantos={30} altura={2.2} largura={1.8} espalha={4} semente={ev.semente + 19} vida={70} />
      )}
    </group>
  );
};

// ---------- Arco-íris ----------
const CORES_DO_ARCO = ["#E8493F", "#F28C38", "#F5D547", "#5DBB63", "#3F8FD8", "#4B5BC4", "#8E5BC4"];
const ArcoIris: React.FC<{ forca: number; camera: THREE.PerspectiveCamera }> = ({ forca, camera }) => {
  const materiais = useMemo(() => CORES_DO_ARCO.map((c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide })), []);
  for (const m of materiais) m.opacity = 0.42 * forca;
  camera.getWorldDirection(v);
  const n = Math.hypot(v.x, v.z) || 1;
  const longe = 90;
  // Do tamanho do quadro na distância: o alto do arco fica no alto da tela, em qualquer plano
  const visivel = 2 * longe * Math.tan((camera.fov * Math.PI) / 360);
  const olhar = camera.position.y + (v.y / n) * longe;
  const raio = visivel * 0.55;
  const centro: Ponto = [camera.position.x + (v.x / n) * longe, olhar + visivel * 0.28 - raio, camera.position.z + (v.z / n) * longe];
  return (
    <group position={centro} rotation={[0, Math.atan2(v.x, v.z), 0]}>
      {materiais.map((m, k) => (
        <mesh key={k} material={m} scale={raio * (1 - k * 0.022)} renderOrder={2}>
          <torusGeometry args={[1, 0.011, 4, 56, Math.PI]} />
        </mesh>
      ))}
    </group>
  );
};

// ---------- Meteoros e estrelas ----------
const Meteoros: React.FC<{ ev: EventoNoTempo; quadro: number; camera: THREE.PerspectiveCamera }> = ({ ev, quadro, camera }) => {
  const material = useMemo(() => new THREE.MeshBasicMaterial({ map: texturaDoRisco(), color: "#FFF4D6", transparent: true, depthWrite: false, fog: false, toneMapped: false, blending: THREE.AdditiveBlending }), []);
  const lista = useMemo(() => meteorosDoEvento(ev), [ev]);
  if (ev.dentro) return null;
  const naTela = (x: number, y: number) => {
    const p = new THREE.Vector3(x * 2 - 1, 1 - y * 2, 0.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(100);
    return p.add(camera.position);
  };
  return (
    <group>
      {lista.map((m, k) => {
        const p = (quadro - m.inicio) / m.duracao;
        if (p < 0 || p >= 1) return null;
        const cabeca = naTela(m.de[0] + (m.para[0] - m.de[0]) * p, m.de[1] + (m.para[1] - m.de[1]) * p);
        const rabo = naTela(m.de[0] + (m.para[0] - m.de[0]) * Math.max(0, p - 0.45), m.de[1] + (m.para[1] - m.de[1]) * Math.max(0, p - 0.45));
        const meio = cabeca.clone().add(rabo).multiplyScalar(0.5);
        const comprimento = cabeca.distanceTo(rabo);
        const angulo = Math.atan2(-(m.para[1] - m.de[1]), m.para[0] - m.de[0]);
        o.position.copy(meio);
        o.quaternion.copy(camera.quaternion);
        o.rotateZ(angulo);
        return (
          <mesh key={k} position={o.position.clone()} quaternion={o.quaternion.clone()} scale={[Math.max(0.1, comprimento), 0.6, 1]} material={material} renderOrder={3}>
            <planeGeometry args={[1, 1]} />
          </mesh>
        );
      })}
    </group>
  );
};

const Estrelas: React.FC<{ forca: number; camera: THREE.PerspectiveCamera; quadro: number }> = ({ forca, camera, quadro }) => {
  // 3 grupos de estrelas redondas (macias), de tamanhos diferentes; cada grupo pisca em um ritmo
  const grupos = useMemo(() => {
    const r = sorteio(4242);
    return [0, 1, 2].map((g) => {
      const pos: number[] = [];
      for (let k = 0; k < (g === 0 ? 260 : 90); k++) {
        const ang = r() * Math.PI * 2;
        const alto = 0.06 + r() * 0.94;
        const h = Math.sqrt(1 - alto * alto);
        pos.push(Math.cos(ang) * h * 280, alto * 280, Math.sin(ang) * h * 280);
      }
      const geometria = new THREE.BufferGeometry();
      geometria.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      const material = new THREE.PointsMaterial({
        color: g === 2 ? "#FFF1C9" : "#FFFFFF",
        map: texturaMacia(),
        size: [9, 13, 18][g],
        sizeAttenuation: false,
        fog: false,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      });
      return { geometria, material };
    });
  }, []);
  grupos.forEach((g, i) => {
    // o grupo 0 fica firme (só um leve brilho); os outros piscam devagar, cada um no seu ritmo
    const pisca = i === 0 ? 0.9 + 0.1 * Math.sin(quadro * 0.05) : 0.7 + 0.3 * Math.sin(quadro * (0.11 + i * 0.07) + i * 2);
    g.material.opacity = Math.min(1, forca) * pisca;
  });
  return (
    <group position={[camera.position.x, 0, camera.position.z]}>
      {grupos.map((g, i) => (
        <points key={i} geometry={g.geometria} material={g.material} renderOrder={1} frustumCulled={false} />
      ))}
    </group>
  );
};

// ---------- Tudo junto ----------
export const Eventos3D: React.FC<{
  eventos: EventoNoTempo[];
  clima: Clima;
  camera: THREE.PerspectiveCamera;
  quadro: number;
  interior: boolean;
  semente: number;
}> = ({ eventos, clima, camera, quadro, interior, semente }) => {
  // Visíveis agora (as marcas, a rachadura e os destroços ficam até o lugar mudar)
  const agora = eventos.filter((e) => quadro >= e.inicio - 1 && quadro < Math.max(e.fim, COM_MARCA.has(e.tipo) ? e.ateOLugar : 0));
  const comLuz = eventos.some((e) => e.tipo === "fogo" || e.tipo === "explosao");
  // A luz de um só (o mais forte agora, entre o fogo e a explosão): 1 luz a mais no máximo
  const quentes = agora.filter((e) => (e.tipo === "fogo" || e.tipo === "explosao") && e.onde).map((e) => ({ e, i: intensidade(e, quadro) }));
  const quente = quentes.sort((a, b) => b.i - a.i)[0];
  const tremeLuz = 0.85 + Math.sin(quadro * 0.7) * 0.1 + Math.sin(quadro * 1.9) * 0.05;
  const fixas = agora.filter((e) => e.tipo === "fogo").length * 120 + agora.filter((e) => e.tipo === "explosao").length * 20;
  const n = particulasDoQuadro(clima, fixas);
  return (
    <group>
      {/* A luz fica montada o vídeo todo (só a força muda): ligar e desligar refaria os materiais de tudo */}
      {comLuz && (
        <pointLight
          position={quente?.e.onde ? [quente.e.onde[0], quente.e.tipo === "explosao" ? 2.5 : 1.3, quente.e.onde[1]] : [0, -50, 0]}
          intensity={quente ? quente.i * (quente.e.tipo === "explosao" ? 140 : 45) * tremeLuz : 0}
          distance={quente?.e.tipo === "explosao" ? 18 : 9}
          decay={2}
          color={quente?.e.cor ?? (quente?.e.tipo === "explosao" ? "#FFB066" : "#FF8A3C")}
        />
      )}
      {!interior && n.chuva > 0 && <Precipitacao tipo="chuva" quantas={n.chuva} quadro={quadro} camera={camera} semente={semente + 1} deriva={clima.deriva} vento={clima.vento} />}
      {!interior && n.neve > 0 && <Precipitacao tipo="neve" quantas={n.neve} quadro={quadro} camera={camera} semente={semente + 2} deriva={clima.deriva} vento={clima.vento} />}
      {!interior && n.poeira > 0 && <Precipitacao tipo="poeira" quantas={n.poeira} quadro={quadro} camera={camera} semente={semente + 3} deriva={clima.deriva} vento={clima.vento} cor={clima.corDaPoeira} />}
      {agora.map((e, k) => {
        const chave = `${e.tipo}-${e.cena}-${k}`;
        switch (e.tipo) {
          case "fogo":
            return <Fogo key={chave} ev={e} quadro={quadro} camera={camera} vento={clima.vento} />;
          case "explosao":
            return <Explosao key={chave} ev={e} quadro={quadro} camera={camera} vento={clima.vento} />;
          case "fumaca": {
            if (!e.onde) return null;
            const i = Math.max(e.forca, 0.2);
            return <Fumaca key={chave} onde={e.onde} desde={e.inicio} ate={e.fim - 20} quadro={quadro} camera={camera} cor={e.cor ?? "#6E6A66"} quantos={40} altura={3 + 6 * i} largura={0.9 + 1.4 * i} espalha={0.4} semente={e.semente} vento={clima.vento} vida={100} />;
          }
          case "raio":
            return <Raio key={chave} ev={e} quadro={quadro} camera={camera} />;
          case "tempestade":
            return <RaiosLonge key={chave} ev={e} quadro={quadro} camera={camera} />;
          case "terremoto":
            return <Terremoto key={chave} ev={e} quadro={quadro} camera={camera} />;
          case "meteoros":
            return <Meteoros key={chave} ev={e} quadro={quadro} camera={camera} />;
          default:
            return null;
        }
      })}
      <Agua altura={clima.agua} interior={interior} escuro={clima.escuro} quadro={quadro} />
      {!interior && clima.arco > 0.01 && <ArcoIris forca={clima.arco} camera={camera} />}
      {!interior && clima.estrelas > 0.01 && <Estrelas forca={clima.estrelas} camera={camera} quadro={quadro} />}
    </group>
  );
};

/** Os que deixam marca no chão até o lugar mudar */
const COM_MARCA = new Set(["fogo", "explosao", "raio", "terremoto"]);
