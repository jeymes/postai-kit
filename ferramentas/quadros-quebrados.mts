// Acha quadros quebrados num vídeo pronto (24/11/2026): na nuvem, sem placa de
// vídeo, o 3D saía com 7% a 24% dos quadros em mosaico (o céu repetido em tiras,
// sem título nem legenda), mais com 4 abas do que com 2. Na tela isso pisca.
//
// Como: tira cada quadro pequeno (90 x 160) e compara com os vizinhos. Um quadro
// quebrado é muito diferente do anterior, mas o vídeo "volta" logo depois (até 4
// quadros) para algo parecido com o anterior. Um corte de cena não volta, então
// não conta.
//
// Uso sozinho:  npm run quadros-quebrados -- out/<nome>/video.mp4
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PNG } from "pngjs";

const LARGURA = 90;
const ALTURA = 160;
// Diferença média por pixel (0 a 255): acima disso o quadro "pulou"
const PULO = 12;
// Quantos quadros quebrados seguidos ainda contam como piscada
const ATE = 4;
// Parecença do desenho (correlação, -1 a 1) acima da qual o pulo é só de luz.
// O relâmpago do Silhueta (tempestade) clareia 2 quadros a cada 96 e o detector
// dava "quadros quebrados" e mandava não enviar (Aviso Amigo, 30/11/2026). No
// clarão o desenho fica igual (0,95 a 0,98); no mosaico quebrado cai (0 a 0,25).
const MESMO_DESENHO = 0.9;

function cinzas(arquivo: string): Float32Array {
  const png = PNG.sync.read(readFileSync(arquivo));
  const g = new Float32Array(png.width * png.height);
  for (let i = 0; i < g.length; i++) g[i] = (png.data[i * 4] + png.data[i * 4 + 1] + png.data[i * 4 + 2]) / 3;
  return g;
}

function diferenca(a: Float32Array, b: Float32Array): number {
  let soma = 0;
  for (let i = 0; i < a.length; i++) soma += Math.abs(a[i] - b[i]);
  return soma / a.length;
}

/** O quanto os dois quadros têm o mesmo desenho, sem contar a luz (correlação de Pearson) */
export function parecenca(a: Float32Array, b: Float32Array): number {
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < a.length; i++) {
    ma += a[i];
    mb += b[i];
  }
  ma /= a.length;
  mb /= b.length;
  let c = 0;
  let va = 0;
  let vb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] - ma;
    const y = b[i] - mb;
    c += x * y;
    va += x * x;
    vb += y * y;
  }
  // Quadro liso (tela de uma cor só): sem desenho para comparar, conta como diferente
  return va && vb ? c / Math.sqrt(va * vb) : 0;
}

/** Os números (a partir de 0) dos quadros que piscam; lista vazia se o vídeo está bom */
type Quadros = Float32Array[] | { length: number; quadro: (i: number) => Float32Array };
const pegar = (q: Quadros, i: number) => (Array.isArray(q) ? q[i] : q.quadro(i));

export function acharNosQuadros(quadros: Quadros): number[] {
  const quebrados: number[] = [];
  for (let i = 1; i < quadros.length - 1; i++) {
    const antes = pegar(quadros, i - 1);
    const pulo = diferenca(antes, pegar(quadros, i));
    if (pulo < PULO) continue;
    // Mudou só a luz (relâmpago, clarão, fade de cor), não o desenho: não é quebra
    if (parecenca(antes, pegar(quadros, i)) >= MESMO_DESENHO) continue;
    // Volta a algo parecido com o anterior em até ATE quadros?
    for (let j = i + 1; j <= Math.min(i + ATE, quadros.length - 1); j++) {
      const deVolta = diferenca(antes, pegar(quadros, j));
      if (deVolta < pulo / 3 && diferenca(pegar(quadros, j - 1), pegar(quadros, j)) >= PULO / 2) {
        for (let k = i; k < j; k++) quebrados.push(k);
        i = j - 1;
        break;
      }
    }
  }
  return quebrados;
}

/** Tira os quadros do vídeo pelo ffmpeg do Remotion e procura os quebrados */
export function quadrosQuebrados(video: string): number[] {
  const pasta = mkdtempSync(join(tmpdir(), "quadros-"));
  try {
    const r = spawnSync(
      "npx",
      ["remotion", "ffmpeg", "-loglevel", "error", "-i", video, "-vf", `scale=${LARGURA}:${ALTURA}`, join(pasta, "%06d.png")],
      { encoding: "utf8", shell: process.platform === "win32" },
    );
    if (r.status !== 0) throw new Error(`Não consegui tirar os quadros de ${video}: ${(r.stderr ?? "").trim().slice(-300)}`);
    const arquivos = readdirSync(pasta).filter((f) => f.endsWith(".png")).sort();
    // Só uns poucos quadros na memória por vez (um vídeo de 10 min tem 18 mil:
    // todos juntos passariam de 1 GB na máquina da nuvem)
    const guardados = new Map<number, Float32Array>();
    const quadro = (i: number) => {
      let g = guardados.get(i);
      if (!g) {
        g = cinzas(join(pasta, arquivos[i]));
        guardados.set(i, g);
        for (const k of guardados.keys()) if (k < i - 2) guardados.delete(k);
      }
      return g;
    };
    return acharNosQuadros({ length: arquivos.length, quadro });
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
}

if (process.argv[1]?.endsWith("quadros-quebrados.mts")) {
  const video = process.argv[2];
  if (!video) {
    console.error("Uso: npm run quadros-quebrados -- out/<nome>/video.mp4");
    process.exit(1);
  }
  const lista = quadrosQuebrados(video);
  if (!lista.length) console.log("Nenhum quadro quebrado.");
  else {
    console.log(`${lista.length} quadros quebrados (piscam): ${lista.slice(0, 30).join(", ")}${lista.length > 30 ? "…" : ""}`);
    process.exit(2);
  }
}
