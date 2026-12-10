import { Audio } from "@remotion/media";
import React, { useMemo } from "react";
import { AbsoluteFill, Img, interpolate, Sequence, staticFile, useCurrentFrame } from "remotion";
import { EfeitosContexto, Musica, Som } from "../componentes/audio/Som";
import { planoNoQuadro, planosDaCena, type PlanoNaCena } from "./silhueta/planos";
import { palavrasDaNarracao, palavrasEstimadas, quadroDaPalavra, type PalavraNoTempo } from "../componentes/ilustracao/tempo";
import { cores as coresDaMarca } from "../nucleo/marca";
import { textosDoIdioma } from "../nucleo/textosFixos";
import { normalizarPalavra } from "./documentario/infografico/numeros";
import { coresDaCena, misturar, type CoresDaCena } from "./silhueta/cores";
import { Paisagem, type ElementoDaCena } from "./silhueta/Paisagem";
import { defDoElemento, mapaDosElementos } from "./silhueta/elementos";
import { composicaoDaCena } from "./silhueta/composicoes";
import { cameraDaCena, type CenaDaSilhueta, type PoseDaFigura, type SilhuetaProps } from "./silhueta/schema";
import { FimDaSilhueta, FraseNaLuzDaSilhueta } from "./silhueta/Fim";
import { VozDoFinal } from "../componentes/cenas/FraseNaLuz";
import { alturaDoTitulo, ChamadaInicial, Diagrama, Legenda, paginasDaLegenda, tempoDoDiagrama, Titulo, type PalavraDaLegenda } from "./silhueta/Textos";
import { duracaoDoMolde, estimarPalavras, FPS, quadrosDaCenaSilhueta, quadrosDaFalaConversa, quadrosDoFinal, quadroDoGancho, SILHUETA } from "./tempos";

// Molde Silhueta (28/11/2026): vídeo curto vertical contado por um narrador
// sobre paisagens em silhueta de 2 a 3 cores (Calvário, estrada, mar, monte,
// deserto, cidade antiga, jardim), com câmera lenta, clima por cena, título
// serifado com uma palavra dourada, mini-diagramas na palavra dita e legenda
// karaokê sem caixa. A última fala devolve a pergunta do título (o loop) e o
// título volta grande na última cena. Formato inspirado em shorts em alta;
// nada da arte, do texto ou dos personagens deles.

export { silhuetaSchema } from "./silhueta/schema";
export type { SilhuetaProps } from "./silhueta/schema";

const TRANSICAO = SILHUETA.transicao;

type Tomada = {
  cena: CenaDaSilhueta;
  indice: number;
  inicio: number;
  duracao: number;
  /** As palavras ditas, em quadros desde o começo da cena */
  palavras: PalavraNoTempo[];
  fimDaFala: number;
  cores: CoresDaCena;
  /** Os gestos da figura, no quadro da cena em que a palavra é dita */
  gestos: Array<{ quadro: number; pose: PoseDaFigura }>;
  /** Os cortes de câmera dentro da cena (aberto, perto, médio) */
  planos: PlanoNaCena[];
  /** Os elementos da paisagem (09/12/2026), já com o desenho e o quadro em que entram */
  elementos: ElementoDaCena[];
};

function linhaDoTempo(props: SilhuetaProps): Tomada[] {
  let inicio = 0;
  // Os elementos criados pela equipe, pelo id (o que não passa no formato fica de fora: o conferir já deu erro)
  const proprios = mapaDosElementos(props.elementosProprios);
  return props.cenas.map((cena, indice) => {
    const duracao = quadrosDaCenaSilhueta(cena);
    const palavras = cena.narracao ? palavrasDaNarracao(cena.narracao.legendas, SILHUETA.antes) : palavrasEstimadas(cena.fala, SILHUETA.antes);
    const t: Tomada = {
      cena,
      indice,
      inicio,
      duracao,
      palavras,
      fimDaFala: SILHUETA.antes + quadrosDaFalaConversa(cena),
      cores: coresDaCena(props.paleta, cena.clima, coresDaMarca.destaque),
      gestos: (cena.gestos ?? []).flatMap((g) => {
        const achada = quadroDaPalavra(palavras, g.em);
        return achada.achou ? [{ quadro: achada.quadro, pose: g.pose }] : [];
      }),
      // Com foco num elemento, a cena corta como se tivesse pessoa (aberto, perto e médio do elemento)
      planos: planosDaCena({
        indice,
        inicioNoVideo: inicio,
        duracao,
        temPessoa: (cena.figura ?? "nenhuma") !== "nenhuma" || (!!cena.foco && cena.foco !== "pessoa"),
        fixo: cena.plano,
      }),
      elementos: (cena.elementos ?? []).flatMap((e) => {
        const def = defDoElemento(e.tipo, proprios);
        if (!def) return [];
        const achada = e.em ? quadroDaPalavra(palavras, e.em) : null;
        return [{ def, camada: e.camada ?? def.camada, x: e.x, escala: e.escala, virada: e.virada, sobe: e.sobe, anda: e.anda, entra: achada?.achou ? achada.quadro : null }];
      }),
    };
    inicio += duracao;
    return t;
  });
}

/** As palavras da legenda no tempo do vídeo (ms), cada cena começando página nova */
function palavrasDaLegenda(linha: Tomada[]): PalavraDaLegenda[] {
  return linha.flatMap((t) => {
    const marcadas = new Set(t.cena.destaque.map(normalizarPalavra));
    const doNarrar = t.cena.narracao?.legendas;
    const base = doNarrar
      ? doNarrar.map((l) => ({ texto: l.texto, inicioMs: l.inicioMs, fimMs: l.fimMs, fimDeFrase: l.fimDeFrase }))
      : estimarPalavras(t.cena.fala).map((p) => ({ texto: p.texto, inicioMs: (p.inicio / FPS) * 1000, fimMs: (p.fim / FPS) * 1000, fimDeFrase: undefined }));
    const desloca = ((t.inicio + SILHUETA.antes) / FPS) * 1000;
    return base.map((p, n) => ({
      texto: p.texto,
      inicioMs: p.inicioMs + desloca,
      fimMs: p.fimMs + desloca,
      ...(n === 0 ? { nova: true } : {}),
      ...(p.fimDeFrase ? { fimDeFrase: true } : {}),
      ...(marcadas.has(normalizarPalavra(p.texto)) ? { destaque: true } : {}),
    }));
  });
}

/**
 * O título pequeno no alto fica só na cena 2 e some no começo da 3ª; volta
 * grande na última (o loop). 2ª rodada, 28/11/2026.
 */
function presencaDoTitulo(linha: Tomada[], frame: number, tituloNoFim: boolean) {
  // Com menos de 3 cenas o título fica (o Infinity no interpolate quebrava o render)
  const terceira = linha[2]?.inicio;
  const ultima = linha[linha.length - 1];
  const volta = tituloNoFim && linha.length >= 3 ? interpolate(frame, [ultima.inicio - 4, ultima.inicio + 10], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 0;
  return Math.max(volta, terceira === undefined ? 1 : interpolate(frame, [terceira, terceira + 15], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
}

/** O quanto o título está grande (1) ou pequeno no alto (0) neste quadro */
function grandezaDoTitulo(linha: Tomada[], frame: number, tituloNoFim: boolean) {
  const segunda = linha[1]?.inicio;
  let g = segunda === undefined ? 1 : interpolate(frame, [segunda, segunda + 20], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const ultima = linha[linha.length - 1];
  if (tituloNoFim && linha.length >= 3) g = Math.max(g, interpolate(frame, [ultima.inicio, ultima.inicio + 20], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  return g;
}

/** Escurece as bordas e o pé da tela: a paisagem fica no meio e a legenda lê sempre */
const Moldura: React.FC = () => (
  <AbsoluteFill
    style={{
      background: "radial-gradient(ellipse 85% 70% at 50% 42%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.38) 100%), linear-gradient(to bottom, rgba(0,0,0,0) 62%, rgba(0,0,0,0.32) 100%)",
    }}
  />
);

/**
 * O granulado de filme por cima da paisagem: os 6 quadros prontos do kit
 * (public/texturas/grao-N.webp, deitados) girados para a tela em pé, trocando a
 * cada 2 quadros. Ficam todos montados: nenhum carrega no meio do vídeo.
 */
const Grao: React.FC<{ frame: number; forca?: number }> = ({ frame, forca = 0.22 }) => (
  <AbsoluteFill style={{ opacity: forca, mixBlendMode: "overlay", pointerEvents: "none", overflow: "hidden" }}>
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <Img
        key={i}
        src={staticFile(`texturas/grao-${i}.webp`)}
        style={{
          position: "absolute",
          width: 1920,
          height: 1080,
          left: (1080 - 1920) / 2,
          top: (1920 - 1080) / 2,
          transform: "rotate(90deg)",
          opacity: Math.floor(frame / 2) % 6 === i ? 1 : 0,
        }}
      />
    ))}
  </AbsoluteFill>
);

export const Silhueta: React.FC<SilhuetaProps> = (props) => {
  const frame = useCurrentFrame();
  const linha = useMemo(() => linhaDoTempo(props), [props]);
  const paginas = useMemo(() => paginasDaLegenda(palavrasDaLegenda(linha)), [linha]);
  const fimDasCenas = linha[linha.length - 1].inicio + linha[linha.length - 1].duracao;
  const atual = linha.find((t) => frame < t.inicio + t.duracao) ?? linha[linha.length - 1];
  const anterior = atual.indice > 0 && frame - atual.inicio < TRANSICAO ? linha[atual.indice - 1] : undefined;
  const mistura = anterior ? interpolate(frame - atual.inicio, [0, TRANSICAO], [0, 1], { extrapolateRight: "clamp" }) : 1;
  const c = atual.cores;
  // As letras do alto acompanham o céu na troca de cena (nunca pulam de cor)
  const tintas = anterior
    ? {
        tinta: misturar(anterior.cores.tinta, c.tinta, mistura),
        tintaSuave: misturar(anterior.cores.tintaSuave, c.tintaSuave, mistura),
        ouro: misturar(anterior.cores.ouro, c.ouro, mistura),
        veu: misturar(anterior.cores.veu, c.veu, mistura),
      }
    : c;
  const grande = grandezaDoTitulo(linha, frame, props.tituloNoFim);
  const noFim = frame >= fimDasCenas;
  const tituloSome = interpolate(frame, [fimDasCenas - 6, fimDasCenas + 6], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const topoDoDiagrama = 300 + grande * (alturaDoTitulo(props.titulo, props.sobretitulo) + 120);
  const tLocal = frame - atual.inicio;
  const diagrama = atual.cena.diagrama;
  const paisagem = (t: Tomada) => (
    <Paisagem
      cenario={t.cena.cenario}
      cores={t.cores}
      figura={t.cena.figura ?? "nenhuma"}
      camera={cameraDaCena(props.cenas, t.indice)}
      t={frame - t.inicio}
      duracao={t.duracao + TRANSICAO}
      id={`s${t.indice}`}
      semente={t.indice + 1}
      gestos={t.gestos}
      plano={planoNoQuadro(t.planos, frame - t.inicio, t.duracao)}
      elementos={t.elementos}
      foco={t.cena.foco}
      {...composicaoDaCena(props.cenas, t.indice)}
    />
  );
  return (
    <EfeitosContexto.Provider value={props.efeitos ?? true}>
    <AbsoluteFill style={{ backgroundColor: "#0B0906" }}>
      {anterior && paisagem(anterior)}
      <AbsoluteFill style={{ opacity: mistura }}>{paisagem(atual)}</AbsoluteFill>
      <Moldura />
      {/* Sem o granulado no vídeo (28/11/2026): o overlay custava ~30% do render, e na nuvem o render é por software. Só na capa */}
      {!noFim && diagrama && (
        <Diagrama
          d={diagrama}
          t={tLocal}
          tempo={tempoDoDiagrama(diagrama, atual.palavras, atual.fimDaFala)}
          cores={tintas}
          topo={topoDoDiagrama}
        />
      )}
      <Titulo
        titulo={props.titulo}
        sobretitulo={props.sobretitulo}
        destaque={props.destaqueDoTitulo}
        cores={tintas}
        t={frame}
        grande={grande}
        opacidade={(0.82 + 0.18 * grande) * tituloSome * presencaDoTitulo(linha, frame, props.tituloNoFim)}
        abaixo={props.ctaInicial ? <ChamadaInicial texto={props.ctaInicial} ouro={c.ouroDaLegenda} t={frame} sai={Math.min(110, (linha[1]?.inicio ?? 120) - 14)} /> : undefined}
      />
      {!noFim && <Legenda paginas={paginas} agoraMs={(frame / FPS) * 1000} cores={c} />}
      {linha.map((t) =>
        t.cena.narracao ? (
          <Sequence key={t.indice} from={t.inicio + SILHUETA.antes} durationInFrames={t.duracao} layout="none" name={`Cena ${t.indice + 1}`}>
            <Audio src={staticFile(t.cena.narracao.audio)} />
          </Sequence>
        ) : null,
      )}
      {props.musica && <Musica src={props.musica} total={duracaoDoMolde("Silhueta", props)} volume={props.volumeMusica} />}
      {/* Os sons (09/12/2026): um impacto grave no gancho, o whoosh em cada troca de cena e o risco de caneta quando o diagrama entra */}
      <Som tipo="impacto" em={1} volume={0.3} />
      {linha.map((t) =>
        t.indice > 0 ? <Som key={`w${t.indice}`} tipo="whoosh" em={t.inicio - 8} volume={0.24} /> : null,
      )}
      {linha.map((t) =>
        t.cena.diagrama ? (
          <Som key={`r${t.indice}`} tipo="risco" em={t.inicio + tempoDoDiagrama(t.cena.diagrama, t.palavras, t.fimDaFala).entra} volume={0.3} />
        ) : null,
      )}
      {props.final && (
        <Sequence from={fimDasCenas} durationInFrames={quadrosDoFinal(props.final)} name="Frase na luz">
          <FraseNaLuzDaSilhueta frase={props.final.frase} linha={props.final.linha} gancho={props.final.gancho} ganchoEm={quadroDoGancho(props.final)} botao={props.final.botao ?? props.botaoFinal ?? textosDoIdioma(props.idioma).linkNaBio} cores={c} />
          <VozDoFinal narracao={props.final.narracao} />
        </Sequence>
      )}
      {props.ctaFinal && (
        <Sequence from={fimDasCenas + quadrosDoFinal(props.final)} layout="none" name="CTA final">
          <FimDaSilhueta chamada={props.ctaFinal} botao={props.botaoFinal ?? textosDoIdioma(props.idioma).linkNaBio} cores={c} />
        </Sequence>
      )}
    </AbsoluteFill>
    </EfeitosContexto.Provider>
  );
};

/** A capa (1080×1920): a paisagem da cena escolhida, parada, com o título grande no alto */
export const CapaSilhueta: React.FC<SilhuetaProps> = (props) => {
  const frame = useCurrentFrame();
  const linha = useMemo(() => linhaDoTempo(props), [props]);
  const escolhida = linha[Math.min(Math.max(1, props.capa?.cena ?? 1), linha.length) - 1];
  const c = escolhida.cores;
  const t = Math.round(escolhida.duracao * 0.55);
  return (
    <AbsoluteFill style={{ backgroundColor: "#0B0906" }}>
      <Paisagem
        cenario={escolhida.cena.cenario}
        cores={c}
        figura={escolhida.cena.figura ?? "nenhuma"}
        camera={cameraDaCena(props.cenas, escolhida.indice)}
        t={t}
        duracao={escolhida.duracao + TRANSICAO}
        id="capa"
        semente={escolhida.indice + 1}
        gestos={escolhida.gestos}
        plano={{ tipo: (escolhida.cena.figura ?? "nenhuma") === "nenhuma" && !escolhida.elementos.some((e) => e.def.tipo === escolhida.cena.foco) ? "aberto" : "medio", p: 0.5 }}
        elementos={escolhida.elementos}
        foco={escolhida.cena.foco}
        {...composicaoDaCena(props.cenas, escolhida.indice)}
      />
      <Moldura />
      <Grao frame={0} />
      <Titulo
        titulo={props.capa?.titulo ?? props.titulo}
        sobretitulo={props.capa?.sobretitulo ?? props.sobretitulo}
        destaque={props.capa?.destaque ?? props.destaqueDoTitulo}
        cores={c}
        t={Math.max(frame, 200)}
        grande={1}
        topo={300}
        escalaExtra={1.1}
      />
    </AbsoluteFill>
  );
};

export const silhuetaExemplo: SilhuetaProps = {
  titulo: "O que você faria com um único pedido?",
  sobretitulo: "para pensar",
  destaqueDoTitulo: "único pedido?",
  paleta: "sepia",
  tituloNoFim: true,
  cenas: [
    { fala: "O que você faria com um único pedido?", cenario: "estrada", clima: "amanhecer", figura: "caminhando", destaque: [] },
    { fala: "Um homem pediu só um copo de água num poço, e saiu dali com outra vida.", cenario: "deserto", figura: "de-pe", destaque: ["água"] },
    {
      fala: "Ele chegou com sede e saiu sem medo.",
      cenario: "deserto",
      clima: "entardecer",
      destaque: [],
      diagrama: { seta: { de: "sede", para: "sem medo" }, em: "sede" },
    },
    { fala: "Então, o que você faria com um único pedido?", cenario: "monte", clima: "luz", figura: "bracos-abertos", destaque: [] },
  ],
  voz: "masculina-12",
  velocidade: 1,
  volumeMusica: 0.1,
  ctaFinal: "Siga para mais perguntas que mudam o dia",
  botaoFinal: "Siga o canal 👆",
};
