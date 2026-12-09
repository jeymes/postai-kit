import React from "react";
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import { cores } from "../../nucleo/marca";
import { ObjetoNaMao } from "../objetos/ObjetosDeApoio";
import { MarcaNaTesta } from "./MarcaNaTesta";
import { Acessorio, CasacoDoBoneco, corDaManga, Estampa, mangaComprida, type Figurino } from "./figurino";
import {
  andarAgora,
  CORPO_SENTADO,
  estadoAnimado,
  MaoDoObjetoContexto,
  maosDoObjeto,
  olhandoAgora,
  tabelaCompleta,
  vidaDosBracos,
  viradoAgora,
  type EstadoAnimado,
  type Momento2D,
} from "./movimento";
import { corpoSemBracos } from "./semMangas";

// Personagem de corpo inteiro, desenhado em vetor e montado em peças (cabeça,
// olhos, sobrancelhas, boca, braços com cotovelo), no estilo 2D chapado com
// contorno. Cada personagem segue uma linha do tempo de "momentos" (pose +
// expressão); a troca de pose é animada com mola e a boca mexe nas palavras.
//
// Com a narração, a boca usa as formas do Rhubarb ("boca"); sem ela, abre e
// fecha no tempo das palavras.

export const TRACO = "#2B2340";
const BOCA_ESCURA = "#5A1F2B";
const LINGUA = "#E0607A";
const BOCHECHA = "#FF8FA3";

export type Expressao = "neutra" | "feliz" | "radiante" | "preocupada" | "surpresa" | "brava" | "sem-graca" | "medo" | "aliviada";
export type Pose =
  | "normal"
  | "cintura"
  | "celular"
  | "celular-baixo"
  | "cabeca"
  | "explicando"
  | "comemorando"
  | "pensando"
  | "sentado"
  | "apontando"
  | "caido"
  | "abraco";
export type Momento = { em: number; pose: Pose; expressao: Expressao };
/** Intervalo de uma palavra dita pelo personagem, em quadros */
export type Palavra = { inicio: number; fim: number };
/** Forma da boca (Rhubarb) a partir de um quadro */
export type FormaDaBoca = { quadro: number; forma: string };

/**
 * Desenho próprio do personagem (feito pela agente designer-de-personagens a
 * partir dos exemplos do dono): pedaços de SVG no mesmo espaço do Boneco
 * (viewBox -100 0 600 1000; cabeça em torno de (200, 232), pescoço em
 * y 320-375, ombros em (128, 392) e (272, 392), quadril em y 640, pés em
 * y 940). Os braços continuam do kit, nas cores do `visual`, para as poses
 * funcionarem. Guia: src/componentes/personagens/desenho/GUIA.md.
 */
export type Desenho = {
  /** Atrás de tudo (cabelo de trás, capa, rabo) */
  atras?: string;
  /** Tronco, pernas, sapatos e roupa (sem os braços) */
  corpo: string;
  /** Cabeça sem olhos nem boca: rosto, orelhas, cabelo da frente, chapéu, bigode */
  cabeca: string;
  olhos: { abertos: string; fechados: string };
  bocas: { fechada: string; aberta: string; sorriso: string; triste?: string };
  /** false = o desenho já tem sobrancelhas (ou não usa); senão o kit desenha */
  sobrancelhas?: boolean;
  /** Outros figurinos: corpos alternativos (mesmas regras do `corpo`); o figurino 1 usa o primeiro, e assim por diante */
  figurinos?: string[];
};

const BOCA_ABERTA = new Set(["C", "D", "E", "H"]);

export function pecasDoRosto(desenho: Desenho, expressao: Expressao, forma: string | null, piscando: boolean) {
  const olhos = piscando || expressao === "radiante" ? desenho.olhos.fechados : desenho.olhos.abertos;
  let boca: string;
  if (forma) boca = BOCA_ABERTA.has(forma) ? desenho.bocas.aberta : desenho.bocas.fechada;
  else if (expressao === "feliz" || expressao === "radiante" || expressao === "aliviada") boca = desenho.bocas.sorriso;
  else if (expressao === "surpresa" || expressao === "medo") boca = desenho.bocas.aberta;
  else if (expressao === "preocupada" || expressao === "sem-graca") boca = desenho.bocas.triste ?? desenho.bocas.fechada;
  else boca = desenho.bocas.fechada;
  return { olhos, boca };
}

export const Svg: React.FC<{ html?: string }> = ({ html }) => (html ? <g dangerouslySetInnerHTML={{ __html: html }} /> : null);

export const PENTEADOS = ["ondulado", "chanel", "curto", "coque"] as const;
export type Penteado = (typeof PENTEADOS)[number];

export type Visual = {
  pele: string;
  cabelo: string;
  roupa: string;
  calca: string;
  sapato: string;
  penteado: Penteado;
  /** "faixa-noiva" = blusa com a faixa "NOIVA" (o jeito antigo; prefira blusa + faixa) */
  roupaEstilo: "blusa" | "blazer" | "faixa-noiva";
  /** Texto de uma faixa atravessada no peito (até 12 letras), ex.: "NOIVA", "MADRINHA" */
  faixa?: string;
  mangaLonga?: boolean;
  oculos?: boolean;
  tiara?: boolean;
  /** O figurino do episódio (estampa, casaco, acessório): o Conversa põe; sem isso, a roupa de sempre */
  figurino?: Figurino;
};

// Ângulos de cada braço: [ombro, cotovelo] em graus. 0 = para baixo; positivo =
// para fora do corpo. O cotovelo é relativo ao braço.
export type Angulos = [number, number];
export const POSES: Record<Pose, { esq: Angulos; dir: Angulos }> = {
  normal: { esq: [10, -6], dir: [10, -6] },
  cintura: { esq: [10, -6], dir: [42, -100] },
  celular: { esq: [10, -6], dir: [6, -125] },
  // O celular baixado, na mão ao lado do corpo, virado (tela para baixo): largou o celular,
  // desistiu de olhar, não quer ver a mensagem (24/11/2026, pedido da crítica)
  "celular-baixo": { esq: [10, -6], dir: [12, -24] },
  cabeca: { esq: [150, 51], dir: [150, 51] },
  explicando: { esq: [10, -6], dir: [25, 95] },
  comemorando: { esq: [150, 15], dir: [150, 15] },
  pensando: { esq: [10, -6], dir: [-66, -130] },
  // Sentado (na cama, no sofá) mexendo no celular: o corpo desce, as pernas ficam atrás da cama do cenário
  sentado: { esq: [10, -6], dir: [6, -125] },
  // Só no Mundo 3D: o braço direito esticado apontando; caído no chão (o corpo deita)
  apontando: { esq: [10, -6], dir: [100, -4] },
  caido: { esq: [40, -10], dir: [40, -10] },
  // Abraço: o braço do lado de quem abraça passa por cima do ombro do outro (no
  // Conversa os dois chegam perto; o braço direito é o do lado do outro)
  abraco: { esq: [14, -10], dir: [104, -38] },
};

/** Quanto o corpo desce quando o personagem está sentado (no espaço do desenho) */
export const DESCIDA_SENTADO = 110;
export const segurandoCelular = (pose: Pose) => pose === "celular" || pose === "sentado";
/** Como o celular aparece na mão: com a tela (olhando) ou de costas (baixado); sem celular, nada */
export type ModoDoCelular = "tela" | "costas" | undefined;
export const modoDoCelular = (pose: Pose): ModoDoCelular => (segurandoCelular(pose) ? "tela" : pose === "celular-baixo" ? "costas" : undefined);

/** As costas do celular (virado): a capa escura e a câmera */
export const CostasDoCelular: React.FC<{ largura: number; altura: number; cor?: string }> = ({ largura, altura, cor = TRACO }) => (
  <g>
    <rect x={-largura / 2} y={-altura / 2} width={largura} height={altura} rx={largura * 0.2} fill={cor} />
    <rect x={-largura / 2 + 5} y={-altura / 2 + 6} width={largura * 0.36} height={largura * 0.36} rx={4} fill="#4A4458" />
    <circle cx={-largura / 2 + 5 + largura * 0.18} cy={-altura / 2 + 6 + largura * 0.18} r={largura * 0.1} fill="#9C95B0" />
  </g>
);

// Formas da boca (as mesmas letras do Rhubarb), no tamanho do rosto
const FORMAS: Record<string, { l: number; a: number; dentes?: boolean; lingua?: boolean }> = {
  A: { l: 14, a: 2 },
  B: { l: 17, a: 6, dentes: true },
  C: { l: 19, a: 11, lingua: true },
  D: { l: 22, a: 16, lingua: true },
  E: { l: 14, a: 12 },
  F: { l: 9, a: 9 },
  G: { l: 17, a: 5, dentes: true },
  H: { l: 17, a: 12, lingua: true },
};
export const FALANDO = ["C", "B", "D", "B", "E", "C", "F", "B", "A"];

export function formaDoRhubarb(boca: FormaDaBoca[], frame: number) {
  let forma: string | null = null;
  for (const b of boca) {
    if (b.quadro > frame) break;
    forma = b.forma === "X" ? null : b.forma;
  }
  return forma;
}

export const OMBRO = { x: 128, y: 392 };
export const BRACO = 112;

/** `tabela`: outro estilo pode ter ângulos próprios em algumas poses (o palito) */
export function estadoAgora(momentos: Momento[], frame: number, fps: number, tabela: Record<Pose, { esq: Angulos; dir: Angulos }> = POSES) {
  let i = 0;
  momentos.forEach((m, k) => {
    if (m.em <= frame) i = k;
  });
  const atual = momentos[i];
  const antes = momentos[Math.max(0, i - 1)];
  const p = i === 0 ? 1 : spring({ frame: frame - atual.em, fps, config: { damping: 13, stiffness: 140 } });
  const de = tabela[antes.pose];
  const para = tabela[atual.pose];
  const mistura = (x: Angulos, y: Angulos): Angulos => [x[0] + (y[0] - x[0]) * p, x[1] + (y[1] - x[1]) * p];
  // Pulinho quando a expressão muda: o personagem "reage"
  const desde = frame - atual.em;
  const pulo = i > 0 && antes.expressao !== atual.expressao && desde < 12 ? -Math.sin((desde / 12) * Math.PI) * 18 : 0;
  return { esq: mistura(de.esq, para.esq), dir: mistura(de.dir, para.dir), expressao: atual.expressao, pose: atual.pose, pulo };
}

// O objeto acendeu: o celular de quem está com ele fica na cor de destaque do
// canal (todos os estilos leem isto; o Conversa liga para quem segura o
// celular na cena com "luz")
export const CelularAceso = React.createContext(false);

/** A tela do celular: a cor de sempre, ou dourada com brilho quando o aviso acende */
export const TelaDoCelular: React.FC<{ x: number; y: number; largura: number; altura: number; cor: string }> = ({ x, y, largura, altura, cor }) => {
  const aceso = React.useContext(CelularAceso);
  return (
    <>
      {aceso && <rect x={x - 14} y={y - 14} width={largura + 28} height={altura + 28} rx={18} fill={cores.destaque} opacity={0.35} />}
      <rect x={x} y={y} width={largura} height={altura} rx={5} fill={aceso ? cores.destaque : cor} />
    </>
  );
};

const Celular: React.FC = () => (
  <g>
    <rect x={-24} y={-44} width={48} height={80} rx={9} fill={TRACO} />
    <TelaDoCelular x={-18} y={-37} largura={36} altura={64} cor="#BDEBDD" />
    <rect x={-12} y={-28} width={24} height={5} rx={2} fill="#fff" />
    <rect x={-12} y={-18} width={18} height={5} rx={2} fill="#fff" />
    <rect x={-12} y={-8} width={22} height={5} rx={2} fill="#fff" />
  </g>
);

const Braco: React.FC<{
  angulos: Angulos;
  visual: Visual;
  camada: "contorno" | "cor";
  celular?: ModoDoCelular;
  /** O tamanho do celular (0 a 1): cresce ao pegar e encolhe ao guardar */
  escalaDoCelular?: number;
  /** Esta mão segura o objeto de apoio da cena (o número é o tamanho: 0 a 1) */
  segura?: boolean | number;
}> = ({ angulos: [ombro, cotovelo], visual, camada, celular, escalaDoCelular = 1, segura }) => {
  const contorno = camada === "contorno";
  const largura = contorno ? 46 : 34;
  const manga = corDaManga(visual.roupa, visual.figurino);
  const corBraco = contorno ? TRACO : manga;
  const corAntebraco = contorno ? TRACO : mangaComprida(visual.mangaLonga, visual.figurino) ? manga : visual.pele;
  const escalaDoObjeto = typeof segura === "number" ? segura : segura ? 1 : 0;
  return (
    <g transform={`translate(${OMBRO.x} ${OMBRO.y}) rotate(${ombro})`}>
      <line x1={0} y1={0} x2={0} y2={BRACO} stroke={corBraco} strokeWidth={largura} strokeLinecap="round" />
      <g transform={`translate(0 ${BRACO}) rotate(${cotovelo})`}>
        <line x1={0} y1={0} x2={0} y2={BRACO} stroke={corAntebraco} strokeWidth={largura} strokeLinecap="round" />
        {!contorno && mangaComprida(visual.mangaLonga, visual.figurino) && <circle cx={0} cy={BRACO - 4} r={15} fill={manga} />}
        <circle cx={0} cy={BRACO + 10} r={contorno ? 25 : 19} fill={contorno ? TRACO : visual.pele} />
        {celular && !contorno && escalaDoCelular > 0.01 && (
          <g transform={`translate(0 ${BRACO + 2}) rotate(${-(ombro + cotovelo)}) scale(${escalaDoCelular})`}>
            {celular === "costas" ? <CostasDoCelular largura={46} altura={78} /> : <Celular />}
          </g>
        )}
        {escalaDoObjeto > 0.01 && !contorno && (
          <g transform={`translate(0 ${BRACO + 2}) scale(${escalaDoObjeto}) translate(0 ${-(BRACO + 2)})`}>
            <ObjetoNaMao angulo={-(ombro + cotovelo)} y={BRACO + 2} />
          </g>
        )}
      </g>
    </g>
  );
};

// Os dois braços: o direito é o esquerdo espelhado no meio do corpo (x = 200).
// O celular fica na mão direita; o objeto de apoio, na mão que o Conversa escolheu
// (sem escolha: a mão livre). `sobe`: os ombros sobem (dar de ombros).
const Bracos: React.FC<{ esq: Angulos; dir: Angulos; visual: Visual; estado: EstadoAnimado; sobe?: number }> = ({ esq, dir, visual, estado, sobe = 0 }) => {
  const contexto = React.useContext(MaoDoObjetoContexto);
  const objeto = maosDoObjeto(contexto, Boolean(estado.celular.modo) && estado.celular.escala > 0.5, estado.pose);
  return (
    <g transform={sobe ? `translate(0 ${-sobe})` : undefined}>
      {(["contorno", "cor"] as const).map((camada) => (
        <g key={camada}>
          <Braco angulos={esq} visual={visual} camada={camada} segura={objeto.esq} />
          <g transform="translate(400 0) scale(-1 1)">
            <Braco angulos={dir} visual={visual} camada={camada} celular={estado.celular.modo} escalaDoCelular={estado.celular.escala} segura={objeto.dir} />
          </g>
        </g>
      ))}
    </g>
  );
};

const contornoDoCabelo = (visual: Visual) => ({ fill: visual.cabelo, stroke: TRACO, strokeWidth: 6, strokeLinejoin: "round" as const });

// Cabelo atrás da cabeça (o curto não tem)
const CabeloAtras: React.FC<{ visual: Visual }> = ({ visual }) => {
  const estilo = contornoDoCabelo(visual);
  switch (visual.penteado) {
    case "ondulado":
      return (
        <path
          d="M92 210 C70 120 130 96 200 96 C270 96 330 120 308 210 C318 260 300 300 326 340 C346 380 318 430 290 420 C270 412 276 370 262 330 L138 330 C124 370 130 412 110 420 C82 430 54 380 74 340 C100 300 82 260 92 210 Z"
          {...estilo}
        />
      );
    case "chanel":
      return <path d="M86 236 C78 112 136 98 200 98 C264 98 322 112 314 236 L318 326 C290 342 110 342 82 326 Z" {...estilo} />;
    case "coque":
      return (
        <>
          <circle cx={200} cy={86} r={46} {...estilo} />
          <path d="M90 230 C80 116 136 100 200 100 C264 100 320 116 310 230 Z" {...estilo} />
        </>
      );
    default:
      return null;
  }
};

// Cabelo na frente (franja, topo)
const CabeloFrente: React.FC<{ visual: Visual }> = ({ visual }) => {
  const estilo = contornoDoCabelo(visual);
  switch (visual.penteado) {
    case "ondulado":
      return (
        <path
          d="M94 222 C92 128 140 104 200 104 C264 104 308 128 306 214 C286 168 248 150 214 160 C186 190 140 186 118 172 C104 186 98 204 94 222 Z"
          {...estilo}
        />
      );
    case "chanel":
      return <path d="M94 218 C94 122 140 102 200 102 C260 102 306 122 306 218 L298 190 C250 180 150 180 102 190 Z" {...estilo} />;
    case "curto":
      return (
        <path
          d="M96 206 C88 120 136 92 200 92 C266 92 314 120 304 206 C298 176 284 158 262 150 C240 162 214 160 196 150 C170 162 138 160 120 154 C106 166 100 184 96 206 Z"
          {...estilo}
        />
      );
    default:
      return <path d="M94 214 C92 120 140 100 200 100 C262 100 308 120 306 214 C300 170 262 142 200 142 C138 142 100 170 94 214 Z" {...estilo} />;
  }
};

const Sobrancelhas: React.FC<{ expressao: Expressao }> = ({ expressao }) => {
  const caminhos: Record<Expressao, [string, string]> = {
    neutra: ["M140 204 Q160 197 180 203", "M220 203 Q240 197 260 204"],
    feliz: ["M140 196 Q160 187 180 194", "M220 194 Q240 187 260 196"],
    radiante: ["M140 192 Q160 182 180 190", "M220 190 Q240 182 260 192"],
    preocupada: ["M140 206 Q160 202 180 192", "M220 192 Q240 202 260 206"],
    surpresa: ["M140 186 Q160 174 180 184", "M220 184 Q240 174 260 186"],
    brava: ["M140 194 Q162 198 182 210", "M218 210 Q238 198 260 194"],
    "sem-graca": ["M140 202 Q160 196 180 200", "M220 200 Q240 196 260 202"],
    // Com medo: sobrancelhas altas e juntas no meio
    medo: ["M140 200 Q158 184 182 182", "M218 182 Q242 184 260 200"],
    // Aliviada: sobrancelhas soltas e um pouco caídas
    aliviada: ["M140 200 Q160 196 180 202", "M220 202 Q240 196 260 200"],
  };
  return (
    <>
      {caminhos[expressao].map((d) => (
        <path key={d} d={d} fill="none" stroke={TRACO} strokeWidth={8} strokeLinecap="round" />
      ))}
    </>
  );
};

const Olhos: React.FC<{ expressao: Expressao; piscando: boolean; olho?: number }> = ({ expressao, piscando, olho = 0 }) => (
  <>
    {[160, 240].map((x) => {
      if (expressao === "radiante" || expressao === "aliviada")
        return <path key={x} d={`M${x - 14} 250 Q${x} 234 ${x + 14} 250`} fill="none" stroke={TRACO} strokeWidth={7} strokeLinecap="round" />;
      if (piscando) return <path key={x} d={`M${x - 13} 246 Q${x} 252 ${x + 13} 246`} fill="none" stroke={TRACO} strokeWidth={6} strokeLinecap="round" />;
      const grande = expressao === "surpresa" || expressao === "medo";
      // Sem graça: olha para o lado
      const olhar = (expressao === "sem-graca" ? 7 : 0) + olho;
      return (
        <g key={x}>
          <ellipse cx={x + olhar} cy={244} rx={grande ? 15 : 13} ry={grande ? 20 : 17} fill={TRACO} />
          <circle cx={x + olhar + 4} cy={237} r={5} fill="#fff" />
        </g>
      );
    })}
  </>
);

const Boca: React.FC<{ expressao: Expressao; forma: string | null }> = ({ expressao, forma }) => {
  if (forma && FORMAS[forma]) {
    const f = FORMAS[forma];
    return (
      <g transform="translate(200 304)">
        <ellipse rx={f.l} ry={Math.max(f.a, 2.5)} fill={BOCA_ESCURA} stroke={TRACO} strokeWidth={4} />
        {f.dentes && <rect x={-f.l * 0.65} y={-f.a} width={f.l * 1.3} height={f.a * 0.7} rx={2} fill="#fff" />}
        {f.lingua && <ellipse cy={f.a * 0.45} rx={f.l * 0.55} ry={f.a * 0.4} fill={LINGUA} />}
      </g>
    );
  }
  switch (expressao) {
    case "feliz":
      return <path d="M178 296 Q200 320 222 296" fill="none" stroke={TRACO} strokeWidth={6} strokeLinecap="round" />;
    case "radiante":
      return (
        <g>
          <path d="M174 292 Q200 336 226 292 Z" fill={BOCA_ESCURA} stroke={TRACO} strokeWidth={5} strokeLinejoin="round" />
          <path d="M186 318 Q200 310 214 318 Q200 328 186 318 Z" fill={LINGUA} />
        </g>
      );
    case "preocupada":
      return <path d="M184 310 Q200 298 216 310" fill="none" stroke={TRACO} strokeWidth={6} strokeLinecap="round" />;
    case "surpresa":
      return <ellipse cx={200} cy={306} rx={10} ry={13} fill={BOCA_ESCURA} stroke={TRACO} strokeWidth={4} />;
    case "brava":
      return <path d="M184 306 L216 306" fill="none" stroke={TRACO} strokeWidth={6} strokeLinecap="round" />;
    case "sem-graca":
      return <path d="M182 304 Q191 297 200 304 Q209 311 218 304" fill="none" stroke={TRACO} strokeWidth={5} strokeLinecap="round" />;
    case "medo":
      // Boca tremida, entreaberta
      return <path d="M180 312 Q186 300 192 310 Q198 300 204 310 Q210 300 220 312" fill="none" stroke={TRACO} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />;
    case "aliviada":
      return <path d="M182 298 Q200 314 218 298" fill="none" stroke={TRACO} strokeWidth={6} strokeLinecap="round" />;
    default:
      return <path d="M186 302 Q200 308 214 302" fill="none" stroke={TRACO} strokeWidth={6} strokeLinecap="round" />;
  }
};

const textoDaFaixa = (visual: Visual) =>
  (visual.faixa ?? (visual.roupaEstilo === "faixa-noiva" ? "NOIVA" : "")).trim().toUpperCase().slice(0, 12);

// `espelhar`: o personagem está virado; o texto da faixa desvira para ler certo
const FORMA_DA_ROUPA = "M118 405 Q122 366 166 360 L234 360 Q278 366 282 405 L292 640 Q200 662 108 640 Z";
const Roupa: React.FC<{ visual: Visual; espelhar?: boolean; semente?: number; costas?: boolean }> = ({ visual, espelhar, semente = 0, costas }) => (
  <>
    <path d={FORMA_DA_ROUPA} fill={visual.roupa} stroke={TRACO} strokeWidth={6} strokeLinejoin="round" />
    {visual.figurino?.estampa && (
      <Estampa id={`estampa-${semente}`} forma={<path d={FORMA_DA_ROUPA} />} tipo={visual.figurino.estampa} roupa={visual.roupa} caixa={[100, 356, 200, 310]} />
    )}
    {visual.figurino?.estampa && <path d={FORMA_DA_ROUPA} fill="none" stroke={TRACO} strokeWidth={6} strokeLinejoin="round" />}
    {visual.figurino?.casaco && (costas ? <path d={FORMA_DA_ROUPA} fill={visual.figurino.casaco.cor} stroke={TRACO} strokeWidth={6} strokeLinejoin="round" /> : <CasacoDoBoneco casaco={visual.figurino.casaco} />)}
    {costas ? null : <RoupaDaFrente visual={visual} espelhar={espelhar} />}
    {visual.figurino?.acessorio && !costas && <Acessorio acessorio={visual.figurino.acessorio} />}
  </>
);

// Os detalhes da frente da roupa (blazer, faixa): de costas não aparecem
const RoupaDaFrente: React.FC<{ visual: Visual; espelhar?: boolean }> = ({ visual, espelhar }) => (
  <>
    {visual.roupaEstilo === "blazer" && (
      <>
        <path d="M172 361 L200 440 L228 361 Z" fill="#FFFFFF" stroke={TRACO} strokeWidth={5} strokeLinejoin="round" />
        <path d="M166 362 L200 452 L180 396 Z" fill={visual.roupa} stroke={TRACO} strokeWidth={5} strokeLinejoin="round" />
        <path d="M234 362 L200 452 L220 396 Z" fill={visual.roupa} stroke={TRACO} strokeWidth={5} strokeLinejoin="round" />
        <line x1={200} y1={452} x2={200} y2={640} stroke={TRACO} strokeWidth={4} />
        <circle cx={212} cy={505} r={6} fill="#F5D36B" stroke={TRACO} strokeWidth={3} />
        <circle cx={212} cy={555} r={6} fill="#F5D36B" stroke={TRACO} strokeWidth={3} />
      </>
    )}
    {textoDaFaixa(visual) && (
      <>
        <path d="M136 372 L168 360 L290 586 L266 612 Z" fill="#FFFFFF" stroke={TRACO} strokeWidth={5} strokeLinejoin="round" />
        <text
          x={0}
          y={0}
          transform={`translate(214 492) rotate(61)${espelhar ? " scale(-1 1)" : ""}`}
          textAnchor="middle"
          dominantBaseline="middle"
          fontFamily="Arial Black, Arial, sans-serif"
          fontWeight={900}
          fontSize={Math.min(22, Math.floor(190 / textoDaFaixa(visual).length))}
          letterSpacing={3}
          fill="#E0567A"
        >
          {textoDaFaixa(visual)}
        </text>
      </>
    )}
  </>
);

/** As entradas de todo personagem 2D (o Boneco, o Liso e o Palito) */
export type PropsDoBoneco = {
  visual: Visual;
  momentos: Array<Momento | Momento2D>;
  palavras: Palavra[];
  boca?: FormaDaBoca[];
  /** Desenho próprio: substitui o corpo e o rosto do kit */
  desenho?: Desenho;
  /** Altura na tela, em px (a largura sai da proporção) */
  altura: number;
  /** Vira o personagem para o outro lado */
  espelhar?: boolean;
  /** Para os personagens não piscarem e respirarem juntos */
  semente?: number;
  /** Vida (o Conversa liga): braços que balançam e gesticulam nas palavras, cabeça que acompanha a fala */
  vida?: boolean;
  /** Quando o outro fala (intervalos): olha para ele */
  olhar?: Palavra[];
  style?: React.CSSProperties;
};

const TABELA = tabelaCompleta(POSES);

/** O movimento comum aos estilos: pose, vida, olhar, andar, virar e respirar (no espaço do desenho) */
export function corpoAgora(props: Pick<PropsDoBoneco, "momentos" | "palavras" | "semente" | "vida" | "olhar">, frame: number, fps: number, tabela = TABELA) {
  const { momentos, palavras, semente = 0, vida, olhar } = props;
  const estado = estadoAnimado(momentos, frame, fps, tabela);
  const vivo = vida ? vidaDosBracos(estado, frame, semente, palavras) : { esq: estado.esq, dir: estado.dir, cabeca: 0 };
  const olhando = vida ? olhandoAgora(olhar, frame) : 0;
  const andar = andarAgora(momentos, frame);
  const virado = viradoAgora(momentos, frame);
  const emFala = palavras.length > 0 && palavras[0].inicio <= frame && frame < palavras[palavras.length - 1].fim + 4;
  const passo = andar.andando * Math.sin(andar.fase * Math.PI);
  return {
    estado,
    esq: vivo.esq,
    dir: vivo.dir,
    // De quem ouve, a cabeça vira um pouco para quem fala
    inclina: (emFala ? Math.sin(frame / 6 + semente) * 2.5 : Math.sin(frame / 40 + semente) * 1.2) + vivo.cabeca + olhando * 2.5,
    olho: olhando * 6,
    respira: Math.sin(frame / 14 + semente) * 3,
    /** Andando: as pernas abrem (graus) e o corpo sobe e desce */
    perna: passo * 18,
    balancoDoPasso: -Math.abs(passo) * 12,
    virado,
  };
}

export const Boneco: React.FC<PropsDoBoneco> = (props) => {
  const { visual, palavras, boca, desenho: desenhoDoRoteiro, altura, espelhar = false, semente = 0, style } = props;
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const corpo = corpoAgora(props, frame, fps);
  const { estado } = corpo;
  // O desenho próprio sem as mangas no corpo (os braços são do kit): ver semMangas.ts
  const desenho = React.useMemo(
    () => (desenhoDoRoteiro ? { ...desenhoDoRoteiro, corpo: corpoSemBracos(desenhoDoRoteiro.corpo).corpo } : undefined),
    [desenhoDoRoteiro],
  );
  const falando = palavras.some((p) => p.inicio <= frame && frame < p.fim);
  const forma = boca?.length ? formaDoRhubarb(boca, frame) : falando ? FALANDO[Math.floor(frame / 3) % FALANDO.length] : null;
  // O ciclo começa no meio: ninguém pisca no quadro 0 (a prévia do feed)
  const piscando = (frame + semente * 37 + 50) % 97 < 4 && estado.expressao !== "radiante";
  const { respira, inclina } = corpo;
  const largura = altura * 0.6;
  const descida = estado.descida * DESCIDA_SENTADO;
  const sentado = estado.descida > CORPO_SENTADO;
  const costas = corpo.virado.costas && !desenho;
  // Vira (o outro lado) em torno do meio do corpo; espelhar é o lugar (à direita, virado para o da esquerda)
  const giro = `${espelhar ? "translate(400 0) scale(-1 1) " : ""}translate(200 0) scale(${corpo.virado.lado} 1) translate(-200 0)`;
  const sombra = <ellipse cx={200} cy={958} rx={150 * (1 - estado.descida)} ry={20} fill="rgba(43,35,64,0.16)" />;
  const deslocamento = `translate(${estado.treme} ${estado.pulo + descida + corpo.balancoDoPasso})`;
  if (desenho) {
    const rosto = pecasDoRosto(desenho, estado.expressao, forma, piscando);
    return (
      <svg viewBox="-100 0 600 1000" width={largura} height={altura} style={{ overflow: "visible", ...style }}>
        <g transform={giro}>
          {estado.descida < 0.5 && sombra}
          <g transform={deslocamento}>
            <g transform={`translate(0 ${respira})`}>
              <g transform={`rotate(${inclina} 200 360)`}>
                <Svg html={desenho.atras} />
              </g>
              {/* Sentado: o desenho próprio traz as pernas junto do corpo; corta no quadril,
                  senão elas saem por baixo do sofá ou da cama (as do boneco comum já somem) */}
              {sentado ? (
                <>
                  <defs>
                    <clipPath id={`quadril-${semente}`}>
                      <rect x={-100} y={0} width={600} height={690} />
                    </clipPath>
                  </defs>
                  <g clipPath={`url(#quadril-${semente})`}>
                    <Svg html={desenho.corpo} />
                  </g>
                </>
              ) : (
                <g transform={corpo.perna ? `rotate(${corpo.perna * 0.15} 200 640)` : undefined}>
                  <Svg html={desenho.corpo} />
                </g>
              )}
              <g transform={`rotate(${inclina} 200 360)`}>
                <Svg html={desenho.cabeca} />
                <g transform={corpo.olho ? `translate(${corpo.olho * 0.6} 0)` : undefined}>
                  <Svg html={rosto.olhos} />
                </g>
                {desenho.sobrancelhas !== false && <Sobrancelhas expressao={estado.expressao} />}
                <Svg html={rosto.boca} />
                <MarcaNaTesta x={200} y={170} />
              </g>
              <Bracos esq={corpo.esq} dir={corpo.dir} visual={visual} estado={estado} sobe={estado.sobe} />
            </g>
          </g>
        </g>
      </svg>
    );
  }
  return (
    <svg viewBox="-100 0 600 1000" width={largura} height={altura} style={{ overflow: "visible", ...style }}>
      <g transform={giro}>
        {estado.descida < 0.5 && sombra}
        <g transform={deslocamento}>
          {/* Pernas e sapatos (sentado, ficam embaixo da coberta); andando, abrem e fecham */}
          {!sentado &&
            [172, 228].map((x, k) => (
              <g key={x} transform={corpo.perna ? `rotate(${(k ? -1 : 1) * corpo.perna} ${x} 610)` : undefined}>
                <rect x={x - 26} y={600} width={52} height={330} rx={22} fill={visual.calca} stroke={TRACO} strokeWidth={6} />
                <ellipse cx={x + (x < 200 ? -8 : 8)} cy={938} rx={38} ry={20} fill={visual.sapato} stroke={TRACO} strokeWidth={6} />
              </g>
            ))}
          <g transform={`translate(0 ${respira})`}>
            {costas && <Bracos esq={corpo.esq} dir={corpo.dir} visual={visual} estado={estado} sobe={estado.sobe} />}
            <g transform={`rotate(${inclina} 200 360)`}>
              <CabeloAtras visual={visual} />
            </g>
            <rect x={181} y={318} width={38} height={60} fill={visual.pele} stroke={TRACO} strokeWidth={6} />
            <Roupa visual={visual} espelhar={espelhar} semente={semente} costas={costas} />
            <g transform={`rotate(${inclina} 200 360)`}>
              {[95, 305].map((x) => (
                <g key={x}>
                  <circle cx={x} cy={248} r={19} fill={visual.pele} stroke={TRACO} strokeWidth={6} />
                  {!costas && <circle cx={x} cy={272} r={6} fill="#F5D36B" stroke={TRACO} strokeWidth={3} />}
                </g>
              ))}
              <ellipse cx={200} cy={232} rx={106} ry={112} fill={visual.pele} stroke={TRACO} strokeWidth={6} />
              {costas ? (
                // De costas: a nuca e o cabelo de trás cobrindo a cabeça
                <>
                  <path d="M96 236 C88 120 140 104 200 104 C260 104 312 120 304 236 C300 300 270 330 200 336 C130 330 100 300 96 236 Z" fill={visual.cabelo} stroke={TRACO} strokeWidth={6} strokeLinejoin="round" />
                  {visual.penteado === "coque" && <circle cx={200} cy={150} r={44} fill={visual.cabelo} stroke={TRACO} strokeWidth={6} />}
                </>
              ) : (
                <>
                  <ellipse cx={136} cy={282} rx={19} ry={10} fill={BOCHECHA} opacity={estado.expressao === "sem-graca" ? 0.95 : 0.5} />
                  <ellipse cx={264} cy={282} rx={19} ry={10} fill={BOCHECHA} opacity={estado.expressao === "sem-graca" ? 0.95 : 0.5} />
                  <Olhos expressao={estado.expressao} piscando={piscando} olho={corpo.olho} />
                  <Sobrancelhas expressao={estado.expressao} />
                  <path d="M195 270 Q200 277 205 270" fill="none" stroke={TRACO} strokeWidth={5} strokeLinecap="round" />
                  <Boca expressao={estado.expressao} forma={forma} />
                  <CabeloFrente visual={visual} />
                  {visual.oculos && (
                    <g fill="rgba(255,255,255,0.18)" stroke={TRACO} strokeWidth={6}>
                      <circle cx={160} cy={244} r={31} />
                      <circle cx={240} cy={244} r={31} />
                      <path d="M191 240 Q200 234 209 240" fill="none" />
                    </g>
                  )}
                </>
              )}
              {visual.tiara && (
                <path
                  d="M138 128 L150 100 L166 122 L184 90 L200 118 L216 90 L234 122 L250 100 L262 128 Q200 112 138 128 Z"
                  fill="#F5D36B"
                  stroke={TRACO}
                  strokeWidth={5}
                  strokeLinejoin="round"
                />
              )}
              {!costas && <MarcaNaTesta x={200} y={170} />}
            </g>
            {!costas && <Bracos esq={corpo.esq} dir={corpo.dir} visual={visual} estado={estado} sobe={estado.sobe} />}
          </g>
        </g>
      </g>
    </svg>
  );
};
