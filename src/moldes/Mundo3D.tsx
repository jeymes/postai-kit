import { Audio } from "@remotion/media";
import { ThreeCanvas } from "@remotion/three";
import React, { useMemo } from "react";
import { AbsoluteFill, Easing, Freeze, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { z } from "zod";
import { SONS, Som, type TipoSom } from "../componentes/audio/Som";
import { BalaoDeChamada } from "../componentes/cenas/ChamadaAnimada";
import { FraseNaLuz, VozDoFinal } from "../componentes/cenas/FraseNaLuz";
import type { Visual } from "../componentes/personagens/Boneco";
import { EXPRESSOES, expressaoSchema } from "../componentes/personagens/expressoes";
import type { Momento2D, Pose2D } from "../componentes/personagens/movimento";
import { Palito } from "../componentes/personagens/Palito";
import { paginar } from "../componentes/texto/paginar";
import {
  ACESSORIOS,
  AMBIENTES,
  FIGURINOS,
  HORAS,
  sementeDoTexto,
  trajeDoAmbiente,
  trajeDoChapeu,
  variacaoDoFigurino,
  visualDeFigurante,
  type Traje,
} from "./mundo3d/ambientes";
import { aplicar, distancia, MOVIMENTOS, PLANOS, projetar, type Ponto } from "./mundo3d/camera";
import { BonecoDePecas } from "./mundo3d/BonecoDePecas";
import { COM_RUA, Figurantes } from "./mundo3d/figurantes";
import { caminhoLivre, poseDaTomadaPronta, rostoDaTomada } from "./mundo3d/filmagem";
import { ACOES, batidaDaFala, curva, giroCurto, GRAUS, misturar, passo, posicaoNoQuadro, posturaDaAcao, posturaNoQuadro, poseDoPalito, POSTURAS, SO_O_NOME, viver } from "./mundo3d/animacao";
import { criaturasDoElenco, reacoesNoQuadro, rumoDaCriatura, type EstadoDaCriatura } from "./mundo3d/criatura";
import { Criatura3D } from "./mundo3d/Criatura3D";
import { donoNoQuadro, numeroSuave } from "./mundo3d/atuacao";
import { ObjetoDeCena, OBJETOS } from "./mundo3d/objetos";
import { ehObjetoDeMao, ObjetoNaMao3D, type TipoDeObjeto } from "./mundo3d/objetos";
import { medidasDoObjeto, objetoDePecasSchema, type ObjetoDePecas } from "./mundo3d/pecas";
import { ObjetoDePecas3D } from "./mundo3d/ObjetoDePecas3D";
import { TestaContexto, testaAgora, TIPOS_DE_TESTA } from "../componentes/personagens/MarcaNaTesta";
import { ObjetoNaMaoContexto, type TipoDeApoio } from "../componentes/objetos/ObjetosDeApoio";

/** Os objetos de festa que o palito (2D) sabe desenhar na mão */
const APOIO_2D: Partial<Record<string, TipoDeApoio>> = { "caixinha-de-alianca": "caixinha-de-alianca", buque: "buque", bolo: "bolo", presente: "presente", "terno-no-cabide": "terno" };
import { textoDoQr } from "../componentes/midia/QrCode";
import { Mundo } from "./mundo3d/Mundo";
import { linhaDoTempo, PONTE, type PalavraDita } from "./mundo3d/plano";
import { CamadaDaFala, ilustraSchema } from "../componentes/ilustracao";
import { ObjetosProprios2dContexto } from "../componentes/objetos/DesenhoDoObjeto2D";
import { mapaDosObjetos2d } from "../componentes/objetos/objeto2d";
import { CamadaDosRotulos, rotulosSchema, type Placa } from "../componentes/rotulos";
import { estiloDaPlaca, estiloDoLetreiro, LetreiroDoFim3D, Placa3D } from "./mundo3d/placa";
import { cameraDoFim, escolherFimDo3D, filaDoFim, FINS_DO_3D, GESTOS_DA_GRUA, GESTOS_DA_PLACA, GESTOS_DA_POSE, longeDosTrechos, placaDoFim, trechosDoFim, type FimDo3D } from "./mundo3d/fim";
import { TextoDoFim3D } from "./mundo3d/FimDoVideo";
import { FeixeDoCeu } from "./mundo3d/luz";
import { climaNoQuadro, eventosDaCenaSchema, filmarComEventos, sonsDosEventos, tremorDaCamera } from "./mundo3d/eventos";
import { lugarProprioSchema, resolverLugar, type LugarProprio, type LugarResolvido } from "./mundo3d/lugares";
import { Eventos3D } from "./mundo3d/Eventos3D";
import { CamadaDoClima } from "./mundo3d/CamadaDoClima";
import { cores, fontes, marca } from "../nucleo/marca";
import { ESTRADA } from "./mundo3d/estrada";
import { marcarDestaque } from "../componentes/texto/destaque";
import { duracaoDoMolde, FPS, MUNDO3D, quadroDoGancho, quadrosDoFinal } from "./tempos";

// PROTÓTIPO (18/11/2026, branch prototipo-mundo3d): personagens de palito
// dentro de um mundo 3D low-poly, com planos de câmera de cinema, multidão e
// legenda curta com destaque. A voz vem do npm run narrar (o narrador e quem
// fala, cada um com a sua); os passos, o rangido e o estalo, do npm run sons:mundo.

const POSES = ["normal", "cintura", "celular", "celular-baixo", "cabeca", "explicando", "comemorando", "pensando", "sentado", "apontando", "caido", "abraco"] as const;
const CHAPEUS = ["coroa", "capacete", "faixa"] as const;
const estadoSchema = z.object({
  pose: z.enum(POSES).describe('"apontando": o braço esticado para a frente; "caido": tomba e fica deitado no chão'),
  expressao: expressaoSchema,
  ate: z
    .tuple([z.number(), z.number()])
    .optional()
    .describe("Andar: [x, z] para onde a pessoa caminha durante a cena (as cenas seguintes continuam de lá)"),
});
/**
 * O lugar: um dos 11 do kit ou o id de um lugar criado (lugaresProprios, 09/12/2026). Com
 * o id livre, o erro de digitação não trava aqui: o conferir acusa e o molde cai no campo
 */
const idDeLugar = z.union([z.enum(AMBIENTES), z.string().regex(/^[a-z0-9][a-z0-9-]{1,39}$/)]);
// chuva, trovao, vento, agua, ronco, brasa e whoosh (09/12/2026): os dos acontecimentos (eventos), também à mão
const SONS_DO_MUNDO = ["passos", "rangido", "estalo", "impacto", "transicao", "chuva", "trovao", "vento", "agua", "ronco", "brasa", "whoosh"] as const satisfies readonly TipoSom[];

const narracaoSchema = z
  .object({
    audio: z.string(),
    duracaoSeg: z.number(),
    legendas: z.array(z.object({ texto: z.string(), inicioMs: z.number(), fimMs: z.number(), fimDeFrase: z.boolean().optional() })),
    boca: z.array(z.object({ inicio: z.number(), forma: z.string() })).optional(),
    chave: z.string().optional(),
  })
  .passthrough()
  .describe("Preenchido pelo npm run narrar (não editar à mão)");

const personagemSchema = z.object({
  id: z.string(),
  roupa: z.string().default("#2B2340").describe("A cor do traço (braços e pernas)"),
  veste: z.string().optional().describe("A cor da túnica"),
  chapeu: z.enum(CHAPEUS).optional(),
  onde: z.tuple([z.number(), z.number()]).describe("[x, z] no chão do mundo"),
  naPonte: z.boolean().default(false),
  espelhar: z.boolean().default(false),
  // Com visual (e o desenho próprio do elenco, se houver): o personagem do canal, com rosto, no lugar do palito
  visual: z.record(z.string(), z.unknown()).optional().describe("O visual do elenco do canal (com ele, sai o boneco com rosto)"),
  desenho: z.unknown().optional().describe("O desenho próprio do elenco (vem do npm run canal)"),
  detalhes3d: z
    .object({
      barba: z.boolean().optional(),
      figurino: z.enum(FIGURINOS).optional().describe("Sem isso, a roupa que o lugar pede"),
      acessorio: z.enum(ACESSORIOS).optional().describe("Sem isso, o que o lugar pede (véu, turbante...)"),
      pano: z.string().optional().describe("Cor do véu, do turbante ou da capa"),
    })
    .optional()
    .describe("Barba e, se quiser mudar, a roupa e o que vai na cabeça"),
  cenas: z
    .array(z.number().int().min(1))
    .optional()
    .describe("Só nestas cenas (1 = a primeira); sem isso, em todas. Entra e sai sempre num corte"),
  figurino: z
    .number()
    .int()
    .min(1)
    .max(5)
    .optional()
    .describe("Bonecos 3D: a variação da roupa (1 a 5, a mesma pessoa): 1 a do elenco, 2 barra e cinto de pano, 3 colete e manga comprida, 4 faixa no peito, 5 capa curta. Sem isso, muda sozinha a cada episódio"),
  // Criatura que atua (09/12/2026, mundo3d/criatura.ts): o dragão, o robô, o leão que fala
  criatura: z
    .string()
    .regex(/^[a-z0-9][a-z0-9-]{1,39}$/)
    .optional()
    .describe("O id de um objeto de objetosProprios com ator: o personagem é essa criatura (anda, fala, olha e reage), e não um boneco. Sem visual, desenho, detalhes3d, figurino nem chapeu"),
  escala: z.number().min(0.3).max(4).optional().describe("Só com criatura: o tamanho (0,5 o filhote, 2 o gigante)"),
});

const acaoSchema = z.object({
  quem: z.string().describe('Id do personagem (ou "multidao")'),
  em: z.union([z.string(), z.number().min(0)]).describe("A palavra da fala em que a ação acontece (ex.: \"ajoelhou\") ou os segundos desde o começo da cena"),
  acao: z.enum(ACOES),
  ate: z.tuple([z.number(), z.number()]).optional().describe("andar/correr: [x, z] para onde vai"),
  para: z.string().optional().describe('Id de quem recebe (entregar), de quem abraça (abracar), para onde olha ou vira ("costas", "frente", "cima", "baixo" ou um id)'),
  expressao: expressaoSchema.optional(),
  objeto: z.string().min(1).optional().describe("entregar: o objeto que passa de mão (sem isso, o que está na mão); um do kit ou um id de objetosProprios"),
});

function herdarFoco(v: unknown): unknown {
  if (!Array.isArray(v)) return v;
  let ultimo: unknown;
  return v.map((c) => {
    if (!c || typeof c !== "object") return c;
    const foco = (c as { foco?: unknown }).foco;
    if (typeof foco === "string" && foco) {
      ultimo = foco;
      return c;
    }
    return ultimo ? { ...c, foco: ultimo } : c;
  });
}

export const mundo3dSchema = z.object({
  titulo: z.string().describe("Título grande no começo (maiúsculas)"),
  ctaInicial: z
    .string()
    .max(60)
    .optional()
    .describe('Balão curto (até 28 caracteres) embaixo do título nos primeiros segundos, como no Conversa'),
  destaqueDoTitulo: z.string().optional(),
  personagens: z.array(personagemSchema).max(4),
  bonecos: z
    .enum(["palito", "pecas"])
    .default("palito")
    .describe('"palito" (estilo Mundo 3D, desenho de traço por cima do 3D) ou "pecas" (estilo Bonecos 3D: tudo em 3D, nas cores do elenco)'),
  multidao: z
    .object({
      // Acima de 30 a multidão vira 30 (o máximo que cabe); antes o vídeo parava com erro
      quantos: z.preprocess((v) => (typeof v === "number" && v > 30 ? 30 : v), z.number().int().min(1).max(30)),
      roupa: z.string().default("#4A4F57"),
      veste: z.string().optional(),
      chapeu: z.enum(CHAPEUS).optional(),
      naPonte: z.boolean().default(true),
      marchando: z.boolean().default(true),
    })
    .nullable()
    .optional(),
  // Cena sem "foco" herda o da cena anterior (a câmera segue em quem já estava) em vez de parar o vídeo
  cenas: z.preprocess(herdarFoco, z
    .array(
      z.object({
        fala: z.string().describe("O que o narrador (ou quem fala) diz nesta cena"),
        quem: z.string().optional().describe("Id de quem fala (a boca mexe); sem isso, é o narrador"),
        plano: z.enum(PLANOS),
        foco: z.string().default("multidao").describe('Id de um personagem, "multidao", "ponte" ou o tipo de um objeto no chão (com onde ou perto): a câmera mostra o objeto inteiro. Sem foco, a câmera mostra o grupo todo ("multidao")'),
        destaque: z.array(z.string()).default([]).describe("Palavras que saem em amarelo na legenda"),
        estados: z.record(z.string(), estadoSchema).optional(),
        multidao: estadoSchema.optional(),
        mudancas: z
          .array(
            z.object({
              em: z.number().min(0).describe("Segundos desde o começo da cena"),
              quem: z.string().describe('Id do personagem ou "multidao"'),
              pose: z.enum(POSES),
              expressao: expressaoSchema,
            }),
          )
          .optional()
          .describe("Troca a pose e a expressão no meio da cena (nada fica parado mais de 4 s)"),
        acoes: z
          .array(acaoSchema)
          .optional()
          .describe("Bonecos 3D: o que cada um faz na palavra exata da fala (andar, ajoelhar, apontar, entregar, abraçar, chorar...), com transição suave"),
        lugar: idDeLugar.optional().describe("Muda o lugar a partir desta cena (com um escurecer rápido); fica até outra cena mudar. Um dos 11 do kit ou o id de um lugar de lugaresProprios"),
        camera: z
          .object({
            movimento: z.enum(MOVIMENTOS).default("auto").describe("aproximar, afastar, lado (desliza), girar (pouco), subir, parada; auto escolhe pelo plano"),
            cortar: z.boolean().default(true).describe("Fala comprida (mais de 5 s) ganha um segundo plano numa pausa da frase"),
          })
          .optional(),
        luz: z.boolean().optional().describe("A luz do céu sobre quem está no foco (ex.: Deus falando): um feixe dourado nesta cena"),
        luzForca: z.number().min(0.5).max(2).optional().describe("Com luz: a intensidade do feixe, de 0,5 (suave) a 2 (forte). Padrão 1; um anjo ou milagre em cena escura pede 1,5"),
        testa: z
          .record(z.string(), z.enum(TIPOS_DE_TESTA))
          .optional()
          .describe('Marca na testa, pelo id: "marca" (sinal escuro), "brilho" (luz dourada), "marca-brilho" ou "nenhuma". Fica até outra cena mudar (ex.: o sinal de Caim)'),
        balanco: z.number().min(0).max(1).default(0).describe("O quanto a ponte balança nesta cena"),
        queda: z.string().optional().describe("A palavra em que a ponte cai (com o estalo), ex.: desabou"),
        sons: z
          .array(
            z.object({
              tipo: z.enum(SONS_DO_MUNDO),
              em: z.number().min(0).default(0).describe("Segundos desde o começo da cena"),
              repetir: z.number().int().min(1).max(12).default(1),
            }),
          )
          .default([]),
        narracao: narracaoSchema.optional(),
        // Ilustração da fala (27/11/2026): o que é dito aparece na tela, na palavra exata
        ilustra: ilustraSchema,
        // Texto na cena (28/11/2026): lugar e data, nome de quem entra, placa do cenário e bilhete em close
        rotulos: rotulosSchema,
        // Acontecimentos (09/12/2026): chuva, tempestade, fogo, explosão, enchente... na palavra da fala (mundo3d/eventos.ts)
        eventos: eventosDaCenaSchema,
      }),
    )
    .min(1)),
  voz: z
    .string()
    .default("pm_alex")
    .describe("Id de src/componentes/personagens/vozes.ts (feminina-1..15, masculina-1..15) ou o nome do Kokoro (pf_dora, pm_alex, pm_santa)"),
  vozes: z
    .record(z.string(), z.object({ voz: z.string(), velocidade: z.number().optional(), vozGoogle: z.string().optional() }))
    .optional()
    .describe("A voz de quem fala, pelo id"),
  velocidade: z.number().min(0.7).max(1.4).default(1),
  pronuncia: z.record(z.string(), z.string()).optional(),
  musica: z.string().optional().describe("musica/calma-esperanca.mp3, calma-reflexao.mp3 ou calma-drama.mp3"),
  volumeMusica: z.number().min(0).max(0.5).default(0.12),
  cenario: z
    .object({
      ambiente: idDeLugar.default("campo").describe("O lugar: muda o chão, o céu, as plantas, as casas e a roupa dos bonecos. Um dos 11 do kit ou o id de um lugar de lugaresProprios"),
      ponte: z.boolean().optional().describe("A ponte sobre o rio (padrão: só no campo)"),
      rio: z.boolean().optional().describe("O rio (padrão: o do lugar)"),
      tendas: z.boolean().optional().describe("As tendas (padrão: as do lugar)"),
      hora: z.enum(HORAS).default("dia").describe("dia, tarde (o sol baixo e dourado) ou noite (luar azul)"),
      semente: z.number().int().min(0).optional().describe("Muda o lugar das árvores, casas e pedras (sem isso, sai do título: cada episódio tem o seu)"),
      figurantes: z
        .boolean()
        .optional()
        .describe("Gente passando no fundo, o veículo (carro ou carroça) e o gato (padrão: ligado na cidade, no moderno, na aldeia e no mar)"),
    })
    .default({ ambiente: "campo", hora: "dia" })
    .describe("O mundo da história"),
  ctaFinal: z.string().max(80).optional().describe("A chamada do fim (com o logo da marca), sem @ e sem link na bio. Vazio: o vídeo acaba sem o fim da marca"),
  botaoFinal: z.string().max(24).optional().describe('O botão do fim, ex.: "Siga o canal 👆"'),
  fimDoVideo3d: z
    .enum(FINS_DO_3D)
    .optional()
    .describe(
      'Como o vídeo termina, dentro da cena: "grua" (a câmera sobe, todos acenam e a chamada aparece no céu), "placa" (um letreiro do lugar brota atrás do elenco com a chamada e o @), "cinema" (o último plano congela e a chamada entra em letreiro de cinema) ou "pose" (o elenco se junta no meio e faz a pose final, com a chamada embaixo). Sem isso, muda sozinho a cada vídeo',
    ),
  objetos: z
    .array(
      z.object({
        tipo: z
          .string()
          .min(1)
          .describe(`Um do kit (${OBJETOS.join(", ")}) ou o id de um objeto de objetosProprios (o npm run objetos traz da biblioteca do Postaí)`),
        onde: z.tuple([z.number(), z.number()]).optional().describe("[x, z] no chão do mundo"),
        perto: z.string().optional().describe("Id do personagem: o objeto fica ao lado dele (segue quando ele anda)"),
        lado: z.enum(["esquerda", "direita"]).default("direita"),
        // Tamanho acima de 3 fica em 3 (o máximo) em vez de parar o vídeo
        escala: z.preprocess((v) => (typeof v === "number" && v > 3 ? 3 : v), z.number().min(0.3).max(3).default(1)),
        cenas: z.array(z.number().int().min(1)).optional().describe("Só nestas cenas (1 = a primeira); sem isso, em todas"),
        naMao: z
          .boolean()
          .optional()
          .describe("Com perto: na mão de quem está perto (caixinha-de-alianca, buque, bolo, presente, terno-no-cabide, cajado, jarro, cesto-de-frutos, feixe-de-trigo, ou um objeto próprio com naMao)"),
      }),
    )
    .optional()
    .describe(
      "Objetos e animais da história: os do kit (ovelha, cordeiro, altar, altar-com-fogo, fogueira, cesto-de-frutos, feixe-de-trigo, cajado, serpente, jarro, arvore-com-frutos, pedra-grande, caixinha-de-alianca, buque, bolo, presente, terno-no-cabide) ou os de objetosProprios",
    ),
  objetosProprios: z
    .array(objetoDePecasSchema)
    .max(16)
    .optional()
    .describe("Os objetos feitos de peças que o vídeo usa e o kit não tem (camelo, arca, torre...): a modeladora cria e o npm run objetos traz da biblioteca. Não escreva à mão"),
  // Lugares criados (09/12/2026, mundo3d/lugares.ts): o planeta vermelho, a estação espacial...
  lugaresProprios: z
    .array(lugarProprioSchema)
    .max(4)
    .optional()
    .describe("Os lugares que o vídeo usa e o kit não tem (planeta-vermelho, estacao-espacial...): a modeladora cria e o npm run objetos traz da biblioteca. Não escreva à mão"),
  // Objetos 2D criados (09/12/2026, componentes/objetos/objeto2d.ts): aqui só para o selo da
  // ilustração ({ "tipo": "objeto", "objeto": "<id>" }); o objeto da mão no 3D é o de peças
  objetosProprios2d: z
    .array(z.record(z.string(), z.unknown()))
    .max(16)
    .optional()
    .describe("Os objetos 2D do selo da ilustração que o kit não tem: o npm run objetos traz da biblioteca. Não escreva à mão"),
  qr: z
    .object({
      texto: z.string().max(300).optional().describe("O endereço (sem ele: o site da marca, do marca.json)"),
      legenda: z.string().max(28).optional().describe('Linha curta embaixo do QR, ex.: "Aponte a câmera"'),
    })
    .optional()
    .describe("QR Code de verdade (escaneável) no fim do vídeo, junto da chamada"),
  final: z
    .object({
      frase: z.string().max(180).describe("A frase grande (versículo, citação, lição)"),
      linha: z.string().max(60).optional().describe("A linha menor embaixo: a referência, o autor"),
      botao: z.string().max(30).optional(),
      gancho: z.string().max(120).optional().describe("Fala curta lida DEPOIS da frase (não é o versículo): puxa o próximo vídeo ou faz uma pergunta, ex.: \"Amanhã: o homem que viveu 969 anos.\" Aparece embaixo, menor, quando o narrador chega nela"),
      narracao: narracaoSchema.optional().describe("A voz do narrador lendo a frase (preenchido pelo npm run narrar)"),
    })
    .optional()
    .describe("Frase na luz: cena final escura com feixe de luz e a frase (versículo com a referência), antes do fim da marca"),
  capa: z
    .object({
      titulo: z.string().optional().describe("O título da capa (sem isso, o do vídeo)"),
      destaque: z.string().optional().describe("A palavra do título em amarelo"),
      cena: z.number().int().min(1).optional().describe("De qual cena sai a imagem da capa (1 = a primeira)"),
      estados: z.record(z.string(), estadoSchema).optional().describe("A pose e a expressão de cada um na capa"),
    })
    .optional(),
  semLegenda: z.boolean().default(false).describe("Só para a capa (o renderizar põe): sem a legenda"),
});

export type Mundo3DProps = z.infer<typeof mundo3dSchema>;

const ALTURA_DO_BONECO = 1.75;
/** A queda da ponte: quanto ela desce (metros); os quadros estão em MUNDO3D (tempos.ts) */
const QUADROS_DA_QUEDA = MUNDO3D.queda;
const DESCIDA_DA_QUEDA = 1.1;

// Ilustração da fala (27/11/2026): a faixa do alto para acima das cabeças, que sobem
// na tela quanto mais perto é o plano (no close o "Oração" caía no cabelo). Fixa por
// plano, para os itens não piscarem enquanto a câmera anda
const FIM_DA_FAIXA_DE_CIMA: Record<string, number> = { close: 470, detalhe: 470, ombro: 520, medio: 560, "medio-aberto": 700 };
const faixasDaIlustracao = (plano?: string) => ({
  topo: { y0: 210, y1: FIM_DA_FAIXA_DE_CIMA[plano ?? ""] ?? 880 },
  ...(plano === "close" ? { baixo: { y0: 1240, y1: 1400 } } : {}),
});

export const duracaoDoMundo3D = (props: Mundo3DProps) => duracaoDoMolde("Mundo3D", props);

// Palito: o traço na cor da roupa
const visualDe = (roupa: string): Visual => ({
  pele: "#FFFFFF",
  cabelo: "#2B2340",
  roupa,
  calca: roupa,
  sapato: roupa,
  penteado: "curto" as Visual["penteado"],
  roupaEstilo: "blusa",
});

/** Os tufos de grama na frente dos pés do palito: ele fica "dentro" do campo. */
const Tufo: React.FC<{ largura: number }> = ({ largura }) => (
  <svg viewBox="0 0 100 40" width={largura} height={largura * 0.4} style={{ overflow: "visible" }}>
    {[8, 20, 31, 44, 56, 67, 80, 92].map((x, i) => (
      <path
        key={x}
        d={`M${x - 4} 40 Q${x + (i % 2 ? 3 : -3)} ${18 - (i % 3) * 5} ${x + (i % 2 ? 6 : -6)} ${4 + (i % 3) * 4} Q${x + 1} 22 ${x + 4} 40 Z`}
        fill={i % 2 ? "#4E9A2E" : "#5FB33A"}
      />
    ))}
  </svg>
);

// No close, o rosto ocupa o meio da tela: a legenda desce para não cobrir a boca e a barba
// As páginas vêm do paginar, como na Conversa e no Documentario (24/11/2026): antes
// eram grupos fixos de 3 palavras, que emendavam o fim de uma frase com o começo
// da outra ("CALMA, LIA VOU OLHAR"), separavam "dali a" e piscavam entre palavras.
// Uma página cabe em 2 linhas desta letra (uns 15 caracteres por linha); no close,
// que começa em 1420, uma linha só (2 passariam de 1540, embaixo dos botões do app).
const LETRAS_DA_LEGENDA = 24;
const LETRAS_NO_CLOSE = 15;
/** Até quanto tempo de silêncio entre a última palavra de uma cena e a primeira da outra a legenda fica na tela */
const EMENDAR_MS = 1500;
type PaginaDaLegenda = ReturnType<typeof paginar>[number] & { close: boolean };
/** As páginas da legenda de cada cena (no close, linhas mais curtas), na ordem do vídeo */
const paginasDasCenas = (linha: Array<{ cena: { plano: string }; palavras: PalavraDita[] }>): PaginaDaLegenda[] =>
  linha.flatMap(({ cena, palavras }) => {
    const close = cena.plano === "close";
    return paginar(
      palavras.map((p, n) => ({
        texto: p.texto,
        inicioMs: (p.inicio / FPS) * 1000,
        fimMs: (p.fim / FPS) * 1000,
        nova: n === 0,
        ...(p.fimDeFrase ? { fimDeFrase: true } : {}),
      })),
      close ? LETRAS_NO_CLOSE : LETRAS_DA_LEGENDA,
    ).map((pagina) => ({ ...pagina, close }));
  });
const Legenda: React.FC<{ paginas: PaginaDaLegenda[]; destaque: string[]; close?: boolean }> = ({ paginas, destaque, close = false }) => {
  const frame = useCurrentFrame();
  const agoraMs = (frame / FPS) * 1000;
  // A página fica até a próxima começar; depois da última palavra, some em 0,7 s. Na troca de
  // cena, se a fala continua (a próxima palavra vem em até 1,5 s), fica até ela: antes a legenda
  // sumia uns 0,5 s entre as cenas (anotação da crítica, 26/11/2026). Só no mesmo tipo de plano
  // (no close a legenda fica mais embaixo e mais curta)
  let indice = -1;
  paginas.forEach((p, i) => {
    if (p.startMs <= agoraMs) indice = i;
  });
  const pagina = paginas[indice];
  if (!pagina || pagina.close !== close) return null;
  const fimDaPagina = pagina.tokens[pagina.tokens.length - 1].toMs;
  const proxima = paginas[indice + 1];
  const emenda = proxima !== undefined && proxima.startMs - fimDaPagina <= EMENDAR_MS;
  if (agoraMs > fimDaPagina + 700 && !emenda) return null;
  const grupo = pagina.tokens.map((t) => ({ texto: t.text }));
  const marcar = new Set(destaque.map((d) => d.toLowerCase()));
  return (
    <div
      style={{
        position: "absolute",
        // No close, abaixo da boca, mas ainda na área segura (abaixo de ~1530 o app cobre)
        top: close ? 1420 : 1180,
        left: 60,
        right: 60,
        textAlign: "center",
        fontFamily: fontes.titulo,
        fontWeight: 800,
        fontSize: 92,
        lineHeight: 1.05,
        textTransform: "uppercase",
      }}
    >
      {grupo.map((p, i) => {
        const limpa = p.texto.replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();
        return (
          <React.Fragment key={i}>
            <span
              style={{
                color: marcar.has(limpa) ? "#FFD23F" : "#FFFFFF",
                WebkitTextStroke: "12px #15121C",
                paintOrder: "stroke fill",
              }}
            >
              {p.texto.replace(/[.,!?:]+$/, "")}
            </span>{" "}
          </React.Fragment>
        );
      })}
    </div>
  );
};

/**
 * O título do começo e, embaixo dele na mesma coluna, o balão do CTA inicial: o balão
 * fica sempre logo depois da última linha (26/11/2026: a altura era estimada pelas
 * letras, e a 3ª linha de um título comprido caía embaixo do balão).
 */
const Titulo: React.FC<{ texto: string; destaque?: string; fixo?: boolean; balao?: React.ReactNode }> = ({ texto, destaque, fixo = false, balao }) => {
  const frame = useCurrentFrame();
  // O balão sai depois do título: o título some (transparente) e guarda o lugar
  if (frame > 84 && !fixo && !balao) return null;
  const opacidade = fixo ? 1 : Math.max(0, Math.min(1, (84 - frame) / 10));
  // Mesma comparação da capa e do Conversa (30/11/2026: "1ª cidade" e "Não apareceu mais" saíam brancos)
  const palavras = texto.split(" ");
  const marcadas = marcarDestaque(palavras, destaque);
  return (
    <div style={{ position: "absolute", top: 190, left: 70, right: 70, display: "flex", flexDirection: "column", alignItems: "stretch" }}>
    <div
      style={{
        textAlign: "center",
        fontFamily: fontes.titulo,
        fontWeight: 800,
        fontSize: 96,
        lineHeight: 1.02,
        textTransform: "uppercase",
        opacity: opacidade,
      }}
    >
      {palavras.map((p, i) => (
        <React.Fragment key={i}>
          <span
            style={{
              color: marcadas[i] ? "#FFD23F" : "#FFFFFF",
              WebkitTextStroke: "13px #15121C",
              paintOrder: "stroke fill",
            }}
          >
            {p}
          </span>{" "}
        </React.Fragment>
      ))}
    </div>
      {balao}
    </div>
  );
};

const POSES_COM_AS_DUAS_MAOS = new Set(["cabeca", "chorar", "orar", "ajoelhar-orando", "abraco", "cruzar-bracos", "comemorando", "comemorar", "levantar-bracos"]);

/** As poses do fim (grua, placa e pose): cada um com o seu gesto, um pouco depois do outro */
const GESTOS_DO_FIM: Record<Exclude<FimDo3D, "cinema">, readonly string[]> = { grua: GESTOS_DA_GRUA, placa: GESTOS_DA_PLACA, pose: GESTOS_DA_POSE };

/** Resolve o lugar pelo id, uma vez por id (lugares.ts): a base, a paleta e os objetos do lugar criado */
function resolvedorDeLugares(proprios: readonly LugarProprio[] | undefined) {
  const feitos = new Map<string, LugarResolvido>();
  return (id: string) => {
    let r = feitos.get(id);
    if (!r) {
      r = resolverLugar(id, proprios ?? []);
      feitos.set(id, r);
    }
    return r;
  };
}

/** A cena do vídeo (o mundo, os personagens, a legenda e o título), sem o som e sem o texto do fim */
const CenaDoMundo3D: React.FC<Mundo3DProps & { fim: FimDo3D | null; inicioDoFim: number }> = ({ fim, inicioDoFim, ...props }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const linha = useMemo(() => linhaDoTempo(props.cenas), [props.cenas]);
  const paginas = useMemo(() => paginasDasCenas(linha), [linha]);
  const agora = linha.find((t) => frame < t.fim) ?? linha[linha.length - 1];
  const fimDasCenas = linha[linha.length - 1].fim;
  const cena = agora.cena;
  const indiceDaCena = linha.indexOf(agora);
  // near 0,3 (antes 0,1): o fundo de longe não "treme" (camadas do chão brigando)
  const camera = useMemo(() => new THREE.PerspectiveCamera(40, width / height, 0.3, 450), [width, height]);

  // A ponte balança (cada vez mais) nas cenas com balanço
  const balanco = cena.balanco ? Math.sin(frame / 3.2) * 0.07 * cena.balanco * Math.min(1, (frame - agora.inicio) / 40 + 0.2) : 0;
  // A ponte cai na palavra da queda e fica caída dali em diante (continuidade)
  const caiu = linha.find((t) => t.queda !== undefined)?.queda;
  const q = caiu !== undefined ? Math.min(1, Math.max(0, (frame - caiu) / QUADROS_DA_QUEDA)) : 0;
  const queda = q * q;

  const multidao = props.multidao;
  const pecas = props.bonecos === "pecas";
  const naCapa = props.semLegenda;
  const ids = useMemo(() => props.personagens.map((p) => p.id), [props.personagens]);
  const objetos2d = useMemo(() => mapaDosObjetos2d(props.objetosProprios2d), [props.objetosProprios2d]);
  const semente = props.cenario.semente ?? sementeDoTexto(props.titulo);
  // O lugar pelo id (do kit ou criado): a base, a paleta e o que ele espalha
  const resolver = useMemo(() => resolvedorDeLugares(props.lugaresProprios), [props.lugaresProprios]);
  // Onde as pessoas ficam e andam e os objetos do roteiro: o que o lugar criado espalha não cai ali
  const ocupados = useMemo(
    () => [
      ...props.personagens.map((p) => p.onde),
      ...props.cenas.flatMap((c) => [...Object.values(c.estados ?? {}).map((e) => e.ate), ...(c.acoes ?? []).map((a) => a.ate)]).filter((x): x is [number, number] => Array.isArray(x)),
      ...(props.objetos ?? []).flatMap((o) => (o.onde ? [o.onde] : [])),
    ],
    [props.personagens, props.cenas, props.objetos],
  );
  // As criaturas que atuam (09/12/2026): o personagem com "criatura" que existe em objetosProprios com ator
  const criaturas = useMemo(() => criaturasDoElenco(props.personagens, (props.objetosProprios ?? []) as ObjetoDePecas[]), [props.personagens, props.objetosProprios]);
  const medidasDasCriaturas = useMemo(() => (criaturas.size ? Object.fromEntries([...criaturas].map(([id, c]) => [id, c.medidas])) : undefined), [criaturas]);
  // A atuação (as poses, as ações na palavra, os passos, os giros e quem segura o quê) e as
  // tomadas (uma ou duas por cena; o lado e o ângulo de cada uma, o grupo do plano aberto e
  // quem da multidão sai do plano): conta pura em plano.ts, a mesma que o conferir faz
  // (09/12/2026) Com os acontecimentos da história (eventos): o onde deles e o foco num deles
  const plano = useMemo(
    () =>
      filmarComEventos({
        personagens: props.personagens,
        multidao,
        objetos: props.objetos ?? [],
        tamanhos: Object.fromEntries((props.objetosProprios ?? []).map((o) => [o.id, medidasDoObjeto(o as ObjetoDePecas)])),
        criaturas: medidasDasCriaturas,
        ambiente: props.cenario.ambiente,
        semente,
        linha,
        largura: width,
        altura: height,
      }, (l) => Boolean(resolver(l).paleta.interior)),
    [props.personagens, multidao, props.objetos, props.objetosProprios, medidasDasCriaturas, props.cenario.ambiente, semente, linha, width, height, resolver],
  );
  const { atuacao, lugares, presentes, presentesNoQuadro, ondeNoChao, rumoDe, meioDoGrupo, sozinho, palco, tomadas, eventos } = plano;
  // O clima do quadro (o céu, a névoa, a luz, o vento, a água e o tremor): só com acontecimentos
  const clima = eventos.length ? climaNoQuadro(eventos, frame) : null;

  // O fim dentro da cena (28/11/2026, ver mundo3d/fim.ts): na grua, placa e pose, quem está
  // na última cena fica em fila no meio do grupo, vira para a câmera e faz o gesto; a
  // câmera do fim é própria (num corte). No cinema a cena congela (o Freeze, no Mundo3D)
  const noFim = fim !== null && fim !== "cinema" && frame >= inicioDoFim;
  const desdeOFim = frame - inicioDoFim;
  const doFim = useMemo(() => {
    if (!fim || fim === "cinema") return null;
    const ultima = Math.max(0, linha.length - 1);
    const antes = Math.max(0, inicioDoFim - 1);
    // A fila e os gestos são dos bonecos: a criatura fica onde está e comemora (a passada da fila a poria dentro de alguém)
    const onde = presentes(ultima)
      .filter((id) => !criaturas.has(id))
      .map((id) => {
        const [x, z] = ondeNoChao(id, antes);
        return { id, x, z, naPonte: props.personagens.find((p) => p.id === id)?.naPonte };
      });
    // Em fila no meio do grupo (lado a lado, sem um tapar o outro), na mesma ordem da esquerda para a direita
    const fila = filaDoFim(onde);
    const pontos = Object.values(fila);
    const ultimaTomada = tomadas[tomadas.length - 1];
    const centro: [number, number] = pontos.length
      ? [pontos.reduce((s, p) => s + p[0], 0) / pontos.length, pontos.reduce((s, p) => s + p[1], 0) / pontos.length]
      : ultimaTomada.centro;
    const xs = pontos.map((p) => p[0]);
    let largo = xs.length ? Math.max(...xs) - Math.min(...xs) : 0;
    // A criatura perto (até 6 m do meio) entra no plano do fim com o corpo dela
    for (const id of presentes(ultima)) {
      const c = criaturas.get(id);
      if (!c) continue;
      const longe = Math.abs(ondeNoChao(id, antes)[0] - centro[0]);
      if (longe < 6 + c.medidas.raio) largo = Math.max(largo, 2 * (longe + c.medidas.raio));
    }
    const gestos = GESTOS_DO_FIM[fim];
    const ordem = [...onde].sort((a, b) => a.x - b.x).map((p) => p.id);
    const gestoDe = Object.fromEntries(ordem.map((id, i) => [id, { gesto: gestos[i % gestos.length], atraso: 4 + i * 3 }]));
    const camera = cameraDoFim(fim, 1, centro, largo).posicao;
    return { fila, centro, largo, gestoDe, camera, trechos: trechosDoFim(fim, centro, largo) };
  }, [fim, linha.length, inicioDoFim, presentes, ondeNoChao, props.personagens, tomadas, criaturas]);
  const lugarDaCena = (n: number) => plano.lugarDaCena(n);
  const aqui = new Set(presentes(indiceDaCena));
  const { trilhas } = atuacao;
  /** O meio do rosto no mundo (sem a vida, só a postura da chave): para a câmera mirar */
  const rostoDe = (id: string, quadro: number): Ponto => plano.rostoAPartirDe(id, quadro, pontoNoChao(id, quadro));
  /** Os pés no mundo (na ponte, em cima das tábuas e girando com ela) */
  const pontoNoChao = (id: string, quadro: number): Ponto => {
    const p = props.personagens.find((x) => x.id === id);
    const [x, zz] = doFim && quadro >= inicioDoFim && doFim.fila[id] ? doFim.fila[id] : ondeNoChao(id, quadro);
    if (!p?.naPonte) return [x, 0, zz];
    const y = PONTE.altura;
    return [x * Math.cos(balanco) - y * Math.sin(balanco), x * Math.sin(balanco) + y * Math.cos(balanco) - queda * DESCIDA_DA_QUEDA, zz];
  };
  const pontoDaMultidao = (i: number): Ponto => {
    const [x, zz] = lugares[i];
    if (!multidao?.naPonte) return [x, 0, zz];
    const y = PONTE.altura;
    const marcha = multidao.marchando ? Math.abs(Math.sin(frame / 4 + i)) * 0.05 : 0;
    return [x * Math.cos(balanco) - y * Math.sin(balanco), x * Math.sin(balanco) + y * Math.cos(balanco) + marcha - queda * DESCIDA_DA_QUEDA, zz];
  };
  const parceiroDe = (id: string, quadro: number) => {
    const aqui = ondeNoChao(id, quadro);
    return (
      presentesNoQuadro(quadro)
        .filter((o) => o !== id)
        .map((o) => ({ o, d: Math.hypot(ondeNoChao(o, quadro)[0] - aqui[0], ondeNoChao(o, quadro)[1] - aqui[1]) }))
        .sort((a, b) => a.d - b.d)[0]?.o ?? null
    );
  };

  const tomada = tomadas.find((t) => frame < t.fim) ?? tomadas[tomadas.length - 1];
  const progresso = (frame - tomada.inicio) / Math.max(1, tomada.fim - tomada.inicio);
  // No fim, sai da tela quem da multidão fica entre a câmera e o grupo ou no meio da fila
  const escondidos = new Set(
    noFim && doFim
      ? lugares
          .map((l, i) => ({ l, i }))
          .filter(({ l }) => !longeDosTrechos(doFim.trechos, l[0], l[1], 0.9) || (Math.abs(l[0] - doFim.centro[0]) < doFim.largo / 2 + 0.9 && Math.abs(l[1] - doFim.centro[1]) < 1))
          .map(({ i }) => i)
      : tomada.escondidos,
  );
  // O caminho da câmera de todas as tomadas (e a do fim): nada de árvore, casa ou pedra ali
  const { livre, semGrama } = useMemo(() => {
    const dasTomadas = caminhoLivre(tomadas, palco);
    const trechos = doFim?.trechos ?? [];
    if (!trechos.length) return dasTomadas;
    // A placa do fim também precisa do lugar dela livre (sem árvore atravessando)
    const placa = fim === "placa" && doFim ? ([doFim.centro[0], doFim.centro[1] - placaDoFim(doFim.largo).atras] as const) : null;
    return {
      livre: (x: number, z: number) => dasTomadas.livre(x, z) && longeDosTrechos(trechos, x, z) && (!placa || Math.hypot(x - placa[0], z - placa[1]) > 2.2),
      semGrama: (x: number, z: number) => dasTomadas.semGrama(x, z) && longeDosTrechos(trechos, x, z, 1.2),
    };
  }, [tomadas, palco, doFim, fim]);

  // A câmera agora: segue o rosto do foco (macio e sem a vida, para não tremer)
  const grupoAgora = meioDoGrupo(tomada.foco);
  const suave = (f: (q: number) => Ponto): Ponto => {
    const n = 8;
    const soma: Ponto = [0, 0, 0];
    let peso = 0;
    for (let k = 0; k < n; k++) {
      const r = f(Math.max(tomada.inicio, frame - k));
      const w = 1 - k / n;
      soma[0] += r[0] * w;
      soma[1] += r[1] * w;
      soma[2] += r[2] * w;
      peso += w;
    }
    return [soma[0] / peso, soma[1] / peso, soma[2] / peso];
  };
  const rostoDoFoco = suave((q) =>
    rostoDaTomada(tomada, q, {
      rostoDe: (id, k) => rostoDe(id, k),
      meioDoGrupo,
      // A criatura: o corpo inteiro, a cabeça ou a boca, pelo plano (a mesma conta do plano.ts)
      miraDe: (id, k, p) => (criaturas.has(id) ? plano.miraAPartirDe(id, k, pontoNoChao(id, k), p) : null),
    }),
  );
  camera.clearViewOffset();
  aplicar(camera, poseDaTomadaPronta(tomada, progresso, rostoDoFoco, tomada.parceiro ? suave((q) => rostoDe(tomada.parceiro as string, q)) : null, { sozinho, ids }));

  // A câmera do fim (grua, placa e pose): própria, num corte
  if (noFim && doFim && fim) aplicar(camera, cameraDoFim(fim, desdeOFim / (MUNDO3D.cartao - 1), doFim.centro, doFim.largo));
  // O chão tremendo (terremoto, explosão): a câmera sacode; o palito e as placas usam a mesma câmera
  if (clima && clima.tremor > 0) {
    const t = tremorDaCamera(frame, clima.tremor, semente);
    camera.position.x += t.dx;
    camera.position.y += t.dy;
    camera.position.z += t.dz;
    camera.rotateZ(t.rolar);
    camera.updateMatrixWorld(true);
  }

  // A troca de lugar passa por um escurecer rápido. O lugar criado usa a estrutura da base
  // dele (a ponte, o rio, a rua, a roupa e a placa) e a paleta própria
  const lugarAgora = resolver(lugarDaCena(indiceDaCena));
  const ambiente = lugarAgora.base;
  const principal = props.cenario.ambiente === lugarAgora.id;
  const paleta = lugarAgora.paleta;
  // A ponte é do campo (e do lugar criado de base campo que manteve o rio)
  const ponteDaBase = ambiente === "campo" && paleta.rio;
  const temPonte = principal ? (props.cenario.ponte ?? ponteDaBase) : ponteDaBase;
  const temRio = principal ? (props.cenario.rio ?? (paleta.rio || temPonte)) : paleta.rio || temPonte;
  const temTendas = principal ? (props.cenario.tendas ?? paleta.tendas) : paleta.tendas;
  const figurantesAqui = props.cenario.figurantes ?? lugarAgora.extras.figurantes ?? COM_RUA.includes(ambiente);
  const escuro = linha.reduce((max, t, n) => {
    if (n === 0 || lugarDaCena(n) === lugarDaCena(n - 1)) return max;
    return Math.max(max, 1 - Math.abs(frame - t.inicio + 0.5) / 9);
  }, 0);

  // A roupa (a do lugar da história, a da equipe e a variação do episódio)
  const trajeDe = (p: { semente: number; chapeu?: (typeof CHAPEUS)[number]; detalhes3d?: Mundo3DProps["personagens"][number]["detalhes3d"] }, visual: Visual): Traje => {
    const d = p.detalhes3d;
    const daHistoria = resolver(props.cenario.ambiente);
    return {
      ...trajeDoAmbiente(daHistoria.base, visual, p.semente),
      // A roupa que o lugar criado pede (moderno numa nave), antes do chapéu e da escolha da equipe
      ...daHistoria.extras.roupa,
      ...trajeDoChapeu(p.chapeu),
      ...(d?.figurino && { figurino: d.figurino }),
      ...(d?.acessorio && { acessorio: d.acessorio }),
      ...(d?.pano && { pano: d.pano }),
    };
  };

  // Os objetos: no chão (num lugar fixo ou ao lado de alguém) ou na mão (e passam de mão)
  const objetos = props.objetos ?? [];
  // Os objetos feitos de peças pela equipe (09/12/2026): o tipo é o id de um deles
  const proprios = useMemo(() => new Map((props.objetosProprios ?? []).map((o) => [o.id, o as ObjetoDePecas])), [props.objetosProprios]);
  const cabeNaMao = (tipo: string) => (proprios.has(tipo) ? Boolean(proprios.get(tipo)?.naMao) : ehObjetoDeMao(tipo as TipoDeObjeto));
  const visivelDe = (o: (typeof objetos)[number]) => {
    // Sem buraco: aparece da primeira à última cena da lista (o objeto não some e volta)
    if (!o.cenas?.length) return { de: 0, ate: Infinity };
    const primeira = Math.min(...o.cenas) - 1;
    const ultima = Math.max(...o.cenas) - 1;
    return { de: linha[primeira]?.inicio ?? 0, ate: linha[ultima]?.fim ?? Infinity };
  };
  // No palito, só os objetos de festa (que ele sabe desenhar) vão na mão; os outros ficam ao lado
  // (a criatura não segura nada: o objeto "na mão" dela fica no chão, ao lado)
  const vaiNaMao = (o: (typeof objetos)[number]) => Boolean(o.naMao && o.perto && cabeNaMao(o.tipo) && ids.includes(o.perto) && !criaturas.has(o.perto) && (pecas || APOIO_2D[o.tipo]));
  const objetosDaCena = objetos
    .map((o, i) => ({ o, i }))
    .filter(({ o }) => !vaiNaMao(o) && frame >= visivelDe(o).de && frame < visivelDe(o).ate)
    .flatMap(({ o, i }) => {
      const base: Ponto | null = o.perto && ids.includes(o.perto) ? pontoNoChao(o.perto, frame) : o.onde ? [o.onde[0], 0, o.onde[1]] : null;
      if (!base) return [];
      const lado = o.lado === "esquerda" ? -1 : 1;
      // Ao lado da criatura: fora do corpo dela
      const raioDoDono = o.perto ? (criaturas.get(o.perto)?.medidas.raio ?? 0) : 0;
      const posicao: [number, number, number] = o.perto ? [base[0] + lado * (0.75 + raioDoDono), base[1], base[2] + 0.25] : base;
      return [{ ...o, posicao, chave: `${o.tipo}-${i}` }];
    });
  /** O objeto que está na mão de "id" agora e a escala (entra e sai em 8 quadros) */
  const objetoNaMao = (id: string) => {
    for (let i = 0; i < objetos.length; i++) {
      const o = objetos[i];
      if (!vaiNaMao(o)) continue;
      const dono = donoNoQuadro(atuacao.posses, i, frame);
      if (dono?.dono !== id) continue;
      const { de, ate } = visivelDe(o);
      if (frame < de || frame >= ate) continue;
      const entra = de <= 0 ? 1 : Math.min(1, (frame - de) / 8);
      const sai = ate === Infinity ? 1 : Math.min(1, (ate - frame) / 8);
      return { tipo: o.tipo, escala: Math.max(0, Math.min(entra, sai)) };
    }
    return null;
  };

  // A cabeça vira para quem fala, para quem a ação pede ou para quem está junto (graus, relativo
  // ao corpo; `corpoDe`: para onde o corpo olha, o da criatura é o giro desenhado dela)
  const olharDe = (id: string, sementeDoAtor: number, quadro: number, corpoDe: (id: string, quadro: number) => number = rumoDe) => {
    const t = trilhas[id];
    const c = (linha.find((l) => quadro < l.fim) ?? linha[linha.length - 1]).cena;
    const olhar = [...t.olhares].reverse().find((o) => o.quadro <= quadro && quadro < o.fim);
    const alvo =
      olhar?.alvo && typeof olhar.alvo === "object"
        ? olhar.alvo.id
        : c.quem && c.quem !== id && ids.includes(c.quem)
          ? c.quem
          : (linha.findIndex((l) => quadro < l.fim) + sementeDoAtor) % 3 !== 0
            ? parceiroDe(id, quadro)
            : null;
    const aqui = ondeNoChao(id, quadro);
    const mundo = alvo && trilhas[alvo] ? Math.atan2(ondeNoChao(alvo, quadro)[0] - aqui[0], ondeNoChao(alvo, quadro)[1] - aqui[1]) : 0;
    const rel = giroCurto(0, mundo - corpoDe(id, quadro), 1) / GRAUS;
    const cima = olhar?.alvo === "cima" ? -30 : olhar?.alvo === "baixo" ? 28 : 0;
    return { rel, cima };
  };

  // O estado de cada personagem neste quadro: postura (com a vida), expressão, celular e objeto
  const estadoDoAtor = (id: string, sementeDoAtor: number) => {
    const t = trilhas[id];
    const daCapa = naCapa ? props.capa?.estados?.[id] : undefined;
    const chave = posturaNoQuadro(t.chaves, frame);
    const base = daCapa ? (posturaDaAcao(daCapa.pose) ?? chave.postura) : chave.postura;
    const pos = posicaoNoQuadro(t, frame);
    const corpo = rumoDe(id, frame);
    const olharPara = (quadro: number) => olharDe(id, sementeDoAtor, quadro);
    const olhar = naCapa ? { rel: 0, cima: 0 } : { rel: numeroSuave((k) => olharPara(k).rel, frame, 8), cima: numeroSuave((k) => olharPara(k).cima, frame, 8) };
    const fala = cena.quem === id && !naCapa;
    const marcar = new Set(cena.destaque.map((d) => d.toLowerCase()));
    const batida = fala ? batidaDaFala(agora.palavras.map((p) => ({ ...p, forte: marcar.has(p.texto.replace(/[^\p{L}\p{N}]/gu, "").toLowerCase()) })), frame) : 0;
    let postura = passo(base, pos.distancia, pos.andando, pos.correndo);
    postura = viver(postura, {
      quadro: frame,
      semente: sementeDoAtor,
      batida,
      ouvindo: cena.quem && cena.quem !== id ? 1 : 0,
      olharLado: olhar.rel,
      nome: chave.nome,
      desde: chave.desde,
    });
    postura = { ...postura, cabeca: [postura.cabeca[0] + olhar.cima, postura.cabeca[1], postura.cabeca[2]] };
    // O celular: sai do bolso quando a pose pede e volta depois que a mão desce
    const modo = (nome: string | null): "tela" | "costas" | null => (nome === "celular" ? "tela" : nome === "celular-baixo" ? "costas" : null);
    const agoraCel = modo(daCapa?.pose ?? chave.nome);
    const antesCel = modo(chave.anterior);
    const celular = agoraCel
      ? { modo: agoraCel, escala: antesCel || daCapa ? 1 : Math.min(1, chave.desde / 8) }
      : antesCel && chave.desde < chave.transicao + 6
        ? { modo: antesCel, escala: Math.max(0, 1 - Math.max(0, chave.desde - chave.transicao * 0.5) / 6) }
        : null;
    // O objeto na mão: na direita (na esquerda se a direita está com o celular); nas poses
    // que usam as duas mãos ele é guardado devagar (o conferir avisa a equipe)
    const obj = objetoNaMao(id);
    const ocupado = POSES_COM_AS_DUAS_MAOS.has(daCapa?.pose ?? chave.nome) ? Math.min(1, chave.desde / 8) : POSES_COM_AS_DUAS_MAOS.has(chave.anterior ?? "") ? Math.max(0, 1 - chave.desde / 8) : 0;
    const naMao =
      obj && cabeNaMao(obj.tipo)
        ? {
            objeto: proprios.has(obj.tipo) ? <ObjetoProprioNaMao objeto={proprios.get(obj.tipo)!} /> : <ObjetoNaMao3D tipo={obj.tipo as TipoDeObjeto} />,
            escala: obj.escala * (1 - ocupado),
            lado: (celular ? -1 : 1) as 1 | -1,
          }
        : null;
    // "pular" (09/12/2026, a reação das criaturas): no boneco, um pulinho de verdade
    const pulo =
      !naCapa && chave.nome === "pular" && chave.desde < 18
        ? Math.sin((chave.desde / 18) * Math.PI) * 0.25
        : !naCapa && chave.trocouExpressao && chave.desde < 10
          ? Math.sin((chave.desde / 10) * Math.PI) * 0.035
          : 0;
    // O fim: de pé, de frente para a câmera, fazendo o gesto (com um pulinho na pose final)
    const gestoDoFim = noFim && doFim ? doFim.gestoDe[id] : undefined;
    if (gestoDoFim && doFim) {
      const desde = Math.max(0, desdeOFim - gestoDoFim.atraso);
      const alvo = posturaDaAcao(gestoDoFim.gesto) ?? POSTURAS.normal;
      let p = misturar(POSTURAS.normal, alvo, curva(desde / 12));
      p = viver(p, { quadro: frame, semente: sementeDoAtor, batida: 0, ouvindo: 0, olharLado: 0, nome: gestoDoFim.gesto, desde });
      const [x, zz] = doFim.fila[id] ?? ondeNoChao(id, frame);
      return {
        estado: {
          postura: p,
          expressao: (gestoDoFim.gesto === "acenar" || gestoDoFim.gesto === "mostrar" ? "feliz" : "radiante") as (typeof EXPRESSOES)[number],
          lagrimas: false,
          pulo: fim === "pose" && desde < 14 ? Math.sin((desde / 14) * Math.PI) * 0.12 : 0,
          celular: null,
          naMao: null,
          vento: 0,
        },
        corpo: Math.atan2(doFim.camera[0] - x, doFim.camera[2] - zz),
        pos: { ...pos, andando: 0, correndo: false },
        chave,
      };
    }
    return {
      estado: {
        postura,
        expressao: daCapa?.expressao ?? chave.expressao,
        // As lágrimas chegam junto com as mãos no rosto (não antes)
        lagrimas: daCapa ? false : chave.lagrimas && chave.desde >= chave.transicao * 0.7,
        pulo,
        celular,
        naMao,
        // O vento da tempestade e da poeira também balança a roupa
        vento: pos.andando * (pos.correndo ? 1.6 : 1) + (clima?.vento ?? 0) * 0.8,
      },
      corpo,
      pos,
      chave,
    };
  };

  // A criatura neste quadro (criatura.ts faz a pose): anda pela trilha, olha para quem fala, reage
  // às ações pelo nome da chave; na capa, a pose da capa vira reação; no fim, ela comemora
  const giroDaCriatura = (id: string) => {
    const p = props.personagens.find((x) => x.id === id);
    if (noFim && doFim) {
      const [x, zz] = ondeNoChao(id, frame);
      return rumoDaCriatura(Math.atan2(doFim.camera[0] - x, doFim.camera[2] - zz), 0, p?.espelhar);
    }
    return plano.giroDaCriatura(id, frame);
  };
  const estadoDaCriatura = (id: string, sementeDoAtor: number): Omit<EstadoDaCriatura, "abertura"> => {
    const t = trilhas[id];
    const daCapa = naCapa ? props.capa?.estados?.[id] : undefined;
    const chave = posturaNoQuadro(t.chaves, frame);
    const pos = posicaoNoQuadro(t, frame);
    const corpoDe = (k: string, q: number) => plano.giroDaCriatura(k, q) + Math.PI / 2;
    const olhar =
      naCapa || noFim
        ? { rel: 0, cima: 0 }
        : { rel: numeroSuave((k) => olharDe(id, sementeDoAtor, k, corpoDe).rel, frame, 8), cima: numeroSuave((k) => olharDe(id, sementeDoAtor, k, corpoDe).cima, frame, 8) };
    const fala = cena.quem === id && !naCapa;
    const marcar = new Set(cena.destaque.map((d) => d.toLowerCase()));
    const batida = fala ? batidaDaFala(agora.palavras.map((p) => ({ ...p, forte: marcar.has(p.texto.replace(/[^\p{L}\p{N}]/gu, "").toLowerCase()) })), frame) : 0;
    const chaves = daCapa ? [{ quadro: frame - 15, nome: daCapa.pose }] : fim && fim !== "cinema" ? [...t.chaves, { quadro: inicioDoFim + 6, nome: "comemorar" }] : t.chaves;
    return {
      quadro: frame,
      semente: sementeDoAtor,
      andando: noFim ? 0 : pos.andando,
      correndo: pos.correndo,
      distancia: pos.distancia,
      olharLado: olhar.rel,
      olharCima: olhar.cima,
      batida,
      reacoes: reacoesNoQuadro(chaves, frame),
      expressao: daCapa?.expressao ?? chave.expressao,
    };
  };

  // A multidão: todos na mesma pose, cada um com um atraso e um jeito
  const estadoDaMultidao = (i: number) => {
    const t = trilhas.multidao;
    const chave = posturaNoQuadro(t.chaves, frame - (i % 5) * 2);
    const marchando = Boolean(multidao?.marchando);
    let postura = marchando ? passo(chave.postura, frame * 0.028, 1, false) : chave.postura;
    postura = viver(postura, { quadro: frame, semente: i * 7 + 3, batida: 0, ouvindo: 0, olharLado: 0, pouca: true, nome: chave.nome, desde: chave.desde });
    return { postura, expressao: chave.expressao, lagrimas: false, pulo: 0, celular: null, naMao: null, vento: (marchando ? 1 : 0) + (clima?.vento ?? 0) * 0.8 };
  };

  // Palito: desenhado por cima do 3D, de trás para a frente (quem está mais longe primeiro)
  const pessoas = [
    ...props.personagens.filter((p) => aqui.has(p.id) && !criaturas.has(p.id)).map((p) => ({ p, id: p.id, multidao: false, semente: p.id.length, indice: -1 })),
    ...lugares.map((_, i) => ({ p: null, id: `multidao-${i}`, multidao: true, semente: i + 3, indice: i })),
  ];
  const pesDe = (x: (typeof pessoas)[number]): Ponto => (x.multidao ? pontoDaMultidao(x.indice) : pontoNoChao(x.id, frame));
  const naTela = pecas
    ? []
    : pessoas
        .filter((x) => !x.multidao || !escondidos.has(x.indice))
        .map((x) => {
          const pes = pesDe(x);
          const cabeca: Ponto = [pes[0], pes[1] + ALTURA_DO_BONECO, pes[2]];
          const a = projetar(camera, pes, width, height);
          const b = projetar(camera, cabeca, width, height);
          return { x, a, alturaPx: Math.abs(a.y - b.y), dist: distancia(camera, pes) };
        })
        .filter((q2) => q2.a.naFrente && q2.alturaPx > 8 && q2.alturaPx < height * 3)
        .sort((m, n) => n.dist - m.dist);
  /** As poses do palito (as de sempre): a ação 3D vira a pose 2D mais parecida */
  const momentosDoPalito = (id: string): Momento2D[] => {
    const daCapa = naCapa ? props.capa?.estados?.[id] : undefined;
    if (daCapa) return [{ em: 0, pose: poseDoPalito(daCapa.pose) ?? "normal", expressao: daCapa.expressao }];
    const chaves = trilhas[id]?.chaves ?? [];
    // Sentado ou caído que olha para cima ou mexe os braços continua sentado ou caído (o palito só tem uma pose por vez).
    // Sentado é de mãos no colo ("sentado-livre"): o "sentado" do Conversa é com o celular na mão
    const poseDaChave = (c: (typeof chaves)[number]): Pose2D => (c.postura.deitado > 0.5 ? "caido" : c.postura.sentado > 0.5 ? "sentado-livre" : (poseDoPalito(c.nome) ?? "normal"));
    // pular, tremer, girar e rugir (as reações das criaturas) não trocam a pose do palito
    const lista = chaves.reduce<Array<{ em: number; pose: Pose2D; expressao: (typeof chaves)[number]["expressao"] }>>((feitos, c) => {
      const pose = SO_O_NOME.has(c.nome) && feitos.length ? feitos[feitos.length - 1].pose : poseDaChave(c);
      feitos.push({ em: c.quadro, pose, expressao: c.expressao });
      return feitos;
    }, []);
    // O fim: de pé, no gesto do fim (o palito só tem as poses de sempre)
    const gestoDoFim = doFim?.gestoDe[id];
    if (gestoDoFim)
      return [
        ...(lista.length ? lista.filter((m) => m.em < inicioDoFim) : [{ em: 0, pose: "normal" as Pose2D, expressao: "neutra" as const }]),
        { em: inicioDoFim, pose: "normal" as Pose2D, expressao: "feliz" as const },
        { em: inicioDoFim + gestoDoFim.atraso, pose: poseDoPalito(gestoDoFim.gesto) ?? "comemorando", expressao: "radiante" as const },
      ];
    return lista.length ? lista : [{ em: 0, pose: "normal", expressao: "neutra" }];
  };

  // Texto na cena: as placas do cenário. Cada uma entra no corte da cena dela e fica até o
  // lugar mudar; sem "onde", fica atrás e ao lado do foco da cena, virada para a frente
  const placasPorCena = useMemo(() => {
    const lista: Array<Array<{ placa: Placa; estilo: NonNullable<Placa["estilo"]>; posicao: [number, number, number]; giro: number; chave: string }>> = [];
    let atuais: (typeof lista)[number] = [];
    linha.forEach((t, n) => {
      if (n > 0 && plano.lugarDaCena(n) !== plano.lugarDaCena(n - 1)) atuais = [];
      (t.cena.rotulos ?? []).forEach((r, k) => {
        if (r.tipo !== "placa") return;
        let x: number;
        let z: number;
        if (r.onde) [x, z] = r.onde;
        else {
          const grupo = meioDoGrupo(t.cena.foco);
          const [fx, fz] = ids.includes(t.cena.foco) ? ondeNoChao(t.cena.foco, t.inicio) : grupo ? [grupo[0], grupo[2]] : [0, 2.5];
          // Bem atrás e ao lado: aparece no plano aberto e, no médio, não fica colada atrás da cabeça.
          // Na serra, do outro lado da estrada, encostada na mureta (o asfalto fica livre)
          const serra = resolver(plano.lugarDaCena(n)).base === "serra";
          x = fx + (r.lado === "direita" ? 1 : -1) * (serra ? 2.6 : 2.8);
          z = serra ? ESTRADA.z - ESTRADA.largura / 2 - 0.75 : fz - 3.6;
        }
        // De frente para onde a câmera costuma estar (na frente do palco), sem virar demais
        const giro = Math.max(-0.6, Math.min(0.6, Math.atan2(-x, 12 - z) * 0.7));
        const doLugar = resolver(plano.lugarDaCena(n));
        atuais = [...atuais, { placa: r, estilo: r.estilo ?? doLugar.extras.placa ?? estiloDaPlaca(doLugar.base), posicao: [x, 0, z], giro, chave: `placa-${n}-${k}` }];
      });
      lista.push(atuais);
    });
    return lista;
  }, [linha, plano, meioDoGrupo, ids, ondeNoChao, resolver]);
  // O alto da cabeça de cada um na tela, neste quadro (o nome de quem entra fica em cima dela)
  const cabecas: Record<string, { x: number; y: number } | null> = {};
  for (const p of props.personagens) {
    if (!aqui.has(p.id)) continue;
    const pes = pontoNoChao(p.id, frame);
    const daCriatura = criaturas.get(p.id);
    const r = pecas || daCriatura ? rostoDe(p.id, frame) : null;
    const alto: Ponto = r ? [r[0], r[1] + (daCriatura ? daCriatura.medidas.cabeca * 0.6 : 0.42), r[2]] : [pes[0], pes[1] + ALTURA_DO_BONECO, pes[2]];
    const naTelaAgora = projetar(camera, alto, width, height);
    cabecas[p.id] = naTelaAgora.naFrente ? { x: naTelaAgora.x, y: naTelaAgora.y } : null;
  }

  // A luz do céu: um feixe dourado que desce sobre o foco, dentro do mundo e logo atrás dele, para
  // não lavar o rosto (mundo3d/luz.tsx). Entra em 14 quadros, pulsa de leve e sai nos últimos 12
  // da cena (se a seguinte não tiver luz)
  const luzNoChao: Ponto | null = cena.luz ? (grupoAgora ? [grupoAgora[0], grupoAgora[1] - 1.3, grupoAgora[2]] : pontoNoChao(tomada.foco, frame)) : null;
  const desdeALuz = frame - agora.inicio;
  const forcaDaLuz =
    Math.min(1, Math.max(0, desdeALuz / 14)) *
    (linha[indiceDaCena + 1]?.cena.luz ? 1 : Math.min(1, Math.max(0, (agora.fim - frame) / 12))) *
    (0.9 + Math.sin(desdeALuz / 9) * 0.1) *
    (cena.luzForca ?? 1);

  return (
    <AbsoluteFill style={{ backgroundColor: "#9ED2F6" }}>
      <ThreeCanvas
        width={width}
        height={height}
        camera={camera}
        shadows
        gl={{ antialias: true }}
        onCreated={({ gl }) => {
          // Cores vivas e o branco sem estourar (o "filme" neutro do three)
          gl.toneMapping = THREE.NeutralToneMapping;
          gl.toneMappingExposure = 1.05;
        }}
        style={{ position: "absolute", inset: 0 }}
      >
        <Mundo
          balanco={balanco}
          queda={queda}
          ponte={temPonte}
          rio={temRio}
          tendas={temTendas}
          ambiente={ambiente}
          semente={semente % 1000}
          hora={lugarAgora.hora ?? props.cenario.hora}
          centro={noFim && doFim ? doFim.centro : tomada.centro}
          livre={livre}
          semGrama={semGrama}
          figurantes={figurantesAqui}
          clima={clima ?? undefined}
          paleta={lugarAgora.proprio ? paleta : undefined}
          lugar={lugarAgora.proprio ? lugarAgora : undefined}
          ocupados={ocupados}
          objetosProprios={proprios}
        />
        {luzNoChao && forcaDaLuz > 0 && <FeixeDoCeu camera={camera} chao={luzNoChao} forca={forcaDaLuz} largura={width} altura={height} />}
        {/* Os acontecimentos (chuva, fogo, explosão, água...): mundo3d/Eventos3D.tsx */}
        {clima && <Eventos3D eventos={eventos} clima={clima} camera={camera} quadro={frame} interior={Boolean(paleta.interior)} semente={semente % 1000} />}
        {/* A vida da rua: gente passando no fundo, o veículo e o gato (bonecos de peças) */}
        {pecas && figurantesAqui && <Figurantes ambiente={ambiente} semente={semente % 1000} rio={temRio} livre={livre} comMultidao={lugares.length > 0} />}
        {/* O letreiro do fim "placa": brota do chão atrás do elenco */}
        {fim === "placa" && doFim && props.ctaFinal && (
          <LetreiroDoFim3D
            chamada={props.ctaFinal}
            arroba={String((marca as { instagram?: string }).instagram ?? "").trim()}
            estilo={estiloDoLetreiro(resolver(lugarDaCena(linha.length - 1)).base)}
            destaque={cores.destaque}
            textoNoDestaque={cores.textoNoDestaque}
            logo={marca.logo}
            inicial={(marca.nome || "?").trim().charAt(0).toUpperCase()}
            posicao={[doFim.centro[0], 0, doFim.centro[1] - placaDoFim(doFim.largo).atras]}
            largura={placaDoFim(doFim.largo).largura}
            altura={placaDoFim(doFim.largo).altura}
            meio={placaDoFim(doFim.largo).meio}
            desde={desdeOFim}
          />
        )}
        {(placasPorCena[indiceDaCena] ?? []).map((p) => (
          <Placa3D key={p.chave} placa={p.placa} estilo={p.estilo} posicao={p.posicao} giro={p.giro} />
        ))}
        {objetosDaCena.map((o) => {
          const proprio = proprios.get(o.tipo);
          if (proprio) return <ObjetoDePecas3D key={o.chave} objeto={proprio} posicao={o.posicao} escala={o.escala} giro={o.lado === "esquerda" ? Math.PI : 0} />;
          if (!(OBJETOS as readonly string[]).includes(o.tipo)) return null;
          return <ObjetoDeCena key={o.chave} tipo={o.tipo as TipoDeObjeto} posicao={o.posicao} escala={o.escala} giro={o.lado === "esquerda" ? Math.PI : 0} />;
        })}
        {/* As criaturas que atuam (nos dois estilos): o objeto de peças com ator, no lugar do boneco */}
        {props.personagens.map((p, n) => {
          const c = criaturas.get(p.id);
          if (!c || !aqui.has(p.id)) return null;
          const fala = cena.quem === p.id && !naCapa;
          return (
            <Criatura3D
              key={p.id}
              objeto={c.objeto}
              medidas={c.medidas}
              posicao={pontoNoChao(p.id, frame)}
              giro={giroDaCriatura(p.id)}
              estado={estadoDaCriatura(p.id, p.id.length + n * 13)}
              palavras={fala ? agora.palavras : []}
              boca={fala ? agora.boca : undefined}
            />
          );
        })}
        {/* Bonecos de peças: todos em 3D, o elenco com as cores dele; a multidão e os figurantes, variados */}
        {pecas &&
          props.personagens.map((p, n) => {
            if (!aqui.has(p.id) || criaturas.has(p.id)) return null;
            const visual = p.visual ? (p.visual as unknown as Visual) : visualDeFigurante(p.id.length, p.veste);
            const { estado, corpo } = estadoDoAtor(p.id, p.id.length + n * 13);
            const traje = trajeDe({ semente: p.id.length, chapeu: p.chapeu, detalhes3d: p.detalhes3d }, visual);
            const numero = typeof p.figurino === "number" ? p.figurino : ((semente + n * 3) % 5) + 1;
            return (
              <BonecoDePecas
                key={p.id}
                visual={visual}
                traje={traje}
                variacao={variacaoDoFigurino(numero, visual, traje)}
                detalhes={p.detalhes3d}
                estado={estado}
                palavras={cena.quem === p.id ? agora.palavras : []}
                boca={cena.quem === p.id ? agora.boca : undefined}
                posicao={pontoNoChao(p.id, frame)}
                virar={corpo}
                espelhar={p.espelhar}
                semente={p.id.length + n * 13}
                testa={testaAgora(linha, p.id, frame)}
              />
            );
          })}
        {pecas &&
          multidao &&
          lugares.map((_, i) => {
            if (escondidos.has(i)) return null;
            const visual = visualDeFigurante(i + 3, multidao.veste);
            const traje = trajeDe({ semente: i + 3, chapeu: multidao.chapeu }, visual);
            return (
              <BonecoDePecas
                key={`multidao-${i}`}
                visual={visual}
                traje={traje}
                variacao={variacaoDoFigurino(((i * 7 + semente) % 5) + 1, visual, traje)}
                estado={estadoDaMultidao(i)}
                palavras={[]}
                posicao={pontoDaMultidao(i)}
                virar={((i * 37) % 9 - 4) * 0.05}
                espelhar={i % 2 === 1}
                semente={i + 3}
              />
            );
          })}
      </ThreeCanvas>
      {naTela.map(({ x, a, alturaPx }) => {
        // A figura vai da cabeça (y 136) aos pés (y 958) no desenho de 1000
        const altura = alturaPx / 0.822;
        const largura = altura * 0.6;
        const p = x.p;
        const fala = p && cena.quem === p.id ? agora.palavras : [];
        const boca = p && cena.quem === p.id ? agora.boca : undefined;
        const deFim = Boolean(p && noFim && doFim?.gestoDe[p.id]);
        const andando = p && !deFim ? posicaoNoQuadro(trilhas[p.id], frame).andando : 0;
        const deitado = p && !deFim ? posturaNoQuadro(trilhas[p.id].chaves, frame).postura.deitado : 0;
        const momentos = p ? momentosDoPalito(p.id) : momentosDoPalito("multidao");
        const naMaoAgora = p ? objetoNaMao(p.id) : null;
        // Na enchente, o palito (desenhado por cima do 3D) é cortado na linha da água
        const topo = a.y - altura * 0.958 - (andando > 0 ? Math.abs(Math.sin(frame / 4)) * altura * 0.03 * andando : 0);
        const pes = pesDe(x);
        const naAgua = clima && clima.agua > 0.035 && clima.agua > pes[1] && !deitado ? projetar(camera, [pes[0], clima.agua, pes[2]], width, height).y : null;
        return (
          <div
            key={x.id}
            style={{
              position: "absolute",
              left: a.x - largura / 2,
              top: topo,
              ...(naAgua !== null && { clipPath: `inset(0 0 ${Math.max(0, topo + altura - naAgua)}px 0)` }),
              // Caído: o desenho deita de lado, girando nos pés (acompanha a transição)
              ...(deitado > 0 && {
                transform: `rotate(${((p?.espelhar ?? false) ? -1 : 1) * 90 * deitado}deg)`,
                transformOrigin: `${largura / 2}px ${altura * 0.958}px`,
              }),
            }}
          >
            <TestaContexto.Provider value={p ? testaAgora(linha, p.id, frame) : null}>
              <ObjetoNaMaoContexto.Provider value={(naMaoAgora && naMaoAgora.escala > 0.5 && APOIO_2D[naMaoAgora.tipo]) || null}>
                <Palito
                  visual={visualDe(p ? p.roupa : (multidao?.roupa ?? "#4A4F57"))}
                  momentos={momentos}
                  palavras={fala}
                  boca={boca}
                  altura={altura}
                  espelhar={p ? p.espelhar : x.indice % 2 === 1}
                  semente={x.semente}
                  veste={p ? p.veste : multidao?.veste}
                  chapeu={p ? p.chapeu : multidao?.chapeu}
                />
              </ObjetoNaMaoContexto.Provider>
            </TestaContexto.Provider>
            {!(p ? p.naPonte : multidao?.naPonte) && naAgua === null && (
              <div style={{ position: "absolute", left: largura * 0.05, top: altura * 0.958 - largura * 0.3 }}>
                <Tufo largura={largura * 0.9} />
              </div>
            )}
          </div>
        );
      })}
      {/* O clarão do raio e da explosão e, no palito, a chuva na frente dele (mundo3d/CamadaDoClima.tsx) */}
      {clima && <CamadaDoClima clima={clima} palito={!pecas} quadro={frame} largura={width} altura={height} />}
      {/* A troca de lugar passa por um escurecer rápido (nunca um corte seco de mundo) */}
      {escuro > 0 && <AbsoluteFill style={{ backgroundColor: "#0B0910", opacity: Math.min(1, escuro * 1.15) }} />}
      {/* Ilustração da fala (27/11/2026): número, conta, gráfico, ícone etc. na palavra dita, por cima do mundo */}
      {!props.semLegenda &&
        frame < fimDasCenas &&
        linha.map((t, n) =>
          t.cena.ilustra?.length ? (
            <ObjetosProprios2dContexto.Provider key={`ilustra-${n}`} value={objetos2d}>
            <CamadaDaFala
              molde="mundo3d"
              ilustra={t.cena.ilustra}
              palavras={t.palavras}
              inicio={t.inicio}
              fim={t.fim}
              estilo={{ modelo: pecas ? "3d" : "palito", fundo: props.cenario.hora === "noite" ? "noite" : "claro" }}
              // A cena do começo divide o alto com o título e o balão da chamada (28/11/2026: o "10" cobria o balão)
              topo={t.inicio < 125 ? (props.ctaInicial ? 540 : 420) : undefined}
              faixas={faixasDaIlustracao(tomada.plano)}
            />
            </ObjetosProprios2dContexto.Provider>
          ) : null,
        )}
      {/* Texto na cena (28/11/2026): lugar e data, o nome de quem entra e o bilhete em close, na palavra exata */}
      {!props.semLegenda &&
        frame < fimDasCenas &&
        linha.map((t, n) =>
          t.cena.rotulos?.some((r) => r.tipo !== "placa") ? (
            <CamadaDosRotulos
              key={`rotulos-${n}`}
              rotulos={t.cena.rotulos}
              palavras={t.palavras}
              inicio={t.inicio}
              fim={t.fim}
              // O título do começo fica na tela até o quadro ~90
              naoAntesDe={90}
              cabecas={n === indiceDaCena ? cabecas : undefined}
              legenda={t.cena.plano === "close" ? 1420 : 1180}
              topoDaEtiqueta={130}
            />
          ) : null,
        )}
      {!props.semLegenda && frame < fimDasCenas && <Legenda paginas={paginas} destaque={cena.destaque} close={cena.plano === "close"} />}
      <Titulo
        texto={(naCapa && props.capa?.titulo) || props.titulo}
        destaque={(naCapa && props.capa?.destaque) || props.destaqueDoTitulo}
        fixo={naCapa}
        // A chamada inicial embaixo do título, na coluna dele (antes só o Conversa desenhava).
        // 12/12/2026: sai junto com o título (quadro ~70 a 90); aos 110 a câmera já fechou no rosto e o balão encolhia em cima da boca
        balao={props.ctaInicial && !naCapa ? <BalaoDeChamada texto={props.ctaInicial} jaNaTela noFluxo sai={70} /> : undefined}
      />
    </AbsoluteFill>
  );
};

/** O fim deste vídeo: o que o roteiro pediu ou o do título; sem ninguém na última cena, a pose vira grua */
export function fimDoMundo3D(props: Pick<Mundo3DProps, "fimDoVideo3d" | "titulo" | "personagens" | "cenas" | "ctaFinal" | "semLegenda" | "qr">): FimDo3D | null {
  if (!props.ctaFinal || props.semLegenda) return null;
  const fim = escolherFimDo3D({ pedido: props.fimDoVideo3d, titulo: props.titulo, comQr: Boolean(props.qr) });
  const ultima = props.cenas.length;
  const naUltima = props.personagens.filter((p) => !p.cenas?.length || p.cenas.includes(ultima));
  return fim === "pose" && !naUltima.length ? "grua" : fim;
}

/** Um objeto feito de peças na mão: a base dele na mão, do tamanho de verdade (até ~60 cm) */
const ObjetoProprioNaMao: React.FC<{ objeto: ObjetoDePecas }> = ({ objeto }) => {
  const m = medidasDoObjeto(objeto);
  const maior = Math.max(m.largura, m.altura, m.fundo);
  const escala = maior > 0.6 ? 0.6 / maior : 1;
  return (
    <group scale={escala} position={[0, -m.altura * escala * 0.35, 0]}>
      <ObjetoDePecas3D objeto={objeto} posicao={[-m.centro[0], -m.chao, -m.centro[2]]} semSombra />
    </group>
  );
};

export const Mundo3D: React.FC<Mundo3DProps> = (props) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const linha = useMemo(() => linhaDoTempo(props.cenas), [props.cenas]);
  // Os sons dos acontecimentos (a mesma conta da cena; só quando o roteiro tem eventos)
  const sonsDosAcontecimentos = useMemo(() => {
    if (!props.cenas.some((c) => c.eventos?.length)) return [];
    const { eventos } = filmarComEventos({
      personagens: props.personagens,
      multidao: props.multidao,
      objetos: props.objetos ?? [],
      tamanhos: Object.fromEntries((props.objetosProprios ?? []).map((o) => [o.id, medidasDoObjeto(o as ObjetoDePecas)])),
      criaturas: Object.fromEntries([...criaturasDoElenco(props.personagens, (props.objetosProprios ?? []) as ObjetoDePecas[])].map(([id, c]) => [id, c.medidas])),
      ambiente: props.cenario.ambiente,
      semente: props.cenario.semente ?? sementeDoTexto(props.titulo),
      linha,
      largura: width,
      altura: height,
    }, (l) => Boolean(resolverLugar(l, props.lugaresProprios ?? []).paleta.interior));
    return sonsDosEventos(eventos);
  }, [props.cenas, props.personagens, props.multidao, props.objetos, props.objetosProprios, props.lugaresProprios, props.cenario.ambiente, props.cenario.semente, props.titulo, linha, width, height]);
  const fimDasCenas = linha[linha.length - 1].fim;
  // A frase na luz (se tiver) vem antes do fim da marca; com a voz lendo a frase, dura o tempo dela
  const quadrosDaLuz = quadrosDoFinal(props.final);
  const inicioDoFim = fimDasCenas + quadrosDaLuz;
  const fim = fimDoMundo3D(props);
  // Cinema: o último plano congela, desfoca de leve e chega um pouco mais perto
  const congelar = fim === "cinema" && frame >= inicioDoFim;
  const t = interpolate(frame - inicioDoFim, [0, 30], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const aproxima = interpolate(frame - inicioDoFim, [0, MUNDO3D.cartao], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const qr = props.qr && textoDoQr(props.qr.texto) ? { texto: textoDoQr(props.qr.texto), legenda: props.qr.legenda } : null;
  // A frase na luz tem fundo escuro e cobre a tela inteira: no vídeo que acaba nela (sem o fim
  // da marca depois), o mundo 3D não é desenhado por baixo (08/12/2026: cada quadro 3D custa
  // caro no render, e com a voz lendo a frase o fim ficou mais longo)
  const soALuz = Boolean(props.final) && !(fim && props.ctaFinal) && frame >= fimDasCenas;
  return (
    <AbsoluteFill style={{ backgroundColor: "#0B0910" }}>
      {!soALuz && (
        <AbsoluteFill style={congelar ? { filter: `blur(${(5 * t).toFixed(2)}px) saturate(${1 - 0.3 * t})`, transform: `scale(${1.02 + 0.05 * aproxima})` } : undefined}>
          <Freeze frame={Math.max(0, fimDasCenas - 1)} active={congelar}>
            <CenaDoMundo3D {...props} fim={fim} inicioDoFim={inicioDoFim} />
          </Freeze>
        </AbsoluteFill>
      )}
      {/* A voz de cada cena, a música baixinho e os sons do mundo */}
      {linha.map((t2, i) => (
        <Sequence key={i} from={t2.inicio} durationInFrames={t2.fim - t2.inicio} layout="none" name={`Cena ${i + 1}`}>
          {t2.cena.narracao && <Audio src={staticFile(t2.cena.narracao.audio)} />}
          {t2.cena.sons.flatMap((som, k) =>
            Array.from({ length: som.repetir }, (_, n) => <Som key={`${k}-${n}`} tipo={som.tipo} em={Math.round(som.em * FPS) + n * SONS[som.tipo].quadros} />),
          )}
          {t2.queda !== undefined && <Som tipo="estalo" em={t2.queda - t2.inicio - 2} />}
        </Sequence>
      ))}
      {props.musica && <Audio src={staticFile(props.musica)} volume={() => props.volumeMusica} />}
      {/* Um impacto grave no gancho e um whoosh baixinho em cada troca de cena (09/12/2026) */}
      <Som tipo="impacto" em={1} volume={0.28} />
      {linha.map((t2, i) => (i > 0 ? <Som key={`w${i}`} tipo="whoosh" em={t2.inicio - 8} volume={0.22} /> : null))}
      {sonsDosAcontecimentos.map((s, k) => (
        <Som key={`ev${k}`} tipo={s.tipo} em={s.em} volume={s.volume} />
      ))}
      {/* O versículo (ou a lição) na luz, antes do fim da marca */}
      {props.final && (
        <Sequence from={fimDasCenas} durationInFrames={quadrosDaLuz} name="Frase na luz">
          <FraseNaLuz frase={props.final.frase} linha={props.final.linha} gancho={props.final.gancho} ganchoEm={quadroDoGancho(props.final)} botao={props.final.botao ?? props.botaoFinal} />
          <VozDoFinal narracao={props.final.narracao} />
        </Sequence>
      )}
      {/* O fim da marca, dentro da cena (grua, placa, cinema ou pose: ver mundo3d/fim.ts) */}
      {fim && props.ctaFinal && (
        <Sequence from={inicioDoFim} layout="none" name={`Fim: ${fim}`}>
          <TextoDoFim3D fim={fim} chamada={props.ctaFinal} botao={props.botaoFinal} qr={qr} />
        </Sequence>
      )}
    </AbsoluteFill>
  );
};

export const mundo3dExemplo: Mundo3DProps = {
  titulo: "Por que soldados param de marchar na ponte?",
  destaqueDoTitulo: "marchar",
  personagens: [
    {
      id: "capitao",
      roupa: "#2B2340",
      veste: "#B23A3A",
      chapeu: "capacete",
      onde: [-1.4, 2.6],
      naPonte: false,
      espelhar: false,
    },
  ],
  multidao: {
    quantos: 15,
    roupa: "#3A3F47",
    veste: "#C0392B",
    chapeu: "capacete",
    naPonte: true,
    marchando: true,
  },
  cenas: [
    {
      fala: "Em 1831, na Inglaterra, uma tropa inteira atravessou esta ponte marchando.",
      plano: "aberto",
      foco: "ponte",
      destaque: ["1831", "marchando"],
      balanco: 0,
      sons: [{ tipo: "passos", em: 0, repetir: 3 }],
    },
    {
      fala: "Todos pisavam juntos, no mesmo ritmo.",
      plano: "medio",
      foco: "multidao",
      destaque: ["juntos", "ritmo"],
      multidao: { pose: "normal", expressao: "neutra" },
      balanco: 0.25,
      sons: [{ tipo: "passos", em: 0, repetir: 2 }],
    },
    {
      fala: "A ponte começou a balançar cada vez mais... e desabou.",
      plano: "de-baixo",
      foco: "multidao",
      destaque: ["balançar", "desabou"],
      multidao: { pose: "cabeca", expressao: "medo" },
      balanco: 1,
      queda: "desabou",
      sons: [{ tipo: "rangido", em: 0.2, repetir: 2 }],
    },
    {
      fala: "Desde então a ordem é: na ponte, cada um no seu passo!",
      quem: "capitao",
      plano: "close",
      foco: "capitao",
      destaque: ["passo"],
      estados: { capitao: { pose: "explicando", expressao: "brava" } },
      balanco: 0,
      sons: [],
    },
  ],
  voz: "pm_alex",
  vozes: { capitao: { voz: "pm_santa" } },
  velocidade: 1,
  musica: "musica/calma-drama.mp3",
  volumeMusica: 0.12,
  bonecos: "palito",
  cenario: { ambiente: "campo", ponte: true, tendas: true, hora: "dia" },
  ctaFinal: "Siga para mais histórias que mudaram o mundo",
  botaoFinal: "Siga o canal 👆",
  semLegenda: false,
};

export const QUADROS_POR_SEGUNDO = FPS;
