// Conferência automática de um episódio animado (molde Conversa, Mundo3D ou Silhueta) ou
// de um vídeo do Canal dark (molde Documentario), antes de
// renderizar. Confere o que é regra fixa e não depende de gosto: tamanhos,
// CTAs, @ e texto de exemplo, movimento dos personagens, capa e post. Não
// gasta nada do Claude e não se distrai. O gosto (graça, ritmo, beleza) fica
// com a agente crítica, que assiste ao vídeo pronto.
//
// Cada problema diz quem corrige. Sai com erro (código 1) se houver algum ERRO.
//
// Uso: npm run conferir -- conteudo/<arquivo>.json
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { cenariosFaltando } from "./cenarios-do-roteiro.ts";
import { validarRoteiro } from "./validar-roteiro.mts";
import { linhasDoRegistro, repeticoesDoTrecho, trechosDoTexto } from "./trechos-biblicos.ts";
import {
  CONVERSA,
  duracaoDoMolde,
  estimarPalavras,
  falaDoNarrador,
  FPS,
  quadrosDaCenaSilhueta,
  quadrosDaFala,
  quadrosDaFalaConversa,
  quadrosDasCenasDoDocumentario,
  quadrosDoFinal,
} from "../src/moldes/tempos.ts";
import { trechosLongos } from "./imagem-na-tela.ts";
import { VOZES, VOZES_DO_ELENCO } from "../src/componentes/personagens/vozes.ts";
import { avisoDeDuracao, corteDaDuracao, minutosDoCanal } from "./duracao-do-canal.ts";
import { palavrasDificeis, pronunciasDoVideo } from "./voz/pronuncias.ts";
import { graficoSchema, ICONES, TIPOS_DE_GRAFICO } from "../src/moldes/documentario/infografico/schema.ts";
import { normalizarPalavra } from "../src/moldes/documentario/infografico/numeros.ts";
import { ACOES, MAOS_OCUPADAS, MINIMO_NO_CENARIO, normalizar, POSES_DO_ROTEIRO, trocasDeCenario } from "../src/moldes/conversa/regras2d.ts";
import { corpoSemBracos } from "../src/componentes/personagens/semMangas.ts";
import { conferirIlustra } from "../src/componentes/ilustracao/tempo.ts";
import type { CenaDoPlano } from "../src/moldes/mundo3d/plano.ts";
import { ID_DO_OBJETO_2D, ilustraSchema, OBJETOS_DA_FALA } from "../src/componentes/ilustracao/schema.ts";
import { avisosDoObjeto2d, metadeNaTela, objeto2dSchema, objetosPedidos2d, vaiNaMao, type Objeto2D } from "../src/componentes/objetos/objeto2d.ts";
import { OBJETOS } from "../src/moldes/mundo3d/nomes-dos-objetos.ts";
import { medidasDoObjeto, objetoDePecasSchema, type ObjetoDePecas } from "../src/moldes/mundo3d/pecas.ts";
import { criaturasDoElenco, IGNORADAS_PELA_CRIATURA } from "../src/moldes/mundo3d/criatura.ts";
import { rotulosSchema } from "../src/componentes/rotulos/schema.ts";
import { conferirRotulos } from "../src/componentes/rotulos/tempo.ts";
import { acharPalavra, palavrasEstimadas } from "../src/componentes/ilustracao/tempo.ts";
import { LIMITES_DA_SILHUETA, silhuetaSchema, type CenarioDaSilhueta } from "../src/moldes/silhueta/schema.ts";
import {
  avisosDoElemento,
  defDoElemento,
  eDoKit,
  elementoDaSilhuetaSchema,
  LIMITES_DO_ELEMENTO,
  posicoesDosElementos,
  type CamadaDoElemento,
  type ElementoDaSilhueta,
  type ElementoPosto,
} from "../src/moldes/silhueta/elementos.ts";
import { COMPOSICOES, composicaoDaCena } from "../src/moldes/silhueta/composicoes.ts";
import { EXPRESSOES, expressaoDoRoteiro } from "../src/componentes/personagens/expressoes.ts";
import { COM_ONDE, eventoSchema, LIMITES_DOS_EVENTOS, SO_AO_AR_LIVRE, type Evento, type TipoDeEvento } from "../src/moldes/mundo3d/eventos.ts";
import { AMBIENTES } from "../src/moldes/mundo3d/ambientes.ts";
import { avisosDoLugar, lugarProprioSchema, resolverLugar, type LugarProprio } from "../src/moldes/mundo3d/lugares.ts";

const arquivo = process.argv.slice(2).find((arg) => !arg.startsWith("--"));
if (!arquivo || !existsSync(arquivo)) {
  console.error("Uso: npm run conferir -- conteudo/<arquivo>.json");
  process.exit(1);
}

type Estado = { pose?: string; expressao?: string };
type Cena = { quem?: string; fala?: string; estados?: Record<string, Estado>; meio?: Record<string, Estado>; narracao?: unknown } & Record<string, unknown>;
type Peca = {
  molde?: string;
  titulo?: string;
  cenas?: Cena[];
  elenco?: Array<{ id: string; tipo?: string }>;
  ctaInicial?: string;
  ctaFinal?: string;
  botaoFinal?: string;
  capa?: { titulo?: string; destaque?: string } & Record<string, unknown>;
  post?: { titulo?: string; legenda?: string };
};

const peca = JSON.parse(readFileSync(arquivo, "utf8")) as Peca;
const erros: string[] = [];
const avisos: string[] = [];
const erro = (quem: string, texto: string) => erros.push(`${quem}: ${texto}`);
const aviso = (quem: string, texto: string) => avisos.push(`${quem}: ${texto}`);
// O schema do molde (o mesmo do Remotion), campo por campo: pose, ação, plano, tamanho de texto e
// campo faltando em QUALQUER lugar do roteiro, não só nos que este arquivo confere à mão (28/12/2026)
{
  const { molde: _molde, capa: _capa, post: _post, ...doMolde } = peca as Record<string, unknown>;
  const doSchema = await validarRoteiro(String(peca.molde ?? ""), doMolde);
  for (const problema of doSchema ?? []) erro(peca.molde === "Documentario" ? "roteirista-narrado" : "roteirista", `formato: ${problema}`);
}
// Ilustração da fala (27/11/2026): a palavra de cada item tem de estar na fala
const conferirIlustracoes = (lista: ReadonlyArray<{ fala?: string; ilustra?: unknown }>) =>
  lista.forEach((c, i) => {
    const formato = ilustraSchema.safeParse(c.ilustra);
    if (!formato.success) {
      for (const q of formato.error.issues.slice(0, 3)) erro("roteirista", `cena ${i + 1}: ilustra.${q.path.join(".")}: ${q.message.slice(0, 160)}`);
      return;
    }
    for (const problema of conferirIlustra(c.ilustra as Parameters<typeof conferirIlustra>[0], c.fala ?? "")) aviso("roteirista", `cena ${i + 1}: ${problema}`);
  });

// Objetos 2D criados pela equipe (09/12/2026, src/componentes/objetos/objeto2d.ts): no Conversa
// (na mão, ao lado e no selo) e no selo da ilustração do Mundo3D. O formato e o que falta são da
// modeladora: ela cria, em vez de a equipe trocar a história ou tirar o objeto.
function conferirObjetos2d(doc: Record<string, unknown>, cenas: ReadonlyArray<Record<string, unknown>>): Map<string, Objeto2D> {
  const proprios = new Map<string, Objeto2D>();
  const lista = doc.objetosProprios2d;
  if (lista === undefined) {
    // segue: sem o campo, só confere o que falta
  } else if (!Array.isArray(lista)) {
    erro("modeladora", "objetosProprios2d tem de ser uma lista (o npm run objetos preenche)");
    return proprios;
  } else if (lista.length > 16) erro("modeladora", `${lista.length} objetos 2D criados (até 16 num vídeo)`);
  const quebrados = new Set<string>();
  (Array.isArray(lista) ? lista : []).forEach((bruto, i) => {
    const lido = objeto2dSchema.safeParse(bruto);
    const id = typeof (bruto as { id?: unknown })?.id === "string" ? (bruto as { id: string }).id : `#${i}`;
    if (!lido.success) {
      quebrados.add(id);
      erro("modeladora", `objetosProprios2d[${i}] (${id}): ${lido.error.issues.slice(0, 3).map((x) => `${x.path.join(".") || "(objeto)"}: ${x.message}`).join("; ")}`);
      return;
    }
    if (proprios.has(lido.data.id)) erro("modeladora", `objetosProprios2d: "${lido.data.id}" aparece duas vezes`);
    proprios.set(lido.data.id, lido.data);
    for (const a of avisosDoObjeto2d(lido.data)) aviso("modeladora", `objeto 2D ${lido.data.id}: ${a}`);
  });
  const faltam = objetosPedidos2d({ cenas: cenas as Parameters<typeof objetosPedidos2d>[0]["cenas"] }).filter((id) => !proprios.has(id) && !quebrados.has(id));
  if (faltam.length)
    erro(
      "modeladora",
      `objeto 2D que ainda não existe: ${faltam.join(", ")}. Rode npm run objetos -- ${arquivo} (traz da biblioteca do Postaí); o que faltar, a modeladora cria (especie objeto2d)`,
    );
  return proprios;
}

// Texto na cena (28/11/2026): o formato dos rótulos e a palavra de cada um na fala
const conferirTextoNaCena = (lista: ReadonlyArray<{ fala?: string; rotulos?: unknown; ilustra?: unknown[] }>, molde: "Mundo3D" | "Conversa", ids: Iterable<string>) =>
  lista.forEach((c, i) => {
    if (c.rotulos === undefined) return;
    const formato = rotulosSchema.safeParse(c.rotulos);
    if (!formato.success) {
      for (const q of formato.error.issues.slice(0, 3)) erro("roteirista", `cena ${i + 1}: rotulos.${q.path.join(".")}: ${q.message.slice(0, 160)}`);
      return;
    }
    for (const problema of conferirRotulos(formato.data, c.fala ?? "", { ids, molde, comIlustracao: Boolean(c.ilustra?.length) })) aviso("roteirista", `cena ${i + 1}: ${problema}`);
  });

// Letras como a pessoa vê (um emoji simples conta como um)
const tamanho = (texto = "") => Array.from(texto).length;
const palavras = (texto = "") => texto.trim().split(/\s+/).filter(Boolean).length;

// Texto sem cara de IA (canais/VOZ.md, 23/11/2026): frase longa demais e os
// vícios mais comuns viram aviso; a crítica decide se reescreve.
const VICIOS_DE_IA: Array<[RegExp, string]> = [
  [/\bneste v[ií]deo\b|\bin this video\b|\ben este v[ií]deo\b/i, '"neste vídeo"'],
  [/voc[eê] j[aá] se perguntou|have you ever wondered|alguna vez te has preguntado/i, '"você já se perguntou"'],
  [/voc[eê] n[aã]o vai acreditar|you won'?t believe|no vas a creer/i, '"você não vai acreditar"'],
  [/fique at[eé] o final|stay until the end|qu[eé]date hasta el final/i, '"fique até o final"'],
  [/\bmas n[aã]o [eé] s[oó] isso\b|\bbut that'?s not all\b|\bpero eso no es todo\b/i, '"mas não é só isso"'],
  [/\bjornada\b|\bjourney\b|\bmergulh(ar|amos|e)\b|\bdelve\b|\btape[cç]aria\b|\btapestry\b|\bfascinante\b|\bdesvendar\b/i, "palavra gasta (jornada, mergulhar, fascinante, desvendar)"],
  [/[eé] importante lembrar|vale destacar|vale ressaltar|it'?s important to note/i, '"é importante lembrar"'],
];
function conferirVoz(quem: string, onde: string, fala = "") {
  for (const frase of fala.split(/(?<=[.!?…])\s+/)) {
    const n = palavras(frase);
    if (n > 25) aviso(quem, `${onde}: frase com ${n} palavras ("${frase.slice(0, 50)}…"): quebre em duas (canais/VOZ.md)`);
  }
  for (const [padrao, nome] of VICIOS_DE_IA) if (padrao.test(fala)) aviso(quem, `${onde}: ${nome} soa como texto de IA (canais/VOZ.md)`);
  const travessoes = (fala.match(/—/g) ?? []).length;
  if (travessoes >= 2) aviso(quem, `${onde}: ${travessoes} travessões (—) na mesma fala soam como IA`);
}

// O começo do vídeo curto (31/12/2026): na retenção de 25 a 28/12 de todos os
// canais, quem sai, sai na 2ª e na 3ª frase (segundos 4 a 8), e as que mais
// derrubaram foram as que ANUNCIAM ("Vou fazer uma conta de exemplo": -51% em
// 3 s; "Já vou mostrar quais"), as que DEPENDEM ("Depende do desconto") e as que
// só repetem o problema com mais drama. Viram erro para a roteirista reescrever.
const ANUNCIOS_NO_COMECO: Array<[RegExp, string]> = [
  [/\b(vou|vamos|deixa eu|deixe-me)\s+(te\s+|lhe\s+)?(fazer|mostrar|explicar|contar|ver|entender|falar|dar)\b|\bj[aá] vou\b|\bjá te (mostro|conto|explico)\b|\bagora (vou|vamos)\b|\blet me\b|\blet'?s (see|look|talk)\b|\bI'?ll (show|explain)\b|\bvoy a (mostrar|explicar|hacer|contar)\b|\bvamos a ver\b/i, "anuncia o que vem (\"vou mostrar\", \"já vou\", \"vamos ver\")"],
  [/^\s*depende\b|\bdepende d[eoa]s?\b|\bit depends\b|\bdepende de\b/i, "começa com \"depende\""],
  [/\bprimeiro,? (o que|vamos|entenda|é preciso entender)\b|\bantes de (tudo|mais nada)\b|\bpra (começar|entender)\b|\bpara (começar|entender)\b/i, "prepara em vez de entregar (\"primeiro, o que…\", \"pra entender\")"],
];
/**
 * A 2ª e a 3ª frase do vídeo curto (depois do gancho): nada de anúncio, de
 * "depende" nem de preparação. Elas entregam o primeiro pedaço da resposta
 * (canais/GANCHOS.md, 2b).
 */
function conferirComeco(quem: string, falas: Array<string | undefined>) {
  const frases = falas
    .filter((f): f is string => Boolean(f?.trim()))
    .join(" ")
    .split(/(?<=[.!?…])\s+/)
    .filter((f) => f.trim());
  frases.slice(1, 3).forEach((frase, i) => {
    // Citação (versículo, fala de alguém) fica como está
    if (/[:"“”«»]/.test(frase)) return;
    for (const [padrao, nome] of ANUNCIOS_NO_COMECO)
      if (padrao.test(frase))
        erro(quem, `${i + 2}ª frase do vídeo ("${frase.slice(0, 60)}"): ${nome}. É nos segundos 4 a 8 que mais gente sai: troque pelo primeiro pedaço da resposta (canais/GANCHOS.md, 2b)`);
  });
}

/** Como o dono escolheu terminar o vídeo (public/marca/fim.json): "luz" é a frase na luz */
function fimDoDono(): string | undefined {
  try {
    return existsSync("public/marca/fim.json") ? (JSON.parse(readFileSync("public/marca/fim.json", "utf8")) as { fim?: string }).fim : undefined;
  } catch {
    return undefined;
  }
}

// Trecho da Bíblia repetido (28/12/2026): nos canais cujo registro cita trechos ("Gênesis 16:13"),
// o "trecho" do roteiro (ou o versículo do fim) é comparado com tudo o que já saiu ou está na fila
// (o registro anota cada vídeo quando ele é feito). Vale para todos os moldes: roda no resultado().
// Ver ferramentas/trechos-biblicos.ts
function conferirTrechoDaBiblia() {
  const i = process.argv.indexOf("--canal");
  const comRegistro = existsSync("canais") ? readdirSync("canais").filter((p) => existsSync(`canais/${p}/episodios.md`)) : [];
  const pasta = i > 0 && process.argv[i + 1] ? process.argv[i + 1] : comRegistro.length === 1 ? `canais/${comRegistro[0]}` : "";
  const registro = pasta && existsSync(`${pasta}/episodios.md`) ? readFileSync(`${pasta}/episodios.md`, "utf8") : "";
  if (trechosDoTexto(registro).length < 3) return;
  const p = peca as { trecho?: unknown; ctaInicial?: string; final?: { linha?: string }; formato?: string };
  const temTrecho = typeof p.trecho === "string" && trechosDoTexto(p.trecho).length > 0;
  const doRoteiro = trechosDoTexto(temTrecho ? (p.trecho as string) : (p.final?.linha ?? ""));
  const ehDica = /^\s*dica\b/i.test(p.ctaInicial ?? "") || /dica/i.test(p.formato ?? "");
  if (!temTrecho)
    aviso("roteirista", 'ponha no topo do roteiro o trecho que o vídeo conta, ex.: "trecho": "Gênesis 19:17–22" (o conferir compara com o registro para não repetir história)');
  for (const r of repeticoesDoTrecho(doRoteiro, ehDica, linhasDoRegistro(registro))) (r.grave ? erro : aviso)("roteirista", r.texto);
}

function resultado(): never {
  conferirTrechoDaBiblia();
  // Palavra estrangeira ou difícil sem "pronuncia" (26/11/2026: "splagchnizomai" saiu
  // entrecortado num vídeo postado; a conferência da voz não pega palavra estrangeira)
  {
    const doCanal = existsSync(".postai-idioma") ? readFileSync(".postai-idioma", "utf8").trim() : "";
    const idioma = String((peca as Record<string, unknown>).idioma ?? (doCanal || "pt"));
    const final = (peca as { final?: { frase?: string; gancho?: string } }).final;
    const falas = [...((peca.cenas ?? []) as Array<{ fala?: string }>).map((c) => c.fala ?? ""), final?.frase ?? "", final?.gancho ?? ""].filter(Boolean);
    const dificeis = palavrasDificeis(falas, pronunciasDoVideo((peca as Record<string, unknown>).pronuncia as Record<string, string> | undefined, idioma), idioma);
    if (dificeis.length)
      aviso("roteirista", `a voz pode ler errado: ${dificeis.join(", ")}. Ponha em "pronuncia" como se lê (ex.: "splagchnizomai": "splanknízomai") ou troque por português`);
  }
  // A frase na luz sem a voz, com as cenas já narradas: o vídeo acabaria em silêncio na luz
  // (desde 08/12/2026 o narrar lê a frase quando o vídeo acaba na luz)
  {
    const p = peca as { molde?: string; cenas?: Array<{ narracao?: unknown }>; final?: { frase?: string; gancho?: string; narracao?: unknown } };
    const cenasDoVideo = p.cenas ?? [];
    if (["Conversa", "Mundo3D", "Silhueta"].includes(p.molde ?? "") && fimDoDono() === "luz" && p.final) {
      if (!p.final.narracao && cenasDoVideo.length > 0 && cenasDoVideo.every((c) => c.narracao))
        aviso("producao", "a frase do fim está sem voz (o vídeo acabaria em silêncio na luz): rode o narrar de novo, ele só narra o que falta");
      const palavrasDoFim = (p.final.frase ?? "").split(/\s+/).filter(Boolean).length;
      if (palavrasDoFim > 25) aviso("roteirista", `a frase do fim tem ${palavrasDoFim} palavras: o narrador lê a frase e o fim fica longo; deixe em até umas 25`);
      const palavrasDoGancho = (p.final.gancho ?? "").split(/\s+/).filter(Boolean).length;
      if (palavrasDoGancho > 15) aviso("roteirista", `o gancho do fim tem ${palavrasDoGancho} palavras: deixe em até umas 15 (uns 4 s), ele vem depois da frase`);
    }
  }
  for (const texto of avisos) console.log(`AVISO  ${texto}`);
  for (const texto of erros) console.log(`ERRO   ${texto}`);
  if (erros.length) {
    console.log(`\n${erros.length} erro(s). Mande cada um para quem está antes dos dois-pontos e rode de novo.`);
    process.exit(1);
  }
  console.log(`\nConferência automática: tudo certo${avisos.length ? ` (${avisos.length} aviso(s))` : ""}.`);
  process.exit(0);
}

/**
 * Os campos do modelo Quadro de evidências (todos opcionais: nos outros modelos o
 * molde não os usa). Confere o formato, para o render não parar no meio.
 */
function conferirQuadroDeEvidencias(doc: Record<string, unknown>, cenas: Record<string, unknown>[]) {
  const modelo = (doc.estilo as { modelo?: string } | undefined)?.modelo;
  const quadro = modelo === "evidencias";
  const INSERTS = ["mapa", "intertitulo", "acao"];
  const SILHUETAS = ["pessoa", "soldado", "cavalo", "navio", "carro", "canhao"];
  if (doc.tese !== undefined && (typeof doc.tese !== "string" || !doc.tese.trim() || tamanho(doc.tese) > 90))
    erro("roteirista-narrado", "tese: a pergunta central do vídeo, em texto de até 90 caracteres");
  let inserts = 0;
  let carimbos = 0;
  cenas.forEach((c, i) => {
    const n = i + 1;
    if (c.ligar !== undefined) {
      const lista = Array.isArray(c.ligar) ? c.ligar : [c.ligar];
      const ok = lista.length >= 1 && lista.length <= 4 && lista.every((x) => Number.isInteger(x) && (x as number) >= 1 && (x as number) < n);
      if (!ok) erro("roteirista-narrado", `cena ${n}: ligar precisa ser o número de uma cena ANTERIOR (1 a ${n - 1}) ou uma lista de até 4, ex.: 3 ou [3, 7]`);
    }
    if (c.carimbo !== undefined) {
      carimbos++;
      if (typeof c.carimbo !== "string" || !c.carimbo.trim() || tamanho(c.carimbo) > 16) erro("roteirista-narrado", `cena ${n}: carimbo é uma palavra curta, até 16 letras (ex.: "ULTRASSECRETO")`);
    }
    if (c.ano !== undefined && (typeof c.ano !== "string" || !c.ano.trim() || tamanho(c.ano) > 12))
      erro("roteirista-narrado", `cena ${n}: ano é texto curto, até 12 caracteres (ex.: "1807" ou "30 d.C.")`);
    if (c.insert !== undefined) {
      inserts++;
      if (typeof c.insert !== "string" || !INSERTS.includes(c.insert)) erro("roteirista-narrado", `cena ${n}: insert "${String(c.insert)}" não existe (mapa, intertitulo ou acao)`);
      else if (c.insert === "mapa" && !Array.isArray(c.rota)) erro("roteirista-narrado", `cena ${n}: insert mapa precisa da rota (os pontos do caminho)`);
      else if (c.insert === "intertitulo" && !c.texto) aviso("roteirista-narrado", `cena ${n}: intertitulo sem texto: sai a 1ª frase da fala (melhor pôr um texto curto)`);
    } else if (Array.isArray(c.rota)) inserts++;
    if (c.silhuetas !== undefined) {
      const lista = c.silhuetas;
      if (!Array.isArray(lista) || !lista.length || lista.length > 4 || !lista.every((x) => typeof x === "string" && SILHUETAS.includes(x)))
        erro("roteirista-narrado", `cena ${n}: silhuetas é uma lista de 1 a 4 entre ${SILHUETAS.join(", ")}`);
      else if (c.insert !== "acao") aviso("roteirista-narrado", `cena ${n}: silhuetas só aparecem com "insert": "acao"`);
    }
    if (c.detalhe !== undefined) {
      const d = c.detalhe;
      if (!(Array.isArray(d) && d.length === 2 && d.every((x) => typeof x === "number" && x >= 0 && x <= 100))) erro("pesquisadora-de-imagens", `cena ${n}: detalhe é [x, y] em % da imagem (0 a 100)`);
    }
    if (c.palavra !== undefined && (typeof c.palavra !== "string" || tamanho(c.palavra) > 24)) erro("roteirista-narrado", `cena ${n}: palavra com até 24 letras`);
  });
  if (!quadro) return;
  if (!doc.tese) aviso("roteirista-narrado", "Quadro de evidências sem tese: o cartão da pergunta central não aparece no meio do quadro");
  if (inserts > Math.ceil(cenas.length / 8)) aviso("roteirista-narrado", `${inserts} trechos de cinema mudo (insert ou rota): o ideal é no máximo 1 a cada 8 cenas`);
  if (carimbos > Math.ceil(cenas.length / 8)) aviso("roteirista-narrado", `${carimbos} carimbos: o ideal é 1 a cada 8 ou 10 cenas (o vermelho só no que importa)`);
}

/**
 * O campo `grafico` do modelo Infográfico animado: o formato (o mesmo schema do
 * molde), a fonte de todo dado real, números de verdade (não texto), o `em` que
 * existe na fala e o que cada tipo precisa. Os números e as contas em si a
 * checadora confere (refazendo a conta).
 */
/** O modelo visual: o da peça ou, sem ele, o do canal dark (o renderizar usa o mesmo). */
function modeloDoVideo(doc: Record<string, unknown>): string | undefined {
  const daPeca = (doc.estilo as { modelo?: string } | undefined)?.modelo;
  if (daPeca) return daPeca;
  try {
    const arq = "canais/dark/estilo-narrado.json";
    return existsSync(arq) ? (JSON.parse(readFileSync(arq, "utf8")) as { modelo?: string }).modelo : undefined;
  } catch {
    return undefined;
  }
}

function conferirInfografico(doc: Record<string, unknown>, cenas: Record<string, unknown>[]) {
  const modelo = modeloDoVideo(doc);
  const info = modelo === "infografico";
  const fundo = (doc.estilo as { fundo?: unknown } | undefined)?.fundo;
  if (fundo !== undefined && fundo !== "escuro" && fundo !== "claro") erro("roteirista-narrado", 'estilo.fundo é "escuro" ou "claro"');
  let comGrafico = 0;
  cenas.forEach((c, i) => {
    const n = i + 1;
    if (c.icone !== undefined && typeof c.icone === "string" && !(ICONES as readonly string[]).includes(c.icone))
      erro("roteirista-narrado", `cena ${n}: icone "${c.icone}" não existe (veja a lista em canais/NARRADO.md)`);
    if (c.grafico === undefined) {
      if (info && !c.foto && !c.video && !c.palavra && !c.icone) aviso("roteirista-narrado", `cena ${n}: sem gráfico, foto, palavra nem ícone: a tela fica só com um ícone genérico`);
      return;
    }
    comGrafico++;
    if (!info) aviso("roteirista-narrado", `cena ${n}: "grafico" só aparece no modelo infografico (este vídeo é ${modelo ?? "classico"})`);
    const g = c.grafico as Record<string, unknown>;
    const tipo = g && typeof g === "object" ? g.tipo : undefined;
    if (typeof tipo !== "string" || !(TIPOS_DE_GRAFICO as readonly string[]).includes(tipo)) {
      erro("roteirista-narrado", `cena ${n}: grafico.tipo "${String(tipo)}" não existe (${TIPOS_DE_GRAFICO.join(", ")})`);
      return;
    }
    const lido = graficoSchema.safeParse(g);
    if (!lido.success) {
      for (const problema of lido.error.issues.slice(0, 6)) {
        const campo = ["grafico", ...problema.path.map(String)].join(".");
        const recebido = problema.path.reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k as string] : undefined), g);
        const dica =
          problema.code === "invalid_type" && typeof recebido === "string" && /valor|^y$|total|marcados|^de$/.test(String(problema.path[problema.path.length - 1]))
            ? ` (número sem aspas e com ponto decimal: 35949.64, não "${recebido}")`
            : problema.code === "invalid_type" && recebido === undefined
              ? " (falta o campo)"
              : problema.code === "unrecognized_keys"
                ? ` (campo que o ${tipo} não tem)`
                : "";
        erro("roteirista-narrado", `cena ${n}: ${campo}: ${problema.message}${dica}`);
      }
      return;
    }
    const gr = lido.data;
    // Todo dado real tem fonte; a conta (cálculo) só recebe aviso
    if (!gr.fonte?.trim()) {
      if (gr.tipo === "conta") aviso("roteirista-narrado", `cena ${n}: conta sem fonte: ponha "Exemplo de cálculo" ou de onde vem a taxa`);
      else erro("roteirista-narrado", `cena ${n}: gráfico ${gr.tipo} sem fonte (ex.: "IBGE, 2025", "Banco Central"; numa simulação, "Exemplo de cálculo")`);
    }
    // A palavra que dispara a animação precisa estar na fala
    if (gr.em) {
      const alvo = gr.em.split(/\s+/).map(normalizarPalavra).filter(Boolean);
      const fala = String(c.fala ?? "").split(/\s+/).map(normalizarPalavra).filter(Boolean);
      const achou = alvo.length > 0 && fala.some((_, k) => alvo.every((a, j) => fala[k + j] === a || (j === alvo.length - 1 && (fala[k + j] ?? "").startsWith(a))));
      if (!achou) aviso("roteirista-narrado", `cena ${n}: grafico.em "${gr.em}" não está na fala: a animação começa no início da cena`);
    }
    if (gr.tipo === "unidades" && gr.marcados > gr.total) erro("roteirista-narrado", `cena ${n}: unidades com marcados (${gr.marcados}) maior que o total (${gr.total})`);
    if (gr.tipo === "unidades" && ![10, 20, 50, 100].includes(gr.total)) aviso("roteirista-narrado", `cena ${n}: unidades com total ${gr.total}: 10, 20, 50 ou 100 formam a grade mais bonita`);
    if (gr.tipo === "linha" && gr.destaque && !gr.pontos.some((p) => String(p.x) === String(gr.destaque?.x)))
      erro("roteirista-narrado", `cena ${n}: linha.destaque.x "${gr.destaque.x}" não é o x de nenhum ponto`);
    if (gr.tipo === "linha") {
      const xs = gr.pontos.map((p) => p.x);
      if (xs.some((x) => typeof x === "number") && xs.some((x) => typeof x === "string"))
        aviso("roteirista-narrado", `cena ${n}: linha com x em número e em texto misturados: use todos iguais (2015 ou "jan")`);
      if (xs.every((x) => typeof x === "number") && xs.some((x, k) => k > 0 && (x as number) <= (xs[k - 1] as number)))
        erro("roteirista-narrado", `cena ${n}: os pontos da linha precisam estar em ordem crescente de x`);
    }
    if (gr.tipo === "pizza" && gr.partes.reduce((a, p) => a + p.valor, 0) <= 0) erro("roteirista-narrado", `cena ${n}: pizza com as partes somando zero`);
    if (gr.tipo === "pizza" && (gr.unidade ?? "%").trim() === "%") {
      const soma = gr.partes.reduce((a, p) => a + p.valor, 0);
      if (Math.abs(soma - 100) > 1.5) aviso("roteirista-narrado", `cena ${n}: pizza em % somando ${soma}: o gráfico mostra cada parte como fatia do total (confira se falta uma parte, "Outros")`);
    }
    if (gr.tipo === "comparacao" && gr.a.valor === gr.b.valor) aviso("roteirista-narrado", `cena ${n}: comparação com os dois valores iguais`);
    if ((gr.tipo === "barras" || gr.tipo === "escala") && gr.itens.filter((x) => x.destaque).length > 1)
      aviso("roteirista-narrado", `cena ${n}: ${gr.tipo} com mais de um destaque: só o dado que importa sai na cor de destaque`);
  });
  if (info && cenas.length && comGrafico < cenas.length / 2)
    aviso("roteirista-narrado", `infográfico com gráfico em só ${comGrafico} de ${cenas.length} cenas: o ideal é em pelo menos metade (cena sem gráfico vira foto num cartão ou ícone com palavra)`);
}

// ---- Documentario (Canal dark): a forma, por código. Os fatos ficam com a checadora ----
if (peca.molde === "Documentario") {
  type CenaLonga = { fala?: string; foto?: string; video?: string; busca?: string; capitulo?: string; texto?: string; narracao?: { duracaoSeg?: number } };
  const doc = peca as unknown as {
    cenas?: CenaLonga[];
    encerramento?: string;
    capa?: {
      titulo?: string;
      destaque?: string;
      foto?: string;
      modelo?: string;
      foto2?: string;
      rotulos?: unknown;
      selo?: string;
      marca?: { x?: unknown; y?: unknown };
    };
    post?: { titulo?: string; legenda?: string };
  };
  const longas = doc.cenas ?? [];
  const infografico = modeloDoVideo(peca as Record<string, unknown>) === "infografico";
  // A duração do canal vem do canal-postai.md ("Uns N minutos de fala")
  const minutos = minutosDoCanal(process.argv.slice(2)) ?? 10;
  const total = longas.reduce((soma, c) => soma + palavras(c.fala), 0);
  // A voz fala uns 185 palavras por minuto, contando as pausas entre as cenas
  // (medido em 22/11/2026; com 140, o roteiro saía 30% curto e voltava depois da narração)
  const alvo = minutos * 185;
  const narrado = longas.every((c) => c.narracao?.duracaoSeg);
  // Cena sem voz vai muda para o vídeo. Parte narrada e parte não = algo gravou o
  // roteiro por cima da narração; com --com-voz (antes da prévia e do render),
  // nenhuma cena pode estar sem voz. O narrar reaproveita as cenas já narradas.
  const semVoz = longas.map((c, i) => (c.narracao?.duracaoSeg ? 0 : i + 1)).filter(Boolean);
  const exigirVoz = process.argv.includes("--com-voz");
  if (semVoz.length && (exigirVoz || semVoz.length < longas.length)) {
    erro("producao", `${semVoz.length} cena(s) sem voz (${semVoz.slice(0, 8).join(", ")}${semVoz.length > 8 ? "…" : ""}): rode o narrar de novo, ele só narra as que faltam`);
  }
  // Duas cenas no mesmo áudio = uma fala tocando no lugar da outra (o defeito de
  // 22/11/2026, quando cenas entravam no meio do roteiro)
  const porAudio = new Map<string, number[]>();
  longas.forEach((c, i) => {
    const audio = (c.narracao as { audio?: string } | undefined)?.audio;
    if (audio) porAudio.set(audio, [...(porAudio.get(audio) ?? []), i + 1]);
  });
  for (const cenas of porAudio.values())
    if (cenas.length > 1) erro("producao", `as cenas ${cenas.join(", ")} usam o mesmo áudio: rode npm run narrar -- <arquivo> --refazer`);
  if (narrado) {
    const seg = longas.reduce((soma, c) => soma + Number(c.narracao?.duracaoSeg ?? 0), 0);
    if (Math.abs(seg - minutos * 60) > minutos * 60 * 0.2)
      erro("roteirista-narrado", `${(seg / 60).toFixed(1)} min de fala; o canal pede uns ${minutos} (corte ou acrescente cenas)`);
  } else if (Math.abs(total - alvo) > alvo * 0.2) {
    erro("roteirista-narrado", `${total} palavras; o canal pede uns ${minutos} min (cerca de ${alvo} palavras, com até 20% de diferença)`);
  }
  // A duração do VÍDEO (cada cena ganha uns 0,7 s de respiro, e há o cartão final),
  // não só a das falas: passa de 120% do alvo, avisa antes do render
  {
    const falas = longas.reduce((soma, c) => soma + (c.narracao?.duracaoSeg ? Number(c.narracao.duracaoSeg) : quadrosDaFala({ fala: c.fala }) / FPS), 0);
    const video = duracaoDoMolde("Documentario", doc as unknown as Record<string, unknown>) / FPS;
    // Acima de 130% trava (o aviso sozinho deixou sair um vídeo com 137%); de 120% a 130%, avisa
    const corte = corteDaDuracao({ segundosDoVideo: video, segundosDeFala: falas, palavras: total, cenas: longas.length, minutos });
    const longo = avisoDeDuracao(video, falas, minutos);
    if (corte) erro("roteirista-narrado", corte);
    else if (longo) aviso("roteirista-narrado", longo);
  }
  const capitulos = longas.filter((c) => c.capitulo);
  if (!longas[0]?.capitulo) erro("roteirista-narrado", "a cena 1 precisa abrir um capítulo (vira o 00:00 da descrição)");
  // Até 12 (11/12/2026): lista "Top 10" pede um cartão para cada item, mais a abertura e o fechamento
  if (capitulos.length < 4 || capitulos.length > 12) erro("roteirista-narrado", `${capitulos.length} capítulos (de 4 a 12)`);
  let desdeOTexto = 99;
  longas.forEach((c, i) => {
    const n = i + 1;
    if (!c.fala?.trim()) erro("roteirista-narrado", `cena ${n}: sem fala`);
    conferirVoz("roteirista-narrado", `cena ${n}`, c.fala);
    const frases = (c.fala ?? "").split(/[.!?…]+/).filter((f) => f.trim()).length;
    if (frases > 3) aviso("roteirista-narrado", `cena ${n}: ${frases} frases (o ideal é de 1 a 3)`);
    if (c.capitulo && tamanho(c.capitulo) > 40) erro("roteirista-narrado", `cena ${n}: capítulo com ${tamanho(c.capitulo)} caracteres (até 40)`);
    if (c.texto) {
      if (tamanho(c.texto) > 40) erro("roteirista-narrado", `cena ${n}: texto na tela com ${tamanho(c.texto)} caracteres (até 40)`);
      if (desdeOTexto < 5 && !infografico) aviso("roteirista-narrado", `cena ${n}: texto na tela a menos de 5 cenas do anterior`);
      desdeOTexto = 0;
    } else desdeOTexto++;
    // No Infográfico a cena pode ser só o gráfico (ou o ícone com a palavra): não precisa de imagem
    const doInfo = infografico && Boolean((c as Record<string, unknown>).grafico || (c as Record<string, unknown>).icone || (c as Record<string, unknown>).palavra);
    if (!c.foto && !c.video && !c.busca && !doInfo) erro("roteirista-narrado", `cena ${n}: sem busca de imagem${infografico ? " nem gráfico" : ""}`);
    if (c.foto && !existsSync(`public/${c.foto}`)) erro("pesquisadora-de-imagens", `cena ${n}: a imagem ${c.foto} não existe em public/`);
    if (c.video && !existsSync(`public/${c.video}`)) erro("pesquisadora-de-imagens", `cena ${n}: o vídeo ${c.video} não existe em public/`);
    // "lugares" são os nomes dos pontos da rota: sem a rota (o mapa animado), o molde não
    // mostra nada e o campo sumia sem aviso (09/12/2026: cena 48 do Baruque, foto que não era mapa)
    const { lugares, rota } = c as { lugares?: unknown; rota?: unknown };
    if (Array.isArray(lugares) && lugares.some((l) => typeof l === "string" && l.trim())) {
      if (!Array.isArray(rota)) {
        if (c.foto || c.video)
          erro(
            "pesquisadora-de-imagens",
            `cena ${n}: tem "lugares" sem "rota": os nomes só aparecem no mapa animado (a rota marcada na foto de um mapa). Ache um mapa com todos os lugares e marque a rota, ou tire "lugares" e use a cena como foto comum`,
          );
      } else if (lugares.length > rota.length)
        aviso("pesquisadora-de-imagens", `cena ${n}: ${lugares.length} lugares e ${rota.length} pontos na rota: os nomes a mais não aparecem`);
    }
  });
  // Cena sem imagem continua a imagem da anterior (o molde faz): o vídeo não para por
  // falta de foto. Só barra sem imagem na 1ª cena ou com mais de 2/3 das cenas sem imagem.
  const temImagem = (c: (typeof longas)[number]) =>
    Boolean(c.foto || c.video || (infografico && ((c as Record<string, unknown>).grafico || (c as Record<string, unknown>).icone || (c as Record<string, unknown>).palavra)));
  const semFoto = longas.filter((c) => !temImagem(c)).length;
  if (longas[0] && !temImagem(longas[0])) erro("pesquisadora-de-imagens", "a cena 1 precisa de foto ou vídeo (as cenas sem imagem continuam a anterior)");
  else if (semFoto > (longas.length * 2) / 3)
    erro("pesquisadora-de-imagens", `${semFoto} de ${longas.length} cenas sem imagem: é imagem de menos (tente termos mais gerais ou outra fonte)`);
  else if (semFoto) aviso("pesquisadora-de-imagens", `${semFoto} cena(s) sem imagem: continuam a imagem anterior (não pare o vídeo por isso)`);
  // Quanto tempo a mesma imagem fica SEGUIDA na tela, somando as cenas sem foto e a mesma
  // foto em cenas seguidas (antes só as sem foto: 09/12/2026, cidade.jpg nas cenas 15 a 18
  // do Baruque, uns 35 s, passou sem aviso). O ideal é até uns 30 s
  {
    const quadros = quadrosDasCenasDoDocumentario(
      longas.map((c) => ({ fala: c.fala, capitulo: c.capitulo, narracao: c.narracao?.duracaoSeg ? { duracaoSeg: c.narracao.duracaoSeg } : undefined })),
    );
    const longos = trechosLongos(
      longas.map((c, i) => ({ foto: c.foto, video: c.video, propria: !c.foto && !c.video && temImagem(c), quadros: quadros[i] })),
      FPS,
    );
    for (const t of longos.slice(0, 5))
      aviso(
        "pesquisadora-de-imagens",
        `${t.imagem} fica ${Math.round(t.segundos)} s seguidos na tela (${t.de === t.ate ? `cena ${t.de}` : `cenas ${t.de} a ${t.ate}`}): o ideal é até uns 30 s; ponha outra imagem em alguma dessas cenas, mas não pare o vídeo por isso`,
      );
    if (longos.length > 5) aviso("pesquisadora-de-imagens", `e mais ${longos.length - 5} trecho(s) com a mesma imagem por mais de 30 s seguidos`);
  }
  const usos = new Map<string, number>();
  for (const c of longas) if (c.foto) usos.set(c.foto, (usos.get(c.foto) ?? 0) + 1);
  for (const [foto, vezes] of usos) if (vezes > 3) erro("pesquisadora-de-imagens", `${foto} aparece em ${vezes} cenas (no máximo 3)`);
  // Contando as cenas sem foto, que continuam a imagem anterior: a mesma imagem fica em
  // mais cenas do que parece (23/11/2026: a moeda de Alexandre ficou em 4 cenas sem aviso)
  const naTela = new Map<string, number>();
  let ultima: string | undefined;
  for (const c of longas) {
    if (c.foto) ultima = c.foto;
    // No Infográfico, a cena com gráfico (ou ícone) não continua a foto anterior
    else if (infografico && temImagem(c)) ultima = undefined;
    if (ultima) naTela.set(ultima, (naTela.get(ultima) ?? 0) + 1);
  }
  for (const [foto, vezes] of naTela)
    if (vezes > 3 && (usos.get(foto) ?? 0) <= 3)
      aviso("pesquisadora-de-imagens", `${foto} fica na tela em ${vezes} cenas, contando as sem foto que continuam ela: ponha imagem em algumas dessas cenas`);
  if (!doc.encerramento) aviso("roteirista-narrado", "sem encerramento: o vídeo acaba na última cena");
  else if (tamanho(doc.encerramento) > 50) erro("roteirista-narrado", `encerramento com ${tamanho(doc.encerramento)} caracteres (até 50)`);
  // "Já Caiu? a ficha?" (07/12/2026): o nome do canal colado numa frase deixa uma pergunta no meio, seguida de minúscula
  else if (/[?!]\s+\p{Ll}/u.test(doc.encerramento))
    erro("roteirista-narrado", `encerramento "${doc.encerramento}": depois de ? ou ! a frase recomeça com maiúscula. Não cole o nome do canal noutra frase (ex.: "Já Caiu? a ficha?"): escreva uma frase só`);
  if (!doc.capa?.titulo) erro("roteirista-narrado", "falta capa.titulo");
  else {
    if (palavras(doc.capa.titulo) > 4) erro("roteirista-narrado", `capa.titulo com ${palavras(doc.capa.titulo)} palavras (até 4, letra grande na capa)`);
    if (doc.capa.destaque && !doc.capa.titulo.toLowerCase().includes(doc.capa.destaque.toLowerCase()))
      erro("roteirista-narrado", `capa.destaque "${doc.capa.destaque}" não está no título da capa`);
  }
  if (!doc.capa?.foto) erro("pesquisadora-de-imagens", "falta capa.foto");
  else if (!existsSync(`public/${doc.capa.foto}`)) erro("pesquisadora-de-imagens", `a capa.foto ${doc.capa.foto} não existe em public/`);
  // Os modelos de capa: o que cada um precisa (antes, o erro só aparecia no fim do render, depois do vídeo inteiro)
  const modelo = doc.capa?.modelo;
  if (modelo && !["classico", "circulo", "seta", "zoom", "dois-lados", "selo", "cinema", "mapa"].includes(modelo))
    erro("pesquisadora-de-imagens", `capa.modelo "${modelo}" não existe (classico, circulo, seta, zoom, dois-lados, selo, cinema ou mapa)`);
  // Cinema: a foto é o retrato de IA feito para a capa (npm run buscar-fotos -- --capa), não uma pintura
  if (modelo === "cinema" && doc.capa?.foto && !/capa/i.test(doc.capa.foto))
    aviso("pesquisadora-de-imagens", 'capa.modelo cinema pede o retrato feito para a capa: npm run buscar-fotos -- --pasta <pasta> --capa --rosto <lado> capa="<descrição em inglês>" (ver "Capa" no canais/NARRADO.md)');
  if (modelo === "dois-lados") {
    if (!doc.capa?.foto2) erro("pesquisadora-de-imagens", "capa.modelo dois-lados precisa da capa.foto2");
    else if (!existsSync(`public/${doc.capa.foto2}`)) erro("pesquisadora-de-imagens", `a capa.foto2 ${doc.capa.foto2} não existe em public/`);
    const rotulos = doc.capa?.rotulos;
    if (rotulos !== undefined && !(Array.isArray(rotulos) && rotulos.length === 2 && rotulos.every((r) => typeof r === "string" && r.length <= 14)))
      erro("pesquisadora-de-imagens", 'capa.rotulos: dois textos de até 14 letras, ex.: ["1957", "HOJE"]');
  }
  if ((modelo === "circulo" || modelo === "seta" || modelo === "zoom" || modelo === "mapa") && !(typeof doc.capa?.marca?.x === "number" && typeof doc.capa?.marca?.y === "number"))
    erro("pesquisadora-de-imagens", `capa.modelo ${modelo} precisa da capa.marca { x, y } (em % da capa): confira com npm run renderizar -- <roteiro> --capa`);
  if (modelo === "selo" && !doc.capa?.selo) erro("pesquisadora-de-imagens", 'capa.modelo selo precisa do capa.selo (ex.: "PROIBIDO")');
  if (!doc.post?.titulo || !doc.post.legenda) erro("roteirista-narrado", "falta post.titulo ou post.legenda");
  else {
    if (tamanho(doc.post.titulo) > 100) erro("roteirista-narrado", `post.titulo com ${tamanho(doc.post.titulo)} caracteres (até 100)`);
    if (tamanho(doc.post.legenda) > 1800) erro("roteirista-narrado", `post.legenda com ${tamanho(doc.post.legenda)} caracteres (até 1.800: os capítulos entram depois)`);
  }
  // Foto do Unsplash (e a capa): o crédito na legenda do post é obrigatório (o buscar-fotos anota no CREDITOS.md)
  const usadas = new Set([...usos.keys(), ...(doc.capa?.foto ? [doc.capa.foto] : []), ...(doc.capa?.foto2 ? [doc.capa.foto2] : [])]);
  for (const pasta of new Set([...usadas].map((f) => f.split("/").slice(0, -1).join("/")))) {
    const caminho = `public/${pasta}/CREDITOS.md`;
    if (!existsSync(caminho)) continue;
    for (const linha of readFileSync(caminho, "utf8").split("\n")) {
      const colunas = linha.split("|").map((c) => c.trim());
      // | arquivo | fonte | original | id | crédito |
      if (colunas[2] !== "unsplash" || !usadas.has(`${pasta}/${colunas[1]}`)) continue;
      const autor = (colunas[5] ?? "").replace(/^Foto de /, "").replace(/ no Unsplash$/, "");
      if (autor && !(doc.post?.legenda ?? "").includes(autor))
        erro("roteirista-narrado", `falta o crédito do Unsplash na legenda do post: "${colunas[5]}" (foto ${colunas[1]})`);
    }
  }
  conferirQuadroDeEvidencias(peca as Record<string, unknown>, longas as unknown as Record<string, unknown>[]);
  conferirInfografico(peca as Record<string, unknown>, longas as unknown as Record<string, unknown>[]);
  const textoTodo = JSON.stringify({ ...doc, cenas: longas.map(({ narracao: _n, ...resto }) => resto) });
  if (/sua ?marca|@suamarca|lorem ipsum/i.test(textoTodo)) erro("roteirista-narrado", 'texto de exemplo ("Sua Marca") no roteiro');
  console.log(`Documentario: ${longas.length} cenas, ${total} palavras (alvo ~${alvo}), ${capitulos.length} capítulos, ${usos.size} imagens.`);
  resultado();
}

// ---- Mundo3D (bonecos de peças num mundo 3D): a forma, por código ----
// 27/11/2026: as ações na palavra (acoes), o lugar por cena (lugar), quem está em
// cada cena (personagens[].cenas), o ritmo (nada parado mais de ~4 s) e as
// combinações que davam defeito na tela (objeto na mão com as duas mãos ocupadas,
// plano "ombro" sem ninguém, troca de lugar rápida demais).
if (peca.molde === "Mundo3D") {
  type Acao3D = { quem?: string; em?: string | number; acao?: string; ate?: [number, number]; para?: string; objeto?: string; expressao?: string };
  type Cena3D = {
    fala?: string;
    quem?: string;
    plano?: string;
    foco?: string;
    lugar?: string;
    estados?: Record<string, { pose?: string; expressao?: string; ate?: [number, number] }>;
    mudancas?: Array<{ em?: number; quem?: string; pose?: string; expressao?: string }>;
    multidao?: { expressao?: string };
    acoes?: Acao3D[];
    camera?: { cortar?: boolean };
    narracao?: { duracaoSeg?: number; legendas?: Array<{ texto: string }> };
    queda?: string;
    eventos?: unknown;
  };
  const m = peca as unknown as {
    titulo?: string;
    bonecos?: string;
    personagens?: Array<{ id: string; visual?: unknown; onde?: [number, number]; cenas?: number[]; figurino?: number; criatura?: string; escala?: number; espelhar?: boolean }>;
    vozes?: Record<string, unknown>;
    multidao?: unknown;
    cenas?: Cena3D[];
    capa?: { estados?: Record<string, { pose?: string; expressao?: string }> };
    objetos?: Array<{ tipo: string; perto?: string; naMao?: boolean; cenas?: number[]; onde?: [number, number]; lado?: string; escala?: number }>;
    objetosProprios?: unknown[];
    lugaresProprios?: unknown[];
    ctaFinal?: string;
    botaoFinal?: string;
    fimDoVideo3d?: string;
    qr?: unknown;
    cenario?: { ponte?: boolean; ambiente?: string; rio?: boolean };
    post?: { titulo?: string; legenda?: string };
  };
  const cenas = m.cenas ?? [];
  const pecas = m.bonecos === "pecas";
  const ids = new Set((m.personagens ?? []).map((p) => p.id));
  const PLANOS = ["aberto", "medio-aberto", "medio", "close", "de-baixo", "por-cima", "ombro", "detalhe"];
  // As poses de estados e mudancas (as mesmas do POSES do src/moldes/Mundo3D.tsx); as ações vão além
  const POSES_3D = ["normal", "cintura", "celular", "celular-baixo", "cabeca", "explicando", "comemorando", "pensando", "sentado", "apontando", "caido", "abraco"];
  const ACOES = [
    ...POSES_3D,
    "andar", "correr", "virar", "olhar", "olhar-cima", "olhar-baixo", "ajoelhar", "orar", "ajoelhar-orando", "levantar-bracos", "chorar", "acenar",
    "entregar", "abracar", "sentar", "levantar", "cair", "assustar", "cruzar-bracos", "mostrar", "apontar", "comemorar", "pensar", "explicar",
    // As da criatura que atua (09/12/2026); pular e tremer valem também para o boneco
    "pular", "tremer", "girar", "rugir",
  ];
  // Poses que usam as duas mãos: o objeto da mão é guardado enquanto durar (some da tela)
  const DUAS_MAOS = new Set(["cabeca", "chorar", "orar", "ajoelhar-orando", "abraco", "abracar", "cruzar-bracos", "comemorando", "comemorar", "levantar-bracos"]);
  const ambiente = m.cenario?.ambiente ?? "campo";
  // Os lugares criados (09/12/2026): o formato e o que falta são da modeladora
  const lugaresProprios: LugarProprio[] = [];
  for (const [i, bruto] of (m.lugaresProprios ?? []).entries()) {
    const lido = lugarProprioSchema.safeParse(bruto);
    if (!lido.success) {
      erro("modeladora", `lugaresProprios[${i}]: ${lido.error.issues.slice(0, 3).map((x) => `${x.path.join(".")}: ${x.message}`).join("; ")}`);
      continue;
    }
    lugaresProprios.push(lido.data);
  }
  if ((m.lugaresProprios ?? []).length > 4) erro("modeladora", `${(m.lugaresProprios ?? []).length} lugares criados (até 4 num vídeo)`);
  const ehLugar = (id: string) => (AMBIENTES as readonly string[]).includes(id) || lugaresProprios.some((l) => l.id === id);
  const lugarDe = (id: string) => resolverLugar(id, lugaresProprios);
  const faltamLugares = [...new Set([ambiente, ...cenas.map((c) => c.lugar ?? "")].filter((id) => id && !ehLugar(id)))];
  if (faltamLugares.length)
    erro(
      "modeladora",
      `lugar que ainda não existe: ${faltamLugares.join(", ")} (o kit tem ${AMBIENTES.join(", ")}). Rode npm run objetos -- <roteiro> (traz da biblioteca do Postaí); o que faltar, a modeladora cria (espécie lugar)`,
    );
  // A ponte é do campo (e do lugar criado de base campo que manteve o rio)
  const temPonte = m.cenario?.ponte ?? (lugarDe(ambiente).base === "campo" && Boolean(lugarDe(ambiente).paleta.rio));
  const semCores = pecas ? (m.personagens ?? []).filter((p) => !p.visual && !p.criatura).map((p) => p.id) : [];
  if (semCores.length) aviso("roteirista", `sem as cores do elenco: ${semCores.join(", ")} (rode npm run elenco -- <arquivo> --canal canais/<canal>; fora do elenco, tudo bem)`);
  if (cenas.length < 3) erro("roteirista", `só ${cenas.length} cena(s): um vídeo pede de 5 a 12`);
  if (cenas.length > 14) erro("roteirista", `${cenas.length} cenas: no máximo 14 (o vídeo passa de 1 minuto)`);
  if (tamanho(m.titulo) > 60) erro("roteirista", `título com ${tamanho(m.titulo)} letras (até 60, cabe em 4 linhas)`);
  // O molde só aceita isto: antes o erro aparecia no render, com a voz já pronta (02/12 e 06/12/2026)
  const elenco3d = m.personagens ?? [];
  if (elenco3d.length > 4)
    erro("roteirista", `${elenco3d.length} personagens: o Mundo 3D aceita até 4 (${elenco3d.map((p) => p.id).join(", ")}); quem sobra vira "multidao" ou sai da história`);
  // A pose da capa (capa.estados) também só aceita as poses de estados: era o que parava o render (26/12/2026)
  for (const [quem, e] of Object.entries(m.capa?.estados ?? {})) {
    if (e?.pose && !POSES_3D.includes(e.pose))
      erro("roteirista", `capa.estados.${quem}.pose "${e.pose}" não existe (vale só ${POSES_3D.join(", ")}; o resto é ação, em acoes)`);
    if (e?.expressao && !expressaoDoRoteiro(e.expressao)) erro("roteirista", `capa.estados.${quem}: expressão "${e.expressao}" não existe (vale ${EXPRESSOES.join(", ")})`);
  }
  cenas.forEach((c, i) => {
    for (const [quem, e] of Object.entries(c.estados ?? {}))
      if (e?.pose && !POSES_3D.includes(e.pose))
        erro("roteirista", `cena ${i + 1}: estados.${quem}.pose "${e.pose}" não existe (em estados vale só ${POSES_3D.join(", ")}; o resto é ação, em acoes)`);
    for (const mu of c.mudancas ?? [])
      if (mu.pose && !POSES_3D.includes(mu.pose))
        erro("roteirista", `cena ${i + 1}: mudancas pose "${mu.pose}" não existe (vale só ${POSES_3D.join(", ")}; o resto é ação, em acoes)`);
    // A expressão sem desenho nem parecida ("triste" vira preocupada) quebrava no render (09/12/2026)
    const expressoes: Array<[string, string | undefined]> = [
      ...Object.entries(c.estados ?? {}).map(([quem, e]): [string, string | undefined] => [`estados.${quem}`, e?.expressao]),
      ...(c.mudancas ?? []).map((mu): [string, string | undefined] => ["mudancas", mu.expressao]),
      ...(c.acoes ?? []).map((a): [string, string | undefined] => ["acoes", a.expressao]),
      ["multidao", c.multidao?.expressao],
    ];
    for (const [onde, expressao] of expressoes)
      if (expressao && !expressaoDoRoteiro(expressao)) erro("roteirista", `cena ${i + 1}: ${onde}: expressão "${expressao}" não existe (vale ${EXPRESSOES.join(", ")})`);
  });
  const presente = (id: string, n: number) => {
    const p = (m.personagens ?? []).find((x) => x.id === id);
    return !!p && (!p.cenas?.length || p.cenas.includes(n));
  };
  for (const p of m.personagens ?? []) {
    if (p.figurino !== undefined && !(Number.isInteger(p.figurino) && p.figurino >= 1 && p.figurino <= 5)) erro("roteirista", `${p.id}: figurino ${p.figurino} (use de 1 a 5)`);
    for (const q of m.personagens ?? [])
      if (p.id < q.id && !p.criatura && !q.criatura && p.onde && q.onde && Math.hypot(p.onde[0] - q.onde[0], p.onde[1] - q.onde[1]) < 1.2)
        aviso("diretora-de-arte", `${p.id} e ${q.id} começam a menos de 1,2 m um do outro: os braços se cruzam (afaste o "onde")`);
  }
  const limpa = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const segundosDe = (c: Cena3D) => c.narracao?.duracaoSeg ?? palavras(c.fala) / 2.6;
  let lugar = ambiente;
  let desdeATroca = 0;
  let trocas = 0;
  // Quem está com objeto na mão em cada cena (pelo "perto" e pelas cenas do objeto)
  // (segue o "entregar": depois da cena da entrega, o objeto é de quem recebeu)
  const donoNaCena = (o: { tipo: string; perto?: string }, n: number) => {
    let dono = o.perto;
    cenas.forEach((c, i) => {
      if (i + 1 >= n) return;
      for (const a of c.acoes ?? []) if (a.acao === "entregar" && a.quem === dono && a.para && (!a.objeto || a.objeto === o.tipo)) dono = a.para;
    });
    return dono;
  };
  const objetoNaMao = (id: string, n: number) =>
    (m.objetos ?? []).some((o) => o.naMao && donoNaCena(o, n) === id && (!o.cenas?.length || (n >= Math.min(...o.cenas) && n <= Math.max(...o.cenas))));
  // Os objetos (09/12/2026): do kit ou próprios (objetosProprios, feitos pela modeladora ou
  // trazidos da biblioteca do Postaí pelo npm run objetos). O que não existe vira erro da
  // modeladora: ela cria, em vez de a equipe trocar a história ou anotar um limite
  const proprios = new Map<string, ObjetoDePecas>();
  for (const [i, bruto] of (m.objetosProprios ?? []).entries()) {
    const lido = objetoDePecasSchema.safeParse(bruto);
    if (!lido.success) {
      erro("modeladora", `objetosProprios[${i}]: ${lido.error.issues.slice(0, 3).map((x) => `${x.path.join(".")}: ${x.message}`).join("; ")}`);
      continue;
    }
    if ((OBJETOS as readonly string[]).includes(lido.data.id)) erro("modeladora", `objetosProprios: "${lido.data.id}" já é um objeto do kit (use outro id)`);
    proprios.set(lido.data.id, lido.data);
  }
  const faltam = [...new Set((m.objetos ?? []).map((o) => o.tipo).filter((t) => !(OBJETOS as readonly string[]).includes(t) && !proprios.has(t)))];
  // O que os lugares criados espalham: do kit, dos objetos do lugar ou de objetosProprios
  for (const l of lugaresProprios) {
    const doLugar = new Set((l.objetos ?? []).map((o) => o.id));
    const naoTem = [...new Set([...(l.espalhar ?? []), ...(l.fixos ?? [])].map((e) => e.tipo))].filter((t) => !(OBJETOS as readonly string[]).includes(t) && !doLugar.has(t) && !proprios.has(t));
    if (naoTem.length)
      erro("modeladora", `lugar ${l.id}: espalha ${naoTem.join(", ")}, que não existe${naoTem.length > 1 ? "m" : ""} no roteiro. Rode npm run objetos -- <roteiro>; o que faltar, a modeladora cria (espécie objeto)`);
    for (const a of avisosDoLugar(l, proprios.keys())) if (!/não existe/.test(a)) aviso("modeladora", `lugar ${l.id}: ${a}`);
  }
  if (faltam.length)
    erro(
      "modeladora",
      `objeto${faltam.length > 1 ? "s" : ""} que ainda não existe${faltam.length > 1 ? "m" : ""}: ${faltam.join(", ")}. Rode npm run objetos -- <roteiro> (traz da biblioteca do Postaí); o que faltar, a modeladora cria`,
    );
  for (const o of m.objetos ?? []) {
    const p = proprios.get(o.tipo);
    if (o.naMao && p && !p.naMao) erro("diretora-de-arte", `objeto ${o.tipo}: naMao, mas o objeto próprio não é de mão (naMao dele está desligado)`);
    if (o.naMao && o.perto && (m.personagens ?? []).some((q) => q.id === o.perto && q.criatura))
      erro("diretora-de-arte", `objeto ${o.tipo}: naMao perto de ${o.perto}, que é uma criatura (ela não segura nada): tire o naMao ou ponha perto de um boneco`);
  }
  // As criaturas que atuam (09/12/2026): o personagem com "criatura" é um objeto próprio com
  // "ator" (cabeça, boca, pernas...). O que falta é da modeladora; o que fica feio, da diretora
  const criaturas = criaturasDoElenco(m.personagens ?? [], proprios.values());
  const raioDe = (id: string) => criaturas.get(id)?.medidas.raio ?? 0.35;
  for (const p of m.personagens ?? []) {
    if (p.escala !== undefined && !p.criatura) aviso("roteirista", `${p.id}: "escala" só vale para criatura (é ignorada)`);
    if (!p.criatura) continue;
    const o = proprios.get(p.criatura);
    if (!o) {
      erro("modeladora", `${p.id}: a criatura "${p.criatura}" ainda não existe. Rode npm run objetos -- <roteiro> (traz da biblioteca do Postaí); o que faltar, a modeladora cria COM "ator" (veja Criatura que atua)`);
      continue;
    }
    if (!o.ator) {
      erro("modeladora", `${p.id}: o objeto "${p.criatura}" não tem "ator" (sem ele a criatura não anda, não fala nem olha): ponha o ator (cabeca, boca, olhos, pernas...)`);
      continue;
    }
    if ((m.objetos ?? []).some((ob) => ob.tipo === p.criatura))
      erro("roteirista", `${p.id}: a criatura "${p.criatura}" também está em "objetos" (sai duas vezes na tela): tire de objetos`);
    const fala = cenas.some((c) => c.quem === p.id);
    if (fala && (!o.ator.cabeca || !o.ator.boca))
      aviso("modeladora", `${p.id} fala, mas o objeto "${p.criatura}" não tem ${o.ator.cabeca ? "boca" : "cabeça"} no ator: a fala sai sem nada mexer`);
    if (fala && !m.vozes?.[p.id]) aviso("roteirista", `${p.id} fala e não tem voz em "vozes" (a criatura não está no elenco): ponha "vozes": { "${p.id}": { "voz": "..." } }`);
    const medidas = criaturas.get(p.id)?.medidas;
    if (medidas && medidas.alto > 12)
      aviso("diretora-de-arte", `${p.id}: a criatura tem ${medidas.alto.toFixed(1)} m de altura: a câmera se afasta muito e os outros ficam pequenos (diminua a "escala")`);
    for (const q of m.personagens ?? []) {
      if (q.id === p.id || !p.onde || !q.onde || (q.criatura && q.id < p.id)) continue;
      const limite = raioDe(p.id) + raioDe(q.id) + 0.5;
      if (Math.hypot(p.onde[0] - q.onde[0], p.onde[1] - q.onde[1]) < limite)
        aviso("diretora-de-arte", `${p.id} e ${q.id} começam a menos de ${limite.toFixed(1)} m um do outro: se atravessam (afaste o "onde")`);
    }
  }
  // Os acontecimentos (09/12/2026): chuva, fogo, explosão, enchente... na palavra da fala.
  // O formato e a palavra são da roteirista; o que fica feio na tela, da diretora de arte
  let explosoes = 0;
  const conferirEventos = (cena: Cena3D, n: number, ditas: string[]) => {
    if (cena.eventos === undefined) return;
    if (!Array.isArray(cena.eventos)) return erro("roteirista", `cena ${n}: "eventos" é uma lista de acontecimentos ([{ "tipo": "chuva", "em": "<palavra>" }])`);
    if (cena.eventos.length > LIMITES_DOS_EVENTOS.porCena)
      erro("roteirista", `cena ${n}: ${cena.eventos.length} acontecimentos (até ${LIMITES_DOS_EVENTOS.porCena} por cena)`);
    const lidos: Evento[] = [];
    cena.eventos.forEach((bruto, k) => {
      const lido = eventoSchema.safeParse(bruto);
      if (!lido.success) {
        erro("roteirista", `cena ${n}, eventos[${k}]: ${lido.error.issues.slice(0, 3).map((x) => `${x.path.join(".") || "tipo"}: ${x.message}`).join("; ")}`);
        return;
      }
      lidos.push(lido.data);
    });
    const naFala = (palavra: string) => {
      const alvo = limpa(palavra);
      return ditas.findIndex((w) => w === alvo || w.startsWith(alvo) || (alvo.length >= 4 && alvo.startsWith(w) && w.length >= 3));
    };
    const lugarDaCena = cena.lugar ?? lugar;
    const ligados = lidos.filter((e) => e.forca > 0 && e.tipo !== "clarear");
    if (ligados.length > LIMITES_DOS_EVENTOS.juntos)
      aviso("diretora-de-arte", `cena ${n}: ${ligados.length} acontecimentos juntos (${ligados.map((e) => e.tipo).join(", ")}): a tela fica cheia; deixe até ${LIMITES_DOS_EVENTOS.juntos}`);
    for (const e of lidos) {
      const onde = `cena ${n}, acontecimento "${e.tipo}"`;
      for (const campo of ["em", "ate"] as const) {
        const v = e[campo];
        if (typeof v === "string" && naFala(v) < 0) erro("roteirista", `${onde}: ${campo} "${v}", que não está na fala desta cena (ele acontece na palavra dita)`);
      }
      if (typeof e.onde === "string" && !ids.has(e.onde) && !(m.objetos ?? []).some((o) => o.tipo === e.onde))
        erro("roteirista", `${onde}: onde "${e.onde}" não é um personagem nem um objeto do roteiro (use o id, o tipo do objeto ou [x, z])`);
      if (e.onde !== undefined && !COM_ONDE.includes(e.tipo)) aviso("roteirista", `${onde}: "onde" só vale para ${COM_ONDE.join(", ")} (é ignorado)`);
      if (e.cresce && e.tipo !== "fogo") aviso("roteirista", `${onde}: "cresce" só vale para o fogo (é ignorado)`);
      if (SO_AO_AR_LIVRE.includes(e.tipo) && e.forca > 0 && lugarDe(lugarDaCena).paleta.interior)
        aviso("diretora-de-arte", `${onde} num lugar fechado (${lugarDaCena}): só se ouve, não se vê; troque o "lugar" ou o acontecimento`);
      if (e.tipo === "enchente" && e.forca > 0.6) aviso("diretora-de-arte", `${onde}: forca ${e.forca} cobre os bonecos até o peito (até 0,6 a água fica nas pernas)`);
      if (e.tipo === "explosao" && e.forca > 0) explosoes++;
      // A explosão e o raio num ponto escolhido, num plano fechado no boneco: ficam fora do quadro
      if ((e.tipo === "explosao" || e.tipo === "raio") && Array.isArray(e.onde) && cena.foco !== e.tipo && ["close", "detalhe", "de-baixo", "ombro"].includes(cena.plano ?? ""))
        aviso("diretora-de-arte", `${onde} em [${e.onde.join(", ")}] num plano "${cena.plano}": pode ficar fora do quadro; ponha "foco": "${e.tipo}", um plano aberto ou tire o "onde"`);
      // A explosão e o raio duram um instante: no fim da fala, o corte vem antes de ver
      if ((e.tipo === "explosao" || e.tipo === "raio") && typeof e.em === "string" && ditas.length >= 4) {
        const i = naFala(e.em);
        if (i >= 0 && i / ditas.length > 0.75) aviso("diretora-de-arte", `${onde} na palavra "${e.em}", já no fim da fala: o corte vem logo depois; ponha numa palavra do começo ou do meio`);
      }
    }
  };
  const objetosNoChao = new Set((m.objetos ?? []).filter((o) => !o.naMao && (o.onde || (o.perto && ids.has(o.perto)))).map((o) => o.tipo));
  conferirIlustracoes(cenas);
  // O selo de objeto que não é do kit (09/12/2026): o objeto 2D criado, em objetosProprios2d
  conferirObjetos2d(m as Record<string, unknown>, cenas as Array<Record<string, unknown>>);
  conferirTextoNaCena(cenas as Array<Cena3D & { rotulos?: unknown; ilustra?: unknown[] }>, "Mundo3D", ids);
  conferirComeco("roteirista", cenas.map((c) => c.fala));
  cenas.forEach((cena, i) => {
    const n = i + 1;
    if (!cena.fala?.trim()) erro("roteirista", `cena ${n} sem fala`);
    else if (palavras(cena.fala) > 28) erro("roteirista", `cena ${n} com ${palavras(cena.fala)} palavras (até 28: divida em duas cenas)`);
    conferirVoz("roteirista", `cena ${n}`, cena.fala);
    if (!PLANOS.includes(cena.plano ?? "")) erro("roteirista", `cena ${n}: plano "${cena.plano}" (use ${PLANOS.join(", ")})`);
    const foco = cena.foco ?? "";
    // O foco num acontecimento da cena ("foco": "fogo"): a câmera olha para ele (09/12/2026)
    const focoNoEvento =
      COM_ONDE.includes(foco as TipoDeEvento) && Array.isArray(cena.eventos) && cena.eventos.some((e) => (e as { tipo?: string } | null)?.tipo === foco && (e as { forca?: number }).forca !== 0);
    if (!(ids.has(foco) || (foco === "multidao" && m.multidao) || (foco === "ponte" && temPonte) || objetosNoChao.has(foco) || focoNoEvento))
      erro("roteirista", `cena ${n}: foco "${foco}" não existe (um id de personagens, "multidao", "ponte", o tipo de um objeto no chão, com "onde" ou "perto", ou um acontecimento da cena: ${COM_ONDE.join(", ")})`);
    else if (ids.has(foco) && !presente(foco, n)) erro("roteirista", `cena ${n}: o foco "${foco}" não está nesta cena (veja "cenas" dele em personagens)`);
    if (cena.quem && !ids.has(cena.quem)) erro("roteirista", `cena ${n}: quem "${cena.quem}" não está em personagens`);
    for (const id of Object.keys(cena.estados ?? {})) if (!ids.has(id)) erro("roteirista", `cena ${n}: estado de "${id}", que não está em personagens`);
    if (cena.queda && !temPonte) erro("roteirista", `cena ${n}: queda sem ponte no cenário`);
    if (process.argv.includes("--com-voz") && !cena.narracao) erro("producao", `cena ${n} sem voz: rode o narrar de novo`);
    if (cena.plano === "ombro" && ![...ids].some((o) => o !== foco && presente(o, n)))
      aviso("diretora-de-arte", `cena ${n}: plano "ombro" sem mais ninguém na cena (sai um close)`);

    // O lugar: cada um fica pelo menos 6 s na tela (a troca rápida parecia defeito: "o cenário muda do nada")
    if (cena.lugar && cena.lugar !== lugar) {
      if (i > 0 && desdeATroca < 6) erro("roteirista", `cena ${n}: troca de lugar ${desdeATroca.toFixed(1)} s depois da anterior (cada lugar fica pelo menos 6 s; junte as cenas do mesmo lugar)`);
      lugar = cena.lugar;
      desdeATroca = 0;
      trocas++;
    }
    desdeATroca += segundosDe(cena);

    // As ações: quem, a palavra, o que pede "para" ou "ate"
    const ditas = (cena.narracao?.legendas?.map((l) => l.texto) ?? (cena.fala ?? "").split(/\s+/)).map(limpa).filter(Boolean);
    for (const a of cena.acoes ?? []) {
      const onde = `cena ${n}, ação "${a.acao}" de ${a.quem}`;
      if (!a.acao || !ACOES.includes(a.acao)) erro("roteirista", `${onde}: essa ação não existe (use ${ACOES.join(", ")})`);
      if (!a.quem || (!ids.has(a.quem) && a.quem !== "multidao")) erro("roteirista", `${onde}: "${a.quem}" não está em personagens`);
      else if (a.quem !== "multidao" && !presente(a.quem, n)) erro("roteirista", `${onde}: ${a.quem} não está nesta cena`);
      if (typeof a.em === "string") {
        const alvo = limpa(a.em);
        if (!ditas.some((w) => w === alvo || w.startsWith(alvo) || (alvo.length >= 4 && alvo.startsWith(w) && w.length >= 3)))
          erro("roteirista", `${onde}: a palavra "${a.em}" não está na fala desta cena (a ação acontece na palavra dita)`);
      } else if (typeof a.em !== "number") erro("roteirista", `${onde}: falta "em" (a palavra da fala ou os segundos)`);
      if ((a.acao === "entregar" || a.acao === "abracar") && (!a.para || !ids.has(a.para))) erro("roteirista", `${onde}: falta "para" (o id de quem recebe ou é abraçado)`);
      if (a.para && ids.has(a.para) && !presente(a.para, n)) erro("roteirista", `${onde}: ${a.para} não está nesta cena`);
      if ((a.acao === "andar" || a.acao === "correr") && !a.ate && !a.para) erro("roteirista", `${onde}: falta "ate" [x, z] ou "para" (de quem chegar perto)`);
      if (a.ate && (Math.abs(a.ate[0]) > 6 || a.ate[1] > 7 || a.ate[1] < -3)) aviso("diretora-de-arte", `${onde}: "ate" [${a.ate.join(", ")}] fora do palco (x de -6 a 6, z de -3 a 7): pode sair do plano`);
      if (a.acao === "entregar" && a.quem && !a.objeto && !objetoNaMao(a.quem, n))
        erro("diretora-de-arte", `${onde}: ${a.quem} não tem objeto na mão nesta cena (ponha um objeto com "naMao": true e "perto": "${a.quem}", ou "objeto")`);
      if (a.quem && criaturas.has(a.quem)) {
        if (a.acao === "entregar" || a.acao === "abracar") erro("roteirista", `${onde}: a criatura não entrega nem abraça (não tem mãos de boneco): troque a ação`);
        else if ((IGNORADAS_PELA_CRIATURA as readonly string[]).includes(a.acao ?? "")) aviso("roteirista", `${onde}: a criatura não faz essa (fica parada): troque a ação`);
        else if (["apontar", "mostrar", "acenar"].includes(a.acao ?? "") && !criaturas.get(a.quem)?.objeto.ator?.bracos?.length)
          aviso("modeladora", `${onde}: a criatura não tem braços no ator (só a cabeça mexe)`);
      } else if (a.quem && ["girar", "rugir"].includes(a.acao ?? "")) aviso("roteirista", `${onde}: "${a.acao}" é da criatura; no boneco ${a.acao === "rugir" ? "só muda a cara (brava)" : "não acontece nada"}`);
      if (a.para && criaturas.has(a.para) && (a.acao === "entregar" || a.acao === "abracar")) erro("roteirista", `${onde}: ${a.para} é uma criatura (não recebe nem é abraçada)`);
      if (a.quem && DUAS_MAOS.has(a.acao ?? "") && objetoNaMao(a.quem, n))
        aviso("diretora-de-arte", `${onde}: usa as duas mãos e ${a.quem} está com um objeto na mão (o objeto é guardado e some enquanto isso): troque a ação ou tire o objeto destas cenas`);
    }
    conferirEventos(cena, n, ditas);
    for (const [id, est] of Object.entries(cena.estados ?? {}))
      if (est?.pose && criaturas.has(id) && (IGNORADAS_PELA_CRIATURA as readonly string[]).includes(est.pose))
        aviso("roteirista", `cena ${n}: ${id} na pose "${est.pose}", que a criatura não faz (fica parada)`);
    for (const [id, est] of Object.entries(cena.estados ?? {}))
      if (est?.pose && DUAS_MAOS.has(est.pose) && objetoNaMao(id, n))
        aviso("diretora-de-arte", `cena ${n}: ${id} na pose "${est.pose}" (as duas mãos) com objeto na mão: o objeto é guardado e some; troque a pose`);

    // O ritmo: cena comprida sem nada mudando (o boneco "trava")
    const seg = segundosDe(cena);
    const mexe = (cena.acoes?.length ?? 0) + (cena.mudancas?.length ?? 0) + Object.values(cena.estados ?? {}).filter((e) => e?.ate).length;
    if (pecas && seg > 4.2 && !mexe)
      aviso("diretora-de-arte", `cena ${n}: ${seg.toFixed(1)} s sem nenhuma ação (o boneco só respira e gesticula): ponha "acoes" na palavra forte (ex.: { "quem": "${ids.has(cena.foco ?? "") ? cena.foco : ([...ids][0] ?? cena.foco)}", "em": "<palavra>", "acao": "apontar" })`);
  });
  if (trocas > 3) aviso("roteirista", `${trocas} trocas de lugar: o vídeo fica picado (use no máximo 2 ou 3)`);
  if (explosoes > 2) aviso("roteirista", `${explosoes} explosões no vídeo: vira barulho; guarde para 1 ou 2 momentos fortes`);
  // O rosto do foco atrás de alguém em todo ângulo (28/11/2026: o ajoelhado atrás de quem está
  // de pé sumia no plano). A mesma conta da câmera do molde: ela já procura outro ângulo e olha
  // de cima; se nada livra o rosto, a equipe muda o "onde", o foco ou o plano
  if ((pecas || criaturas.size > 0) && (m.personagens ?? []).every((p) => p.onde)) {
    try {
      const { linhaDoTempo } = await import("../src/moldes/mundo3d/plano.ts");
      const { filmarComEventos } = await import("../src/moldes/mundo3d/eventos.ts");
      const { sementeDoTexto } = await import("../src/moldes/mundo3d/ambientes.ts");
      const doc3d = peca as unknown as { cenas: CenaDoPlano[]; cenario?: { semente?: number }; titulo?: string; multidao?: { quantos: number; naPonte?: boolean } | null };
      const linha = linhaDoTempo(doc3d.cenas.map((c) => ({ ...c, plano: c.plano ?? "medio", foco: c.foco ?? "" })));
      // A mesma conta do molde: com os acontecimentos (o foco num "fogo" vira alvo da câmera)
      const plano = filmarComEventos({
        personagens: (m.personagens ?? []).map((p) => ({ ...p, onde: p.onde as [number, number] })),
        multidao: doc3d.multidao ? { quantos: doc3d.multidao.quantos, naPonte: doc3d.multidao.naPonte ?? true } : null,
        objetos: m.objetos ?? [],
        tamanhos: Object.fromEntries([...proprios].map(([id, o]) => [id, medidasDoObjeto(o)])),
        criaturas: Object.fromEntries([...criaturas].map(([id, c]) => [id, c.medidas])),
        ambiente: ambiente,
        semente: doc3d.cenario?.semente ?? sementeDoTexto(doc3d.titulo ?? ""),
        linha,
        largura: 1080,
        altura: 1920,
      }, (l) => Boolean(lugarDe(l).paleta.interior));
      const { tomadas } = plano;
      const ditos = new Set<string>();
      for (const t of tomadas) {
        if (!t.tapado) continue;
        const chave = `${t.cena}-${t.foco}`;
        if (ditos.has(chave)) continue;
        ditos.add(chave);
        aviso(
          "diretora-de-arte",
          `cena ${t.cena + 1}: o rosto de ${t.foco} fica atrás de ${t.tapadoPor ?? "alguém"} no plano "${t.plano}" de todos os ângulos (ajoelhado, sentado ou colado a quem está de pé): afaste o "onde", ponha o foco em quem está na frente ou use "aberto"`,
        );
      }
      // Fogo, explosão e raio colados em alguém: o boneco fica dentro da chama
      const avisados = new Set<string>();
      for (const ev of plano.eventos) {
        if (!ev.onde || !["fogo", "explosao", "raio"].includes(ev.tipo)) continue;
        for (const id of plano.presentes(ev.cena)) {
          const [x, z] = plano.ondeNoChao(id, ev.inicio);
          const chave = `${ev.cena}-${ev.tipo}-${id}`;
          if (Math.hypot(x - ev.onde[0], z - ev.onde[1]) >= 1.2 || avisados.has(chave)) continue;
          avisados.add(chave);
          aviso("diretora-de-arte", `cena ${ev.cena + 1}: ${ev.tipo} a menos de 1,2 m de ${id} (o boneco fica dentro): afaste o "onde" (uns 2 m) ou tire o "onde" (o kit põe atrás do foco)`);
        }
      }
    } catch (e) {
      aviso("producao", `não deu para conferir a câmera do 3D (${e instanceof Error ? e.message : e})`);
    }
  }
  // Objetos com buraco nas cenas: o kit mostra em todas do meio (não some e volta)
  for (const o of m.objetos ?? []) {
    if (!o.cenas?.length) continue;
    const de = Math.min(...o.cenas);
    const ate = Math.max(...o.cenas);
    if (o.cenas.length !== ate - de + 1) aviso("diretora-de-arte", `objeto ${o.tipo}: cenas ${o.cenas.join(", ")} têm buraco; o kit mostra de ${de} a ${ate} sem sumir (ponha todas, ou só as que quer)`);
    if (o.perto && ids.has(o.perto) && [...Array(ate - de + 1)].some((_, k) => !presente(o.perto as string, de + k)))
      erro("diretora-de-arte", `objeto ${o.tipo}: ${o.perto} não está em todas as cenas de ${de} a ${ate}`);
  }
  // Os planos variam (o que prende é a câmera mudando)
  const repetidos = cenas.filter((c, i) => i > 0 && c.plano === cenas[i - 1].plano).length;
  if (cenas.length >= 4 && repetidos > cenas.length / 2) aviso("roteirista", "muitos planos iguais seguidos: varie (aberto, médio, de baixo, close)");
  const segundos = cenas.reduce((soma, c) => soma + segundosDe(c), 0);
  if (segundos > 75) erro("roteirista", `uns ${Math.round(segundos)} s de fala: o Short vai até uns 60 s`);
  if (!m.ctaFinal) aviso("roteirista", "sem ctaFinal: o vídeo termina sem o fim da marca");
  if (m.ctaFinal && (/@/.test(m.ctaFinal) || /link na bio/i.test(m.ctaFinal))) erro("roteirista", "ctaFinal sem @ e sem link na bio (isso vai no botão)");
  // O fim dentro da cena (28/11/2026): grua, placa, cinema ou pose; sem o campo, muda sozinho
  if (m.fimDoVideo3d !== undefined) {
    if (!["grua", "placa", "cinema", "pose"].includes(m.fimDoVideo3d)) erro("roteirista", `fimDoVideo3d "${m.fimDoVideo3d}": use grua, placa, cinema ou pose (ou tire o campo: muda sozinho a cada vídeo)`);
    else if (m.fimDoVideo3d === "pose" && !(m.personagens ?? []).some((p) => !p.cenas?.length || p.cenas.includes(cenas.length)))
      aviso("diretora-de-arte", 'fimDoVideo3d "pose" sem ninguém do elenco na última cena: sai a "grua"');
    else if (m.fimDoVideo3d === "placa" && m.qr) aviso("diretora-de-arte", 'fimDoVideo3d "placa" com qr: o QR fica pequeno ao lado; prefira "cinema" ou "pose"');
  }
  if (!m.post?.titulo || !m.post?.legenda) erro("roteirista", 'falta "post": { "titulo", "legenda" }');
  // Como o vídeo termina: a frase na luz só quando o dono escolheu (public/marca/fim.json)
  const temFinal = Boolean((peca as { final?: unknown }).final);
  if (fimDoDono() === "luz" && !temFinal) erro("roteirista", 'o dono escolheu terminar na frase na luz: ponha "final" { frase, linha, botao (pedindo para seguir) }');
  if (fimDoDono() !== "luz" && temFinal) aviso("roteirista", 'o "final" (frase na luz) não sai: o dono não escolheu terminar na luz (o vídeo acaba no fim da marca)');
  console.log(`Mundo3D: ${cenas.length} cenas, uns ${Math.round(segundos)} s de fala, ${cenas.reduce((s2, c) => s2 + (c.acoes?.length ?? 0), 0)} ações.`);
  resultado();
}

// ---- Silhueta (paisagens em silhueta com narrador): o formato e o loop ----
// 28/11/2026: a pergunta do título é a primeira fala e volta na última (o loop);
// 6 a 10 cenas, 35 a 60 s; cenário, clima, figura e câmera da lista; o diagrama
// na palavra dita.
if (peca.molde === "Silhueta") {
  const L = LIMITES_DA_SILHUETA;
  const doc = peca as unknown as Record<string, unknown>;
  // O formato inteiro pelo schema do molde (cenário, clima, figura e câmera válidos; diagrama com um tipo só)
  const { molde: _molde, ...semMolde } = doc;
  const formato = silhuetaSchema.safeParse(semMolde);
  if (!formato.success)
    for (const q of formato.error.issues.slice(0, 8)) {
      // "cenas.2.cenario" vira "cena 3: cenario" (a contagem que a roteirista usa)
      const campo = q.path.map(String).join(".").replace(/^cenas\.(\d+)\.?/, (_, n) => `cena ${Number(n) + 1}: `) || "(raiz)";
      // Os elementos criados são da modeladora (o npm run objetos preenche)
      erro(q.path[0] === "elementosProprios" ? "modeladora" : "roteirista", `${campo}${campo.endsWith(" ") ? "" : ": "}${q.message.slice(0, 160)}`);
    }
  type ElementoS = { tipo?: string; camada?: CamadaDoElemento; x?: number; escala?: number; virada?: 1 | -1; sobe?: number; anda?: [number, number]; em?: string };
  type CenaS = {
    fala?: string;
    cenario?: string;
    variacao?: number;
    clima?: string;
    figura?: string;
    camera?: string;
    gestos?: Array<{ em?: string; pose?: string }>;
    narracao?: { duracaoSeg?: number };
    diagrama?: { em?: string; ate?: string; seta?: { de: string; para: string }; lista?: string[]; versus?: { isto: string; aquilo: string } };
    elementos?: ElementoS[];
    foco?: string;
    plano?: string;
  };
  const cenas = (peca.cenas ?? []) as unknown as CenaS[];
  const titulo = String(peca.titulo ?? "");
  conferirComeco("roteirista", cenas.map((c) => c.fala));
  if (cenas.length < 4 || cenas.length > 12) erro("roteirista", `${cenas.length} cenas: o Silhueta pede de ${L.cenasMin} a ${L.cenasMax}`);
  else if (cenas.length < L.cenasMin || cenas.length > L.cenasMax) aviso("roteirista", `${cenas.length} cenas: o formato pede de ${L.cenasMin} a ${L.cenasMax}`);
  cenas.forEach((c, i) => {
    const n = palavras(c.fala);
    if (n > L.palavrasPorFala + 6) erro("roteirista", `cena ${i + 1}: fala com ${n} palavras (até ${L.palavrasPorFala}): divida em duas cenas`);
    else if (n > L.palavrasPorFala) aviso("roteirista", `cena ${i + 1}: fala com ${n} palavras (até ${L.palavrasPorFala})`);
    conferirVoz("roteirista", `cena ${i + 1}`, c.fala);
    // Os gestos da figura acontecem na palavra dita
    if (c.gestos?.length) {
      if (!c.figura || c.figura === "nenhuma") erro("roteirista", `cena ${i + 1}: gestos sem figura (ponha "figura" com a pose de começo)`);
      const ditas = palavrasEstimadas(c.fala ?? "");
      for (const g of c.gestos) if (g.em && acharPalavra(ditas, g.em) < 0) aviso("roteirista", `cena ${i + 1}: gesto em "${g.em}", que não está na fala; ele não acontece`);
    }
    // O diagrama aparece na palavra dita: a palavra tem de estar na fala
    const d = c.diagrama;
    if (d) {
      const ditas = palavrasEstimadas(c.fala ?? "");
      if (d.em && acharPalavra(ditas, d.em) < 0) aviso("roteirista", `cena ${i + 1}: diagrama.em "${d.em}" não está na fala; ele entra no começo da fala`);
      if (d.ate && acharPalavra(ditas, d.ate) < 0) aviso("roteirista", `cena ${i + 1}: diagrama.ate "${d.ate}" não está na fala; ele fica até o fim da cena`);
      const grande = i === 0 || (i === cenas.length - 1 && doc.tituloNoFim !== false);
      if (grande) aviso("diretora-de-arte", `cena ${i + 1}: diagrama numa cena com o título grande (a primeira e a última): ele desce para baixo do título e pode encostar na paisagem; prefira as cenas do meio`);
    }
  });
  // Quantas cenas com diagrama: 2 a 4 dão ritmo sem poluir
  const comDiagrama = cenas.filter((c) => c.diagrama).length;
  if (cenas.length >= 6 && comDiagrama < 2) aviso("roteirista", `só ${comDiagrama} cena(s) com diagrama: ponha 2 a 4 (A → B, lista 01/02/03, isto | aquilo) nas palavras fortes`);
  if (comDiagrama > 5) aviso("roteirista", `${comDiagrama} cenas com diagrama: mais de 5 polui; deixe só as viradas`);
  // A paisagem muda: a mesma imagem (cenário, clima e figura iguais) duas cenas seguidas parece parada
  cenas.forEach((c, i) => {
    const a = cenas[i - 1];
    if (a && a.cenario === c.cenario && (a.clima ?? "") === (c.clima ?? "") && (a.figura ?? "nenhuma") === (c.figura ?? "nenhuma"))
      aviso("diretora-de-arte", `cenas ${i} e ${i + 1}: o mesmo cenário, clima e figura (parecem a mesma imagem): mude o clima, a figura ou o cenário`);
  });
  if (new Set(cenas.map((c) => c.cenario)).size < 2 && cenas.length >= 4) aviso("diretora-de-arte", "todas as cenas no mesmo cenário: varie (2 a 4 lugares) para a paisagem contar a história");
  // ---- Os elementos da paisagem (09/12/2026, src/moldes/silhueta/elementos.ts) ----
  // O formato e o que falta são da modeladora (ela cria, em vez de a equipe trocar a história);
  // a palavra e o foco, da roteirista; onde ele cai na tela, da diretora de arte
  const proprios = new Map<string, ElementoDaSilhueta>();
  const quebrados = new Set<string>();
  const brutos = doc.elementosProprios;
  if (brutos !== undefined && !Array.isArray(brutos)) erro("modeladora", "elementosProprios tem de ser uma lista (o npm run objetos preenche)");
  (Array.isArray(brutos) ? brutos : []).forEach((bruto, i) => {
    const id = typeof (bruto as { id?: unknown })?.id === "string" ? (bruto as { id: string }).id : `#${i}`;
    const lido = elementoDaSilhuetaSchema.safeParse(bruto);
    if (!lido.success) {
      quebrados.add(id);
      erro("modeladora", `elementosProprios[${i}] (${id}): ${lido.error.issues.slice(0, 3).map((x) => `${x.path.join(".") || "(elemento)"}: ${x.message}`).join("; ")}`);
      return;
    }
    if (eDoKit(id)) erro("modeladora", `elementosProprios: "${id}" já é um elemento do kit (use direto, sem criar; o do kit vale)`);
    else if (proprios.has(id)) erro("modeladora", `elementosProprios: "${id}" aparece duas vezes`);
    else proprios.set(id, lido.data);
    for (const a of avisosDoElemento(lido.data)) aviso("modeladora", `elemento ${id}: ${a}`);
  });
  const faltam = new Set<string>();
  const usados = new Set<string>();
  let totalDeElementos = 0;
  let inicioDaCena = 0;
  cenas.forEach((c, i) => {
    const pedidos = c.elementos ?? [];
    totalDeElementos += pedidos.length;
    const ditas = palavrasEstimadas(c.fala ?? "");
    for (const e of pedidos) {
      if (typeof e.tipo !== "string") continue;
      usados.add(e.tipo);
      if (!eDoKit(e.tipo) && !proprios.has(e.tipo) && !quebrados.has(e.tipo)) faltam.add(e.tipo);
      if (e.em && acharPalavra(ditas, e.em) < 0) aviso("roteirista", `cena ${i + 1}: elemento ${e.tipo} em "${e.em}", que não está na fala; ele aparece desde o começo`);
    }
    const temPessoa = (c.figura ?? "nenhuma") !== "nenhuma";
    if (c.foco === "pessoa" && !temPessoa) erro("roteirista", `cena ${i + 1}: foco "pessoa" numa cena sem figura`);
    else if (c.foco && c.foco !== "pessoa" && !pedidos.some((e) => e.tipo === c.foco))
      erro("roteirista", `cena ${i + 1}: foco "${c.foco}" não é um elemento desta cena (ponha em "elementos" ou use "pessoa")`);
    // O plano fixo tira os cortes que seguram quem assiste no começo (retenção, 09/12/2026)
    if (c.plano && inicioDaCena < 10 * FPS) aviso("diretora-de-arte", `cena ${i + 1}: "plano" fixo nos primeiros 10 s tira os cortes do gancho; tire o "plano" desta cena`);
    inicioDaCena += quadrosDaCenaSilhueta({ fala: c.fala ?? "", narracao: c.narracao as never });
    // Onde cada elemento cai no desenho (1080 × 1920, no plano aberto), no começo e no fim da cena
    const comp = c.cenario && c.cenario in COMPOSICOES ? COMPOSICOES[c.cenario as CenarioDaSilhueta][composicaoDaCena(cenas as Array<{ cenario: CenarioDaSilhueta; variacao?: number }>, i).variacao] : null;
    const lista: ElementoPosto[] = pedidos.flatMap((e) => {
      const def = typeof e.tipo === "string" ? defDoElemento(e.tipo, proprios) : null;
      return def ? [{ def, camada: e.camada ?? def.camada, x: e.x, escala: e.escala, virada: e.virada, sobe: e.sobe, anda: e.anda }] : [];
    });
    if (!comp || !lista.length) return;
    if (lista.filter((e) => e.camada === "frente").length > 2) aviso("diretora-de-arte", `cena ${i + 1}: mais de 2 elementos na frente (a moldura vira parede)`);
    const tituloGrande = i === 0 || (i === cenas.length - 1 && doc.tituloNoFim !== false);
    const ditos = new Set<string>();
    for (const p of [0, 1]) {
      const postos = posicoesDosElementos(comp, lista, temPessoa, p);
      const xDaPessoa = comp.pessoa.x + (c.figura === "caminhando" && comp.pessoa.anda ? comp.pessoa.anda[0] * p : 0);
      postos.forEach((q, j) => {
        const e = lista[j];
        const m = e.def.medidas;
        const xs = [q.x + m.x0 * q.px * q.virada, q.x + m.x1 * q.px * q.virada];
        const caixa = { x0: Math.min(...xs), x1: Math.max(...xs), topo: q.y + m.y0 * q.px, base: q.y + m.y1 * q.px };
        const dizer = (quem: string, texto: string) => {
          if (ditos.has(`${j}${texto}`)) return;
          ditos.add(`${j}${texto}`);
          aviso(quem, `cena ${i + 1}: elemento ${e.def.tipo}${p === 1 && e.anda ? " (no fim do andar)" : ""}: ${texto}`);
        };
        if (e.camada === "frente" && q.meio > 300 && q.meio < 780) dizer("diretora-de-arte", "na frente e no meio da tela, cobre a pessoa e a legenda: ponha x perto da beira (até 300 ou depois de 780)");
        if (e.camada !== "frente" && caixa.base > 1290) dizer("diretora-de-arte", `a base fica em y ${Math.round(caixa.base)}, encostando na legenda (em 1350): mude x, a camada ou a escala`);
        if (e.camada === "perto" && temPessoa && caixa.x0 < xDaPessoa + 40 && caixa.x1 > xDaPessoa - 40)
          dizer("diretora-de-arte", "fica atrás da pessoa e as duas silhuetas se misturam (a mesma cor): mude x ou a camada");
        if (tituloGrande && caixa.topo < 620 && caixa.x1 > 120 && caixa.x0 < 960)
          dizer("diretora-de-arte", `o alto (y ${Math.round(caixa.topo)}) fica atrás do título grande: diminua a escala, mude x ou a camada`);
        if (!tituloGrande && c.diagrama && caixa.topo < 560 && caixa.x1 > 140 && caixa.x0 < 940)
          dizer("diretora-de-arte", `o alto (y ${Math.round(caixa.topo)}) fica atrás do diagrama: diminua a escala ou mude x`);
        if (caixa.x1 < 0 || caixa.x0 > 1080) dizer("diretora-de-arte", "fica fora da tela: mude x");
      });
    }
  });
  if (faltam.size)
    erro(
      "modeladora",
      `elemento(s) da Silhueta que ainda não existe(m): ${[...faltam].join(", ")}. Rode npm run objetos -- ${arquivo} (traz da biblioteca do Postaí); o que faltar, a modeladora cria (especie silhueta)`,
    );
  for (const id of proprios.keys()) if (!usados.has(id)) aviso("modeladora", `elemento ${id} em elementosProprios e nenhuma cena usa (peso à toa: tire)`);
  if (Array.isArray(brutos) && brutos.length > LIMITES_DO_ELEMENTO.proprios) erro("modeladora", `${brutos.length} elementos criados (até ${LIMITES_DO_ELEMENTO.proprios} num vídeo)`);
  // O tempo: 35 a 60 s de fala
  const segundos = cenas.reduce((soma, c) => soma + (c.narracao?.duracaoSeg ?? palavras(c.fala) / 2.6), 0);
  if (segundos > 75) erro("roteirista", `uns ${Math.round(segundos)} s de fala: o Short do Silhueta vai até uns 60 s`);
  else if (segundos > L.segundosMax || segundos < L.segundosMin) aviso("roteirista", `uns ${Math.round(segundos)} s de fala: o formato pede de ${L.segundosMin} a ${L.segundosMax} s`);
  // O título e o loop: a pergunta do título abre e fecha o vídeo
  if (!titulo) erro("roteirista", "falta o título (a pergunta do vídeo)");
  else {
    if (tamanho(titulo) > L.titulo) erro("roteirista", `título com ${tamanho(titulo)} letras (até ${L.titulo})`);
    if (!/\?\s*$/.test(titulo)) aviso("roteirista", "o título do Silhueta é uma pergunta (termine com ?)");
    const destaque = String(doc.destaqueDoTitulo ?? "");
    if (!destaque) aviso("roteirista", "sem destaqueDoTitulo: uma palavra do título sai em itálico dourado");
    else if (destaque.split(/\s+/).some((p) => !titulo.toLowerCase().includes(p.toLowerCase().replace(/[?!.,]$/, ""))))
      erro("roteirista", `destaqueDoTitulo "${destaque}" não está no título`);
    // As palavras que contam (3 letras ou mais) do título
    const chave = (texto: string) => new Set(texto.split(/\s+/).map(normalizarPalavra).filter((p) => p.length >= 3));
    const doTitulo = chave(titulo);
    const parecido = (fala = "") => {
      const ditas = chave(fala);
      const iguais = [...doTitulo].filter((p) => ditas.has(p)).length;
      return doTitulo.size ? iguais / doTitulo.size : 0;
    };
    const primeira = cenas[0]?.fala ?? "";
    const ultima = cenas[cenas.length - 1]?.fala ?? "";
    if (parecido(primeira.split(/(?<=[?!.])\s+/)[0]) < 0.6) aviso("roteirista", "a primeira fala não começa com a pergunta do título: no Silhueta a primeira frase dita é o título");
    // O loop: a última frase devolve a pergunta do começo
    const fimDaUltima = ultima.split(/(?<=[?!.])\s+/).slice(-2).join(" ");
    if (parecido(fimDaUltima) < 0.6)
      aviso("roteirista", `o loop: a última fala não retoma a pergunta do título ("${titulo}"). Termine com ela (ou quase igual), para quem assiste de novo emendar no começo`);
    else if (!/\?\s*$/.test(ultima.trim())) aviso("roteirista", "o loop: a última fala devolve a pergunta; termine com ?");
  }
  if (tamanho(String(doc.sobretitulo ?? "")) > L.sobretitulo) erro("roteirista", `sobretitulo com mais de ${L.sobretitulo} letras`);
  const cta = doc.ctaInicial as string | undefined;
  if (cta && tamanho(cta) > 36) erro("roteirista", `ctaInicial com ${tamanho(cta)} letras (até 36, numa linha)`);
  if (!peca.ctaFinal) aviso("roteirista", "sem ctaFinal: o vídeo termina sem o cartão da marca");
  if (peca.ctaFinal && (/@/.test(peca.ctaFinal) || /link na bio/i.test(peca.ctaFinal))) erro("roteirista", "ctaFinal sem @ e sem link na bio (isso vai no botão)");
  if (!peca.post?.titulo || !peca.post?.legenda) erro("roteirista", 'falta "post": { "titulo", "legenda" }');
  // Como o vídeo termina: a frase na luz só quando o dono escolheu (public/marca/fim.json)
  const fimEscolhido = existsSync("public/marca/fim.json") ? (JSON.parse(readFileSync("public/marca/fim.json", "utf8")) as { fim?: string }).fim : undefined;
  if (fimEscolhido === "luz" && !doc.final) erro("roteirista", 'o dono escolheu terminar na frase na luz: ponha "final" { frase, linha, botao (pedindo para seguir) }');
  if (fimEscolhido !== "luz" && doc.final) aviso("roteirista", 'o "final" (frase na luz) não sai: o dono não escolheu terminar na luz (o vídeo acaba no cartão do fim)');
  // O vídeo pronto: a fala mais os respiros de cada cena e o fim (com as mesmas regras do renderizar:
  // na luz, sem o cartão; fora dela, sem a frase). Uma fala de 58 s saía num vídeo de 70 s sem
  // aviso (crítica de 04/12/2026)
  // Desde 08/12/2026 o narrador lê a frase na luz: antes do narrar, conta a leitura estimada
  const comoSai = fimEscolhido === "luz" ? { ...doc, ctaFinal: doc.final ? "" : doc.ctaFinal } : { ...doc, final: undefined };
  const finalQueSai = fimEscolhido === "luz" ? (doc.final as { frase?: string } | undefined) : undefined;
  const total = (duracaoDoMolde("Silhueta", { ...comoSai, final: undefined }) + quadrosDoFinal(finalQueSai, true)) / FPS;
  if (total > 60.5)
    aviso(
      "roteirista",
      `o vídeo pronto fica com uns ${Math.round(total)} s (uns ${Math.round(segundos)} s de fala, mais os respiros entre as cenas e o fim${finalQueSai ? ", com a frase na luz lida pelo narrador" : ""}): passa de 60 s. Para caber, a fala fica em uns ${Math.max(30, Math.floor(segundos - (total - 60)))} s${finalQueSai ? " (ou a frase do fim mais curta)" : ""}`,
    );
  const textoTodo = JSON.stringify({ ...doc, cenas: cenas.map(({ narracao: _n, ...resto }) => resto) });
  if (/sua ?marca|@suamarca|lorem ipsum/i.test(textoTodo)) erro("roteirista", 'texto de exemplo ("Sua Marca") no roteiro');
  console.log(
    `Silhueta: ${cenas.length} cenas, uns ${Math.round(segundos)} s de fala, ${comDiagrama} diagrama(s), ${new Set(cenas.map((c) => c.cenario)).size} cenário(s), ${totalDeElementos} elemento(s), ${proprios.size} próprio(s).`,
  );
  resultado();
}

if (peca.molde !== "Conversa") {
  console.log(`Molde ${peca.molde ?? "?"}: esta conferência é para os moldes Conversa, Documentario, Mundo3D e Silhueta.`);
  process.exit(0);
}

// ---- Roteiro ----
const cenas = peca.cenas ?? [];
// Cenário que não é do kit nem está desenhado no roteiro (sai no ateliê, errado)
const semDesenho = cenariosFaltando(peca as Parameters<typeof cenariosFaltando>[0]);
if (semDesenho.length)
  erro("designer-de-personagens", `cenário sem desenho: ${semDesenho.join(", ")} (desenhe com npm run cenario ... --gravar e rode npm run cenarios -- ${arquivo} --canal canais/<canal>)`);
if (!peca.titulo) erro("roteirista", "falta o título");
else if (tamanho(peca.titulo) > 50) erro("roteirista", `título com ${tamanho(peca.titulo)} caracteres (até 50)`);
// De 4 a 7 cenas (uns 30 s); até 12 quando o canal pede vídeo mais longo (ex.: 45 a 60 s)
if (cenas.length < 4 || cenas.length > 12) erro("roteirista", `${cenas.length} cenas (de 4 a 7; até 12 se o canal pedir vídeo mais longo)`);
else if (cenas.length > 7) aviso("roteirista", `${cenas.length} cenas: só se o canal pedir vídeo mais longo (ex.: 45 a 60 s)`);
// O narrador (fala sem "quem", ou quem "narrador") conta a história por cima: a fala
// dele pode ser um pouco maior que a de um personagem (até 20 palavras)
const idsDoElenco = peca.elenco?.length ? peca.elenco.map((p) => p.id) : ["noiva", "organizadora"];
const doNarrador = (cena: Cena) => falaDoNarrador(cena.quem, idsDoElenco);
conferirIlustracoes(cenas);
conferirTextoNaCena(cenas as Array<Cena & { ilustra?: unknown[] }>, "Conversa", idsDoElenco);
conferirComeco("roteirista", cenas.map((c) => c.fala));
// A coluna do título já cheia (hora + notificação, ou uma delas com o balão do começo): a ilustração no alto fica espremida
cenas.forEach((cena, i) => {
  const c = cena as Cena & { hora?: string; notificacao?: unknown; ilustra?: Array<{ lugar?: string }> };
  const ocupados = (c.hora ? 1 : 0) + (c.notificacao ? 1 : 0) + (i === 0 && peca.ctaInicial ? 1 : 0);
  if (ocupados >= 2 && c.ilustra?.some((x) => !x.lugar || ["alto", "esquerda", "direita"].includes(x.lugar)))
    aviso("roteirista", `cena ${i + 1}: hora, notificação e balão do começo já enchem o alto; ponha a ilustração em outra fala ou no "meio"`);
});
cenas.forEach((cena, i) => {
  const n = palavras(cena.fala);
  // Personagem sozinho (aula, monólogo para quem assiste): fala como o narrador, até 20
  // (decisão do dono, 28/11/2026: o Já Caiu? é uma aula da Bia, sem diálogo)
  const sozinho = (peca as { elenco?: unknown[] }).elenco?.length === 1;
  const longa = doNarrador(cena) || sozinho;
  const limite = longa ? 20 : 12;
  if (!cena.fala?.trim()) erro("roteirista", `cena ${i + 1}: sem fala`);
  if (n > limite) erro("roteirista", `cena ${i + 1}: fala ${doNarrador(cena) ? "do narrador " : sozinho ? "de quem está sozinho " : ""}com ${n} palavras (até ${limite}${longa ? "" : "; o narrador ou quem está sozinho, até 20"})`);
  conferirVoz("roteirista", `cena ${i + 1}`, cena.fala);
});
// ---- Narrador: a voz dele ----
{
  const doTopo = (peca as Record<string, unknown>).voz as string | undefined;
  const narradas = cenas.filter(doNarrador).length;
  // Narrado pela voz do Google (o motor e a voz vão na chave da narração): o narrador
  // vem do vozes.json do canal, não do "voz" do topo; confere só se repete a voz de alguém
  const doGoogle = (c: Cena) => {
    try {
      const chave = JSON.parse(String((c.narracao as { chave?: string } | undefined)?.chave ?? "[]")) as unknown[];
      return chave[1] === "gemini" || chave[1] === "chirp" ? String(chave[2]) : undefined;
    } catch {
      return undefined;
    }
  };
  if (narradas && cenas.some((c) => doGoogle(c))) {
    const doNarradorGoogle = new Set(cenas.filter(doNarrador).map(doGoogle).filter(Boolean));
    const repetidas = new Set(cenas.filter((c) => !doNarrador(c) && c.quem && doNarradorGoogle.has(doGoogle(c))).map((c) => c.quem));
    for (const id of repetidas) aviso("roteirista", `o narrador tem a mesma voz do Google de "${id}": escolha outra voz para o narrador no Postaí`);
  } else if (narradas) {
    if (!doTopo) aviso("roteirista", `${narradas} fala(s) do narrador sem "voz" no topo do roteiro: sai a voz padrão (feminina); ponha a voz do narrador que o canal diz (um id de src/componentes/personagens/vozes.ts)`);
    else if (!VOZES[doTopo] && !/^[a-z]{2}_[a-z]+/.test(doTopo))
      erro("roteirista", `"voz" do narrador "${doTopo}" não existe: use um id de src/componentes/personagens/vozes.ts (ex.: "masculina-12")`);
    // Narrador com a mesma voz de um personagem: quem assiste não sabe quem está falando
    const doElenco = new Map(
      [
        // Como no narrar: a voz da Bia e da Lu, a do elenco e, por cima, a de "vozes"
        ...Object.entries(VOZES_DO_ELENCO).map(([id, v]) => [id, v.voz] as const),
        ...((peca.elenco ?? []) as Array<{ id: string; voz?: string }>).filter((p) => p.voz).map((p) => [p.id, p.voz as string] as const),
        ...Object.entries(((peca as Record<string, unknown>).vozes ?? {}) as Record<string, { voz?: string } | string>).map(
          ([id, v]) => [id, typeof v === "string" ? v : (v.voz ?? "")] as const,
        ),
      ].filter(([id]) => cenas.some((c) => c.quem === id)),
    );
    const vozReal = (v?: string) => (v ? (VOZES[v]?.voz ?? v) : undefined);
    for (const [id, v] of doElenco)
      if (doTopo && vozReal(v) === vozReal(doTopo)) aviso("roteirista", `o narrador tem a mesma voz de "${id}": escolha outra voz para o narrador`);
  }
}

// ---- CTAs: curtos, frase inteira, nunca @ ----
const temContato = (texto = "") => /@\w|https?:|www\.|\.com\b|\.app\b|link na bio/i.test(texto);
// Sem ctaInicial não há balão no começo: o dono pode pedir para tirar (22/11/2026)
if (!peca.ctaInicial) aviso("roteirista", "sem ctaInicial: o vídeo começa sem o balão (só se o dono pediu)");
else if (tamanho(peca.ctaInicial) > 36) erro("roteirista", `ctaInicial com ${tamanho(peca.ctaInicial)} caracteres (até 36; acima de 28 o balão diminui a letra para caber numa linha)`);
if (!peca.ctaFinal) erro("roteirista", "falta o ctaFinal");
else {
  if (tamanho(peca.ctaFinal) > 60) erro("roteirista", `ctaFinal com ${tamanho(peca.ctaFinal)} caracteres (até 60)`);
  if (temContato(peca.ctaFinal)) erro("roteirista", 'ctaFinal com @, site ou "link na bio": isso vai no botaoFinal');
}
if (!peca.botaoFinal) erro("roteirista", 'falta o botaoFinal (ex.: "Link na bio 👆")');
else {
  if (tamanho(peca.botaoFinal) > 24) erro("roteirista", `botaoFinal com ${tamanho(peca.botaoFinal)} caracteres (até 24)`);
  if (/@\w/.test(peca.botaoFinal)) erro("roteirista", "botaoFinal com @: o @ nunca aparece no vídeo");
}

// ---- Movimento: os dois mudam de uma cena para a outra ----
const ids = peca.elenco?.length ? peca.elenco.map((p) => p.id) : ["noiva", "organizadora"];
const estadoNa = (cena: Cena, id: string): Estado | undefined =>
  cena.estados?.[id] ?? (cena[id] as Estado | undefined);
// A criatura só está na tela da primeira cena em que fala ou tem pose até a luz do aviso
// (que a empurra e some com ela): antes disso e depois, não se cobra pose dela. 26/11/2026:
// a Dúvida só sai do celular na cena 3, e as cenas 1 e 2 davam erro falso
const naTela = (id: string, i: number) => {
  if (!peca.elenco?.some((p) => p.id === id && p.tipo === "criatura")) return true;
  const primeira = cenas.findIndex((c) => c.quem === id || estadoNa(c, id));
  if (primeira < 0 || i < primeira) return false;
  const luz = cenas.findIndex((c) => c.luz);
  return luz < 0 || i <= luz;
};
for (const id of ids) {
  let anterior: Estado | undefined;
  cenas.forEach((cena, i) => {
    const atual = estadoNa(cena, id);
    if (!naTela(id, i)) return;
    if (!atual) {
      erro("diretora-de-arte", `cena ${i + 1}: falta a pose e a expressão de "${id}" em estados`);
    } else if (anterior && atual.pose === anterior.pose && atual.expressao === anterior.expressao) {
      erro("diretora-de-arte", `cena ${i + 1}: "${id}" repete ${atual.pose}/${atual.expressao} da cena ${i}; mude a pose ou a expressão`);
    }
    // Com a virada no meio da fala (ou uma ação na palavra), a cena termina na pose dela
    const ultimaAcao = ((cena.acoes ?? []) as Array<Estado & { quem?: string }>).filter((x) => x.quem === id && (x.pose || x.expressao)).pop();
    anterior = ultimaAcao ? { pose: ultimaAcao.pose ?? (cena.meio?.[id] ?? atual ?? anterior)?.pose, expressao: ultimaAcao.expressao ?? (cena.meio?.[id] ?? atual ?? anterior)?.expressao } : (cena.meio?.[id] ?? atual ?? anterior);
  });
}
for (const cena of cenas) {
  if (cena.quem && !doNarrador(cena) && !ids.includes(cena.quem)) erro("roteirista", `"${cena.quem}" fala, mas não está no elenco (${ids.join(", ")})`);
  for (const id of Object.keys(cena.meio ?? {})) {
    if (!ids.includes(id)) erro("diretora-de-arte", `"${id}" em meio, mas não está no elenco (${ids.join(", ")})`);
  }
}

// ---- Objetos 2D criados pela equipe (09/12/2026): o formato, o que falta e o tamanho ----
{
  const proprios = conferirObjetos2d(peca as Record<string, unknown>, cenas);
  cenas.forEach((cena, i) => {
    for (const o of ((cena as Record<string, unknown>).objetos ?? []) as Array<{ tipo?: unknown; onde?: string }>) {
      const tipo = String(o.tipo ?? "");
      if (tipo !== "nenhum" && !(OBJETOS_DA_FALA as readonly string[]).includes(tipo) && !ID_DO_OBJETO_2D.test(tipo))
        erro("roteirista", `cena ${i + 1}: objeto "${tipo}": o tipo é um id em minúsculas com hífen (ex.: notebook, chave-antiga)`);
      const proprio = proprios.get(tipo);
      if (!proprio) continue;
      if ((o.onde ?? "mao") === "mao" && !vaiNaMao(proprio))
        aviso("diretora-de-arte", `cena ${i + 1}: "${tipo}" é grande para a mão (${proprio.cm} cm): ponha "onde": "ao-lado"`);
      if (o.onde === "ao-lado" && metadeNaTela(proprio) > 160)
        aviso("diretora-de-arte", `cena ${i + 1}: "${tipo}" ao lado fica mais largo que os objetos do kit e pode cobrir a pessoa; confira na prévia (ou use o selo)`);
    }
  });
}

// ---- Objetos de apoio, marca na testa e QR (26/11/2026) ----
{
  const qrDoRoteiro = (peca as Record<string, unknown>).qr as { texto?: string } | undefined;
  const site = existsSync("marca/marca.json") ? String((JSON.parse(readFileSync("marca/marca.json", "utf8")) as { site?: string }).site ?? "").trim() : "";
  if (qrDoRoteiro && !qrDoRoteiro.texto && !site) erro("roteirista", "qr sem texto e a marca sem site: ponha o endereço em qr.texto (o QR não aparece)");
  cenas.forEach((cena, i) => {
    const extra = cena as Record<string, unknown> & {
      objetos?: Array<{ quem?: string }>;
      testa?: Record<string, string>;
      qr?: { texto?: string };
    };
    for (const o of extra.objetos ?? [])
      if (o.quem && !ids.includes(o.quem)) erro("diretora-de-arte", `cena ${i + 1}: objeto com "${o.quem}", que não está no elenco (${ids.join(", ")})`);
    for (const id of Object.keys(extra.testa ?? {}))
      if (!ids.includes(id)) erro("diretora-de-arte", `cena ${i + 1}: testa de "${id}", que não está no elenco (${ids.join(", ")})`);
    if (extra.qr && !extra.qr.texto && !qrDoRoteiro?.texto && !site) erro("roteirista", `cena ${i + 1}: qr sem endereço (nem qr.texto nem o site da marca)`);
    const cartao = (peca as Record<string, unknown>).cartao as { entra?: number; sai?: number } | undefined;
    if (extra.qr && (extra.notificacao || (cartao && i >= (cartao.entra ?? 0) && i <= (cartao.sai ?? -1))))
      aviso("diretora-de-arte", `cena ${i + 1}: o QR divide o alto da tela com a notificação ou o cartão; confira na prévia se nada se cobre`);
  });
}

// ---- Objetos: o celular e a luz do aviso ----
// Luz acesa sem ninguém com o celular (defeito que a crítica deixava passar). Quem
// senta sem a cama, o sofá ou o painel na frente ganha uma poltrona (26/11/2026)
cenas.forEach((cena, i) => {
  const poses = [...Object.entries(cena.estados ?? {}), ...ids.filter((id) => cena[id]).map((id) => [id, cena[id] as Estado] as const)];
  if (cena.luz && !poses.some(([, e]) => e?.pose === "celular" || e?.pose === "sentado"))
    erro("diretora-de-arte", `cena ${i + 1}: tem "luz" mas ninguém está com o celular (pose celular ou sentado); a luz acenderia numa mão vazia`);
});

// ---- Animação 2D: ações, cenário, combinações que quebram e ritmo (27/11/2026) ----
// O dono reclamou de cenário que troca rápido demais, celular e objeto que somem, boneco
// parado falando e "quatro braços". O molde agora evita os saltos; aqui o roteiro que
// pede o impossível volta para quem escreveu.
{
  type Acao2D = { quem?: string; em?: string; vez?: number; pose?: string; expressao?: string; acao?: string };
  type CenaComDirecao = Cena & { acoes?: Acao2D[]; cenario?: string; noite?: boolean; objetos?: Array<{ quem?: string; tipo?: string; onde?: string }>; camera?: string; foco?: string };
  const cenas2d = cenas as CenaComDirecao[];
  // A linha do tempo como no molde: onde começa cada fala e o tempo de cada palavra
  type Narr = { duracaoSeg: number; legendas: Array<{ texto: string; inicioMs: number; fimMs: number }> };
  let quadro = CONVERSA.inicio;
  const linha2d = cenas2d.map((cena) => {
    const inicio = quadro;
    const narr = cena.narracao as Narr | undefined;
    const palavrasDaFala = narr
      ? narr.legendas.map((l) => ({ texto: l.texto, inicio: inicio + Math.round((l.inicioMs / 1000) * FPS) }))
      : estimarPalavras(cena.fala ?? "").map((p) => ({ texto: p.texto, inicio: inicio + p.inicio }));
    const duracao = quadrosDaFalaConversa(cena as Parameters<typeof quadrosDaFalaConversa>[0]);
    quadro += duracao + CONVERSA.entreFalas;
    return { cena, inicio, duracao, palavras: palavrasDaFala };
  });
  const seg = (q: number) => (q / FPS).toFixed(1).replace(".", ",");
  const elencoDoRoteiro = (peca.elenco ?? []) as Array<{ id: string; tipo?: string; desenho?: { corpo?: string; figurinos?: string[] } }>;
  const temDesenho = (id: string) => Boolean(elencoDoRoteiro.find((p) => p.id === id)?.desenho);

  // Desenho próprio com mangas ou braços no corpo: o kit tira (senão sai com quatro braços), mas a designer corrige
  for (const p of elencoDoRoteiro) {
    for (const corpo of [p.desenho?.corpo, ...(p.desenho?.figurinos ?? [])].filter(Boolean) as string[]) {
      const { tirados } = corpoSemBracos(corpo);
      if (tirados) aviso("designer-de-personagens", `"${p.id}": o corpo do desenho tem ${tirados} pedaço(s) de manga/braço fora do tronco; o kit tira na hora (os braços são do kit), mas redesenhe o corpo sem mangas (src/componentes/personagens/desenho/GUIA.md)`);
    }
  }

  // As ações na palavra
  const POSES_COM_CELULAR = ["celular", "celular-baixo", "sentado"];
  const posesPorPessoa = new Map<string, string>();
  cenas2d.forEach((cena, i) => {
    for (const id of ids) {
      const e = estadoNa(cena, id);
      if (e?.pose) posesPorPessoa.set(id, e.pose);
      if (e?.expressao && !expressaoDoRoteiro(e.expressao)) erro("diretora-de-arte", `cena ${i + 1}: estados.${id}: expressão "${e.expressao}" não existe (${EXPRESSOES.join(", ")})`);
    }
    const legendas = linha2d[i].palavras.map((w) => normalizar(w.texto));
    for (const a of cena.acoes ?? []) {
      if (!a.quem || !ids.includes(a.quem)) erro("diretora-de-arte", `cena ${i + 1}: ação de "${a.quem}", que não está no elenco (${ids.join(", ")})`);
      if (!a.pose && !a.acao && !a.expressao) erro("diretora-de-arte", `cena ${i + 1}: ação sem pose, acao nem expressao (em "${a.em}")`);
      if (a.pose && !(POSES_DO_ROTEIRO as readonly string[]).includes(a.pose)) erro("diretora-de-arte", `cena ${i + 1}: pose "${a.pose}" não existe (${POSES_DO_ROTEIRO.join(", ")})`);
      if (a.expressao && !expressaoDoRoteiro(a.expressao)) erro("diretora-de-arte", `cena ${i + 1}: expressão "${a.expressao}" não existe (${EXPRESSOES.join(", ")})`);
      if (a.acao && !(ACOES as readonly string[]).includes(a.acao)) erro("diretora-de-arte", `cena ${i + 1}: acao "${a.acao}" não existe (${ACOES.join(", ")})`);
      const alvo = normalizar(a.em ?? "");
      const achou =
        alvo === "inicio" || alvo === "fim" || legendas.filter((w) => w === alvo || (alvo.length >= 4 && w.startsWith(alvo))).length >= (a.vez ?? 1);
      if (!alvo || !achou)
        erro("diretora-de-arte", `cena ${i + 1}: a ação de "${a.quem}" está na palavra "${a.em}", que não está na fala ("${cena.fala}"); use uma palavra da fala, "inicio" ou "fim"`);
      const antes = posesPorPessoa.get(a.quem ?? "") ?? "normal";
      // Com o celular na mão: celular, celular-baixo (28/11/2026: dava falso aviso) ou sentado com ele
      if (a.acao === "guardar-celular" && !POSES_COM_CELULAR.includes(antes))
        aviso("diretora-de-arte", `cena ${i + 1}: "${a.quem}" guarda o celular, mas não está com ele (pose ${antes})`);
      if (a.acao === "levantar" && antes !== "sentado" && antes !== "sentado-livre")
        aviso("diretora-de-arte", `cena ${i + 1}: "${a.quem}" levanta, mas não está sentado`);
      if (ids.length === 2 && (a.acao === "andar-meio" || (a.acao === "andar-direita" && a.quem === ids[0]) || (a.acao === "andar-esquerda" && a.quem === ids[1])))
        aviso("diretora-de-arte", `cena ${i + 1}: "${a.quem}" anda (${a.acao}) para o lado de quem está na cena e passa por cima dele; com dois na cena, use "andar-perto" ou "andar-longe"`);
      if (a.acao === "costas" && a.quem && temDesenho(a.quem))
        aviso("diretora-de-arte", `cena ${i + 1}: "${a.quem}" tem desenho próprio, que não tem as costas desenhadas: ele só vira de lado (use "virar")`);
      if (cena.luz && (a.acao === "guardar-celular" || a.acao === "baixar-celular"))
        erro("diretora-de-arte", `cena ${i + 1}: a luz do aviso acende no celular, e "${a.quem}" guarda o celular na mesma fala; tire a ação ou a luz`);
      // A pose que a ação deixa (como no molde, direcao.ts): baixar o celular deixa celular-baixo,
      // e quem guarda depois está com ele na mão
      const deixa =
        a.pose ??
        { "pegar-celular": "celular", "baixar-celular": "celular-baixo", "guardar-celular": "normal", levantar: "normal" }[a.acao ?? ""] ??
        (a.acao === "cair-sentado" ? (antes === "celular" || antes === "sentado" ? "sentado" : "sentado-livre") : undefined);
      if (deixa) posesPorPessoa.set(a.quem ?? "", deixa);
    }
    // Quem anda (ou volta) nesta fala: a câmera fica aberta, mesmo com close pedido
    if (cena.camera && cena.camera !== "aberto" && (cena.acoes ?? []).some((a) => a.acao?.startsWith("andar") || a.acao === "voltar"))
      aviso("diretora-de-arte", `cena ${i + 1}: camera "${cena.camera}" com alguém andando; o molde usa o plano aberto (quem anda precisa do quadro inteiro)`);
    for (const id of ids) {
      const m = cena.meio?.[id];
      if (m?.pose) posesPorPessoa.set(id, m.pose);
    }
  });

  // Abraço só com duas pessoas
  if (ids.length < 2 && cenas2d.some((c) => ids.some((id) => estadoNa(c, id)?.pose === "abraco")))
    erro("diretora-de-arte", 'pose "abraco" com uma pessoa só na cena (não tem quem abraçar)');

  // Objeto na mão e mãos ocupadas: o objeto encolhe e some enquanto as duas mãos estão ocupadas
  {
    const comObjeto = new Set<string>();
    cenas2d.forEach((cena, i) => {
      for (const o of cena.objetos ?? []) {
        if ((o.onde ?? "mao") !== "mao" || !o.quem) continue;
        if (o.tipo === "nenhum") comObjeto.delete(o.quem);
        else comObjeto.add(o.quem);
      }
      for (const id of comObjeto) {
        const poses = [estadoNa(cena, id)?.pose, cena.meio?.[id]?.pose, ...(cena.acoes ?? []).filter((a) => a.quem === id).map((a) => a.pose)].filter(Boolean) as string[];
        const ambas = poses.find((p) => (MAOS_OCUPADAS[p]?.length ?? 0) >= 2);
        if (ambas)
          aviso("diretora-de-arte", `cena ${i + 1}: "${id}" segura um objeto e faz a pose "${ambas}" (as duas mãos ocupadas): o objeto some enquanto ela dura; use uma pose com uma mão livre ou ponha o objeto "ao-lado"`);
      }
    });
  }

  // Cenário: no máximo 3 trocas, cada lugar com tempo para ser visto
  {
    const MAXIMO_DE_TROCAS = 3;
    const trocas = trocasDeCenario(linha2d.map((l) => ({ cena: l.cena, inicio: l.inicio })), (peca as Record<string, unknown>).cenario as string ?? "atelie");
    const pedidas: Array<{ i: number; em: number; cenario: string }> = [];
    let atual = ((peca as Record<string, unknown>).cenario as string) ?? "atelie";
    linha2d.forEach((l, i) => {
      if (l.cena.cenario && l.cena.cenario !== atual) {
        if (i > 0) pedidas.push({ i, em: l.inicio, cenario: l.cena.cenario });
        atual = l.cena.cenario;
      }
    });
    if (pedidas.length > MAXIMO_DE_TROCAS)
      erro("diretora-de-arte", `${pedidas.length} trocas de cenário (até ${MAXIMO_DE_TROCAS} num vídeo curto): troca demais confunde; junte as falas no mesmo lugar`);
    const fimDasFalas = linha2d.length ? linha2d[linha2d.length - 1].inicio + linha2d[linha2d.length - 1].duracao : 0;
    const marcos = [{ i: 0, em: 0, cenario: "(início)" }, ...pedidas, { i: cenas2d.length, em: fimDasFalas, cenario: "(fim)" }];
    for (let k = 1; k < marcos.length - 1; k++) {
      const quanto = marcos[k + 1].em - marcos[k].em;
      const falas = marcos[k + 1].i - marcos[k].i;
      if (quanto < MINIMO_NO_CENARIO)
        erro("diretora-de-arte", `cena ${marcos[k].i + 1}: o cenário "${marcos[k].cenario}" fica só ${seg(quanto)} s na tela (mínimo ${seg(MINIMO_NO_CENARIO)} s; menos que isso pisca e o molde adia a troca): tire a troca ou mantenha o lugar por mais falas`);
      else if (quanto < 5 * FPS && falas < 3)
        aviso("diretora-de-arte", `cena ${marcos[k].i + 1}: o cenário "${marcos[k].cenario}" fica ${seg(quanto)} s (${falas} fala(s)); o ideal é 3 falas ou 5 s em cada lugar`);
    }
    const adiadas = pedidas.length - trocas.filter((t) => t.mudouLugar).length;
    if (adiadas > 0) aviso("diretora-de-arte", `${adiadas} troca(s) de cenário rápida(s) demais: o molde adia para a fala seguinte`);
  }

  // Ritmo: mais de ~4 s sem nada mudando na tela (pose, expressão, ação, câmera ou lugar)
  {
    const fixa = (peca as Record<string, unknown>).camera === "fixa";
    const mudancas: number[] = [0];
    let antes: Record<string, string> = {};
    linha2d.forEach(({ cena, inicio, palavras }, i) => {
      const agora: Record<string, string> = {};
      for (const id of ids) {
        const e = estadoNa(cena, id);
        agora[id] = e ? `${e.pose}/${e.expressao}` : (antes[id] ?? "");
      }
      if (i === 0 || !fixa || ids.some((id) => agora[id] !== antes[id]) || cena.cenario || cena.camera) mudancas.push(inicio);
      antes = agora;
      if (cena.meio && Object.keys(cena.meio).length) mudancas.push(palavras[Math.floor(palavras.length / 2)]?.inicio ?? inicio);
      for (const a of cena.acoes ?? []) {
        const alvo = normalizar(a.em ?? "");
        const w = palavras.find((p) => normalizar(p.texto) === alvo || (alvo.length >= 4 && normalizar(p.texto).startsWith(alvo)));
        mudancas.push(alvo === "fim" ? inicio + linha2d[i].duracao : (w?.inicio ?? inicio));
      }
      // Fala longa no mesmo plano: a câmera só respira
      if (!cena.acoes?.length && !cena.meio && linha2d[i].duracao > 4 * FPS)
        aviso("diretora-de-arte", `cena ${i + 1}: fala de ${seg(linha2d[i].duracao)} s sem nenhuma ação: ponha 1 ou 2 "acoes" na palavra certa (ex.: { "quem": "${cena.quem ?? ids[0]}", "em": "<palavra>", "pose": "explicando" })`);
    });
    const fim = linha2d.length ? linha2d[linha2d.length - 1].inicio + linha2d[linha2d.length - 1].duracao : 0;
    mudancas.push(fim);
    mudancas.sort((a, b) => a - b);
    let maior = 0;
    let onde = 0;
    for (let k = 1; k < mudancas.length; k++)
      if (mudancas[k] - mudancas[k - 1] > maior) {
        maior = mudancas[k] - mudancas[k - 1];
        onde = mudancas[k - 1];
      }
    const cenaDoBuraco = linha2d.filter((l) => l.inicio <= onde).length;
    if (maior > 7 * FPS) erro("diretora-de-arte", `${seg(maior)} s sem nenhuma mudança na tela (a partir da cena ${cenaDoBuraco}): ponha "acoes", "meio" ou mude a pose/expressão`);
    else if (maior > 4 * FPS) aviso("diretora-de-arte", `${seg(maior)} s sem nenhuma mudança na tela (a partir da cena ${cenaDoBuraco}): ponha uma ação na palavra forte`);
  }
}

// ---- Narração: ou todas as falas, ou nenhuma ----
const narradas = cenas.filter((c) => c.narracao).length;
if (narradas > 0 && narradas < cenas.length) erro("producao", `só ${narradas} de ${cenas.length} falas narradas: rode o narrar de novo`);

// ---- Capa e post ----
if (!peca.capa?.titulo) erro("diretora-de-arte", "falta capa.titulo");
else if (palavras(peca.capa.titulo) > 6) erro("diretora-de-arte", `capa.titulo com ${palavras(peca.capa.titulo)} palavras (até 6)`);
if (peca.capa?.titulo && peca.capa.destaque && !peca.capa.titulo.includes(peca.capa.destaque)) {
  erro("diretora-de-arte", `capa.destaque "${peca.capa.destaque}" não está no título da capa`);
}
if (!peca.post?.titulo || !peca.post.legenda) erro("roteirista", "falta post.titulo ou post.legenda");
else {
  if (tamanho(peca.post.titulo) > 70) erro("roteirista", `post.titulo com ${tamanho(peca.post.titulo)} caracteres (até 70)`);
  const hashtags = peca.post.legenda.match(/#\p{L}[\p{L}\p{N}_]*/gu) ?? [];
  if (hashtags.length > 5) erro("roteirista", `${hashtags.length} hashtags na legenda (até 5)`);
}

// ---- Texto de exemplo e marca ----
const tudo = JSON.stringify({ ...peca, cenas: cenas.map(({ narracao: _n, ...resto }) => resto), elenco: undefined });
if (/sua ?marca|@suamarca|lorem ipsum/i.test(tudo)) erro("roteirista", 'texto de exemplo ("Sua Marca", "@suamarca") no roteiro');
// Cenário repetido: os lugares dos últimos 3 vídeos (coluna Cenários do episodios.md
// do canal). Erro quando o canal pede para não repetir; aviso nos outros (28/11/2026)
{
  const pastaDoCanal = (() => {
    const i = process.argv.indexOf("--canal");
    if (i > 0 && process.argv[i + 1]) return process.argv[i + 1];
    if (!existsSync("canais")) return "";
    const comRegistro = readdirSync("canais").filter((p) => existsSync(`canais/${p}/episodios.md`));
    return comRegistro.length === 1 ? `canais/${comRegistro[0]}` : "";
  })();
  const registro = pastaDoCanal && existsSync(`${pastaDoCanal}/episodios.md`) ? readFileSync(`${pastaDoCanal}/episodios.md`, "utf8") : "";
  const linhas = registro.split("\n").filter((l) => l.startsWith("|"));
  const cabecalho = linhas[0]?.split("|").map((c) => c.trim()) ?? [];
  const coluna = cabecalho.indexOf("Cenários");
  if (coluna > 0) {
    const recentes = new Set(
      linhas
        .slice(2)
        .slice(-3)
        .flatMap((l) => (l.split("|")[coluna] ?? "").split(",").map((c) => c.trim()))
        .filter((c) => c && c !== "-"),
    );
    const id = (c: unknown) => (typeof c === "string" ? c : c && typeof c === "object" && "id" in c ? String((c as { id: unknown }).id) : "");
    const p = peca as { cenario?: unknown; cenas?: Array<{ cenario?: unknown; lugar?: unknown }> };
    const usados = [...new Set([id(p.cenario), ...(p.cenas ?? []).flatMap((c) => [id(c.cenario), id(c.lugar)])].filter(Boolean))];
    const repetidos = usados.filter((c) => recentes.has(c));
    const naoRepete = existsSync(`${pastaDoCanal}/canal-postai.md`) && /repetir cen[aá]rio|nenhum se repete|n[aã]o repet\w* (o )?cen[aá]rio/i.test(readFileSync(`${pastaDoCanal}/canal-postai.md`, "utf8"));
    if (repetidos.length) (naoRepete ? erro : aviso)("roteirista", `cenário repetido dos últimos 3 vídeos: ${repetidos.join(", ")} (troque por um lugar que não saiu, veja a coluna Cenários do episodios.md)`);
  }
  // Personagem repetido: quando o canal pede ("repetir personagem dos últimos 4"), o nome de
  // quem está no elenco não pode estar no título nem no tema dos últimos 4 vídeos (28/11/2026)
  const textoDoCanal = pastaDoCanal && existsSync(`${pastaDoCanal}/canal-postai.md`) ? readFileSync(`${pastaDoCanal}/canal-postai.md`, "utf8") : "";
  if (/repetir personagem/i.test(textoDoCanal) && linhas.length > 2) {
    const ultimos = linhas.slice(2).slice(-4).join(" ").toLowerCase();
    const nomes = ((peca as { elenco?: Array<{ nome?: string }> }).elenco ?? []).map((p) => p.nome ?? "").filter((n) => n.length > 2);
    const vistos = nomes.filter((n) => new RegExp(`(^|[^\\p{L}])${n.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^\\p{L}]|$)`, "u").test(ultimos));
    if (vistos.length) erro("roteirista", `personagem dos últimos 4 vídeos: ${vistos.join(", ")} (o canal pede um personagem diferente a cada vídeo; veja o episodios.md)`);
  }
}
// Como o vídeo termina: a frase na luz só quando o dono escolheu (public/marca/fim.json)
if (peca.molde === "Conversa" || peca.molde === "Mundo3D") {
  const fimEscolhido = existsSync("public/marca/fim.json") ? (JSON.parse(readFileSync("public/marca/fim.json", "utf8")) as { fim?: string }).fim : undefined;
  const temFinal = Boolean((peca as { final?: unknown }).final);
  if (fimEscolhido === "luz" && !temFinal)
    erro("roteirista", 'o dono escolheu terminar na frase na luz: ponha "final" { frase, linha, botao (pedindo para seguir) }');
  if (fimEscolhido !== "luz" && temFinal)
    aviso("roteirista", 'o "final" (frase na luz) não sai: o dono não escolheu terminar na luz (o vídeo acaba no cartão do fim)');
}
if (existsSync("marca/marca.json")) {
  const marca = JSON.parse(readFileSync("marca/marca.json", "utf8")) as { nome?: string; logo?: string | null };
  if (!marca.nome || /^sua marca$/i.test(marca.nome)) erro("producao", "a marca do canal não foi baixada: rode npm run canal -- canais/<canal>");
  if (!marca.logo) aviso("producao", "sem logo: o balão e o cartão do fim usam a inicial do nome");
}

// ---- Resultado ----
resultado();
