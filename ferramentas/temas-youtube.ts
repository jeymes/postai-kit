// A pesquisa de temas da cacadora-de-temas (09/12/2026), sem a API do YouTube:
// o que as pessoas procuram (o autocompletar do YouTube e do Google e o Google
// Trends do país) e quanta concorrência um tema já tem (a página pública de
// resultados do YouTube, lida devagar, sem login e sem cookie; decisão do dono
// em 09/12/2026, a mesma da caçada de canais dark). Aqui ficam só as contas,
// sem rede: o ferramentas/temas.mts busca e chama estas funções.

export type IdiomaDosTemas = "pt" | "en" | "es" | "it" | "fr" | "de";

/** O país de cada idioma (o gl do YouTube e o geo do Google Trends) */
export const PAIS_DO_IDIOMA: Record<IdiomaDosTemas, string> = { pt: "BR", en: "US", es: "MX", it: "IT", fr: "FR", de: "DE" };

/** As palavras de pergunta de cada língua: o autocompletar com elas mostra as dúvidas de verdade */
export const PERGUNTAS_DO_IDIOMA: Record<IdiomaDosTemas, string[]> = {
  pt: ["por que", "como", "o que", "quem", "quando", "verdade sobre", "segredo"],
  en: ["why", "how", "what", "who", "when", "truth about", "secret"],
  es: ["por qué", "cómo", "qué", "quién", "cuándo", "verdad sobre", "secreto"],
  it: ["perché", "come", "cosa", "chi", "quando", "verità su", "segreto"],
  fr: ["pourquoi", "comment", "qu'est-ce", "qui", "quand", "vérité sur", "secret"],
  de: ["warum", "wie", "was", "wer", "wann", "wahrheit über", "geheimnis"],
};

export type VideoDaBusca = {
  id?: string;
  titulo: string;
  canal?: string;
  views: number | null;
  idadeMeses: number | null;
  duracaoSeg: number | null;
  short: boolean;
};

/** O ytInitialData da página de resultados (null se a página mudou ou veio vazia) */
export function dadosDaPagina(html: string): unknown | null {
  const m = html.match(/var ytInitialData = (\{.*?\});<\/script>/s) ?? html.match(/ytInitialData"\]\s*=\s*(\{.*?\});/s);
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
}

/** "30,539 views", "1.2M views", "2.5K views", "No views" → número (com hl=en) */
export function numeroDeViews(texto: string | undefined): number | null {
  if (!texto) return null;
  const t = texto.trim().toLowerCase();
  if (/^no views/.test(t)) return 0;
  // "2.5K views", "2.5 million views" (o texto de acessibilidade dos shorts escreve por extenso)
  const m = t.match(/([\d.,]+)\s*(k|m|b|thousand|million|billion)?\s*views?/);
  if (!m) return null;
  const u = m[2]?.[0];
  const mult = u === "k" || u === "t" ? 1e3 : u === "m" ? 1e6 : u === "b" ? 1e9 : 1;
  const base = m[2] ? Number(m[1].replace(/,/g, "")) : Number(m[1].replace(/[.,]/g, ""));
  return Number.isFinite(base) ? Math.round(base * mult) : null;
}

/** "3y ago", "3 years ago", "Streamed 2 months ago", "2w ago", "5 days ago" → meses */
export function mesesDaIdade(texto: string | undefined): number | null {
  if (!texto) return null;
  const m = texto.toLowerCase().match(/(\d+)\s*(years?|y|months?|mo|weeks?|w|days?|d|hours?|h|minutes?|min|m|seconds?|s)\b\s*ago/);
  if (!m) return null;
  const n = Number(m[1]);
  const u = m[2];
  if (/^y/.test(u)) return n * 12;
  if (/^mo/.test(u) || u === "months" || u === "month") return n;
  if (/^w/.test(u)) return n / 4.3;
  if (/^d/.test(u)) return n / 30;
  return 0;
}

/** "27:41" ou "1:02:03" → segundos */
export function segundosDaDuracao(texto: string | undefined): number | null {
  if (!texto || !/^\d+(:\d{2}){1,2}$/.test(texto.trim())) return null;
  return texto
    .trim()
    .split(":")
    .reduce((total, parte) => total * 60 + Number(parte), 0);
}

type Obj = Record<string, unknown>;
const ehObj = (o: unknown): o is Obj => typeof o === "object" && o !== null;
const texto = (o: unknown): string | undefined => {
  if (!ehObj(o)) return undefined;
  if (typeof o.simpleText === "string") return o.simpleText;
  if (typeof o.content === "string") return o.content;
  if (Array.isArray(o.runs)) return o.runs.map((r) => (ehObj(r) ? String(r.text ?? "") : "")).join("");
  return undefined;
};
/** Todos os textos "content" de dentro de um objeto (os metadados do lockup) */
function conteudos(o: unknown, saida: string[] = []): string[] {
  if (Array.isArray(o)) o.forEach((x) => conteudos(x, saida));
  else if (ehObj(o)) {
    if (typeof o.content === "string") saida.push(o.content);
    Object.values(o).forEach((v) => conteudos(v, saida));
  }
  return saida;
}

/** Os vídeos e shorts da página de resultados, na ordem em que aparecem */
export function videosDaBusca(dados: unknown): VideoDaBusca[] {
  const videos: VideoDaBusca[] = [];
  const vistos = new Set<string>();
  const anda = (o: unknown) => {
    if (Array.isArray(o)) return o.forEach(anda);
    if (!ehObj(o)) return;
    const v = o.videoRenderer;
    if (ehObj(v)) {
      const id = typeof v.videoId === "string" ? v.videoId : undefined;
      if (!id || !vistos.has(id)) {
        if (id) vistos.add(id);
        videos.push({
          id,
          titulo: texto(v.title) ?? "",
          canal: texto(v.ownerText),
          views: numeroDeViews(texto(v.viewCountText)),
          idadeMeses: mesesDaIdade(texto(v.publishedTimeText)),
          duracaoSeg: segundosDaDuracao(texto(v.lengthText)),
          short: false,
        });
      }
      return;
    }
    const s = o.shortsLockupViewModel;
    if (ehObj(s)) {
      const meta = ehObj(s.overlayMetadata) ? s.overlayMetadata : {};
      // As views ficam no texto de baixo ou, às vezes, só no texto de acessibilidade ("Título, 363 views, 4 hours ago - play Short")
      const acessivel = typeof s.accessibilityText === "string" ? s.accessibilityText : "";
      const segundo = texto(meta.secondaryText) ?? acessivel;
      videos.push({
        titulo: texto(meta.primaryText) ?? acessivel.replace(/,\s*[\d.,]+\s*\S*\s*views?,.*$/i, ""),
        views: numeroDeViews(segundo),
        idadeMeses: mesesDaIdade(segundo),
        duracaoSeg: null,
        short: true,
      });
      return;
    }
    const l = o.lockupViewModel;
    if (ehObj(l) && ehObj(l.metadata)) {
      // O formato novo do YouTube para vídeos (às vezes no lugar do videoRenderer)
      const id = typeof l.contentId === "string" ? l.contentId : undefined;
      const tipo = String(l.contentType ?? "");
      if (!/VIDEO/.test(tipo) || (id && vistos.has(id))) return;
      if (id) vistos.add(id);
      const textos = conteudos(l.metadata);
      const meta = ehObj(l.metadata.lockupMetadataViewModel) ? l.metadata.lockupMetadataViewModel : {};
      videos.push({
        id,
        titulo: texto(meta.title) ?? textos[0] ?? "",
        views: numeroDeViews(textos.find((t) => /views?$/i.test(t.trim()))),
        idadeMeses: mesesDaIdade(textos.find((t) => /ago$/i.test(t.trim()))),
        duracaoSeg: null,
        short: false,
      });
      return;
    }
    Object.values(o).forEach(anda);
  };
  anda(dados);
  return videos;
}

// Palavras que não dizem o assunto (em todas as línguas do kit)
const VAZIAS = new Set(
  (
    "a o as os um uma uns umas de do da dos das e em no na nos nas por para pra com sem que se seu sua como mais " +
    "the of and to in on for with an is are was what why how who when this that your you " +
    "el la los las un una de del y en por para con que su sus como más " +
    "il lo gli le un una di del della dei delle e in per con che come più " +
    "le la les un une de du des et en pour avec que qui comme plus " +
    "der die das ein eine und in mit von für zu den dem des wie was " +
    // Palavras de enfeite do título ("a verdadeira história de..."): não dizem o assunto
    "historia storia story history histoire geschichte verdade verdadeira vera vero true real verdad vrai wahre"
  ).split(" "),
);

/** Sem acento e sem pontuação, em minúsculas */
export const normalizar = (t: string) =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/**
 * As palavras que dizem o assunto do termo (sem as vazias), sem as 2 últimas
 * letras (no mínimo 4): o plural e o gênero passam ("forza" acha "forze",
 * "abandonado" acha "abandonados").
 */
export function palavrasDoAssunto(termo: string): string[] {
  return [
    ...new Set(
      normalizar(termo)
        .split(" ")
        .filter((p) => p.length > 1 && !VAZIAS.has(p))
        .map((p) => (p.length <= 4 ? p : p.slice(0, Math.max(4, p.length - 2)))),
    ),
  ];
}

/** Quantas palavras do assunto o título tem (0 a 1) */
export function parteDoAssunto(titulo: string, assunto: string[]): number {
  if (!assunto.length) return 0;
  const palavras = normalizar(titulo).split(" ");
  return assunto.filter((a) => palavras.some((p) => p.startsWith(a))).length / assunto.length;
}

/** O título fala do assunto? Pelo menos 60% das palavras do assunto aparecem nele */
export const falaDoAssunto = (titulo: string, assunto: string[]) => assunto.length > 0 && parteDoAssunto(titulo, assunto) >= 0.6 - 1e-9;

/**
 * As palavras que decidem se um título é do tema: as 3 mais específicas (as
 * mais longas). Numa pergunta comprida ("por que Deus se arrependeu de ter feito
 * o homem"), exigir quase todas as palavras deixava tudo de fora e dava LACUNA falsa.
 */
export function principaisDoAssunto(termo: string): string[] {
  const todas = palavrasDoAssunto(termo);
  return todas.length <= 3 ? todas : [...todas].sort((a, b) => b.length - a.length).slice(0, 3);
}

export type Concorrencia = {
  termo: string;
  /** Resultados que a página trouxe com as views lidas */
  lidos: number;
  /** Os que disputam o tema no formato do canal (com views de verdade, ou novos) */
  disputam: number;
  /** Desses, quantos são vídeos longos e quantos são shorts */
  longos: number;
  shorts: number;
  /** Desses, quantos saíram no último ano */
  recentes: number;
  /** Vídeos do assunto mais largo (ex.: "Sansão" em "como Sansão morreu"), mas não deste ângulo */
  vizinhos: number;
  /** A procura por mês: a média dos 3 mais vistos (views ÷ meses no ar) */
  procuraPorMes: number;
  /** A idade, em meses, do mais novo que disputa (null se não há) */
  maisNovoMeses: number | null;
  /** 0 a 10: muita procura e pouca concorrência = nota alta */
  nota: number;
  sinal: "LEITURA FALHOU" | "INEXPLORADO" | "LACUNA" | "BOM" | "DISPUTADO" | "BATIDO" | "POUCA PROCURA";
};

const limitar = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n));
const media = (lista: number[]) => (lista.length ? lista.reduce((a, b) => a + b, 0) / lista.length : 0);

/**
 * Quanta concorrência o termo tem no YouTube e quanta procura os vídeos dele
 * mostram, no formato do canal: o Canal dark (longo) mede pelos vídeos longos
 * (um short novo com muitas views não é procura para vídeo de 10 minutos); a
 * Animação e os carrosséis (short) medem pelos shorts e vídeos juntos.
 * Só disputa quem tem público (um short com 3 views não é concorrente) ou é novo
 * demais para julgar. A procura é a média dos 3 mais vistos por mês (um viral
 * sozinho não puxa o tema). Um tema sem vídeo dá INEXPLORADO, e a procura vem do
 * autocompletar e da web. Página com poucos resultados lidos: LEITURA FALHOU.
 */
export function concorrencia(termo: string, videos: VideoDaBusca[], formato: "longo" | "short" = "longo"): Concorrencia {
  const assunto = principaisDoAssunto(termo);
  const piso = formato === "short" ? 1000 : 300;
  const lidos = videos.filter((v) => v.views !== null);
  const temPublico = (v: VideoDaBusca) => v.views !== null && (v.views >= piso || (v.idadeMeses !== null && v.idadeMeses <= 1));
  const doFormato = (lista: VideoDaBusca[]) => lista.filter((v) => (formato === "longo" ? !v.short : true) && temPublico(v));
  const disputam = doFormato(videos.filter((v) => falaDoAssunto(v.titulo, assunto)));
  // O assunto mais largo (metade das palavras, ao menos uma): mostra se o tema em volta tem público
  const vizinhos = doFormato(
    videos.filter((v) => !falaDoAssunto(v.titulo, assunto) && parteDoAssunto(v.titulo, assunto) >= Math.max(0.5, 1 / Math.max(1, assunto.length)) - 1e-9),
  );
  const recentesDe = (lista: VideoDaBusca[]) => lista.filter((v) => v.idadeMeses !== null && v.idadeMeses <= 12).length;
  const recentes = recentesDe(disputam);
  const top3 = (lista: VideoDaBusca[]) =>
    media(
      lista
        .map((v) => (v.views as number) / Math.max(1, v.idadeMeses ?? 12))
        .sort((a, b) => b - a)
        .slice(0, 3),
    );
  // Sem vídeo deste ângulo, a procura vem do assunto em volta, pela metade (é indireta)
  const procuraPorMes = Math.round(disputam.length ? top3(disputam) : top3(vizinhos) / 2);
  const idades = disputam.map((v) => v.idadeMeses).filter((m): m is number => m !== null);
  const maisNovoMeses = idades.length ? Math.round(Math.min(...idades) * 10) / 10 : null;
  // Procura: 100 views/mês → 0; 100 mil/mês → 1 (escala de log)
  const procura = limitar((Math.log10(1 + procuraPorMes) - 2) / 3);
  // Concorrência: os que disputam (até 20) e, pesando mais, os do último ano (até 10)
  const saturacaoDe = (lista: VideoDaBusca[]) => limitar(recentesDe(lista) / 10) * 0.6 + limitar(lista.length / 20) * 0.4;
  // O assunto em volta lotado também pesa (metade): quem já viu "a história de Sansão" talvez não procure "o que aconteceu com Sansão"
  const saturacao = Math.max(saturacaoDe(disputam), saturacaoDe(vizinhos) / 2);
  // A raiz dá peso à procura média (um tema bom num nicho pequeno não some da lista)
  const nota = Math.round(10 * Math.pow(procura, 0.7) * (1 - 0.75 * saturacao) * 10) / 10;
  const falhou = videos.length < 5 || lidos.length < videos.length / 2;
  const sinal: Concorrencia["sinal"] = falhou
    ? "LEITURA FALHOU"
    : disputam.length === 0
      ? vizinhos.length && procura >= 0.25
        ? "LACUNA"
        : "INEXPLORADO"
      : procura < 0.25
        ? "POUCA PROCURA"
        : disputam.length >= 12 && recentes >= 6
          ? "BATIDO"
          : disputam.length <= 6 && recentes <= 2
            ? "LACUNA"
            : saturacao >= 0.5
              ? "DISPUTADO"
              : "BOM";
  return {
    termo,
    lidos: lidos.length,
    disputam: disputam.length,
    longos: disputam.filter((v) => !v.short).length,
    shorts: disputam.filter((v) => v.short).length,
    recentes,
    vizinhos: vizinhos.length,
    procuraPorMes,
    maisNovoMeses,
    nota: falhou ? 0 : nota,
    sinal,
  };
}

/** As sugestões do autocompletar (["termo", ["sugestão", ...], ...]) */
export function sugestoesDoAutocompletar(json: unknown): string[] {
  return Array.isArray(json) && Array.isArray(json[1]) ? json[1].filter((s): s is string => typeof s === "string") : [];
}

/** As buscas em alta do Google Trends (o RSS do país): título e o tráfego aproximado */
export function emAltaDoRss(xml: string): Array<{ busca: string; trafego: string; noticias: string[] }> {
  const itens = xml.split("<item>").slice(1);
  const tira = (t: string) =>
    t
      .replace(/<!\[CDATA\[|\]\]>/g, "")
      .replace(/&amp;/g, "&")
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&quot;/g, '"')
      .trim();
  return itens.map((item) => ({
    busca: tira(item.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? ""),
    trafego: tira(item.match(/<ht:approx_traffic>([\s\S]*?)<\/ht:approx_traffic>/)?.[1] ?? ""),
    noticias: [...item.matchAll(/<ht:news_item_title>([\s\S]*?)<\/ht:news_item_title>/g)].map((m) => tira(m[1])).slice(0, 2),
  }));
}
