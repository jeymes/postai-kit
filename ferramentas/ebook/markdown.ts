// Lê o Markdown do ebook (só o pedaço que o README explica) e devolve as partes:
// os dados da capa (o cabeçalho entre ---), as seções (# Título) e os blocos de
// cada seção. Feito à mão para não depender de pacote: é pouca coisa e a sintaxe
// é nossa (caixas :::pratica, :::teste, :::plano...).

export type Bloco =
  | { t: "p"; html: string }
  | { t: "h2"; html: string; texto: string }
  | { t: "h3"; html: string }
  | { t: "ul"; itens: string[] }
  | { t: "ol"; inicio: number; itens: string[] }
  | { t: "check"; itens: Array<{ feito: boolean; html: string }> }
  | { t: "quote"; html: string }
  | { t: "tabela"; cabecalho: string[]; linhas: string[][]; alinhar: Array<"esq" | "centro" | "dir"> }
  | { t: "img"; src: string; legenda: string }
  | { t: "hr" }
  | { t: "quebra" }
  | { t: "caixa"; tipo: TipoDeCaixa; titulo: string; opcoes: Record<string, string>; blocos: Bloco[] }
  | { t: "teste"; titulo: string; escala: Array<{ rotulo: string; pontos: number }>; perguntas: string[]; resultados: Array<{ de: number; ate: number; html: string }>; texto: Bloco[] }
  | { t: "plano"; titulo: string; grupos: Array<{ titulo: string; dias: Array<{ n: number; html: string }> }>; texto: Bloco[] };

export const TIPOS_DE_CAIXA = ["pratica", "dica", "erro", "exercicio", "citacao", "resumo", "numero", "nota", "passos"] as const;
export type TipoDeCaixa = (typeof TIPOS_DE_CAIXA)[number];

export type TipoDeSecao = "capitulo" | "intro" | "bonus" | "final";

export type Secao = {
  tipo: TipoDeSecao;
  titulo: string;
  /** a frase curta da abertura do capítulo */
  promessa: string;
  /** imagem só deste capítulo (senão vem da marca) */
  imagem: string;
  /** o texto pequeno acima do título (ex.: "Antes de começar") */
  rotulo: string;
  blocos: Bloco[];
};

export type Documento = {
  meta: Record<string, string>;
  secoes: Secao[];
  avisos: string[];
};

// ---------- Texto dentro da linha ----------

export function escapar(texto: string): string {
  return texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** **negrito**, *itálico*, ==marca-texto==, `código`, [link](url) e quebra com \ no fim. */
export function emLinha(texto: string): string {
  const guardados: string[] = [];
  const guardar = (html: string) => {
    guardados.push(html);
    return `\u0000${guardados.length - 1}\u0000`;
  };
  let s = texto.replace(/`([^`]+)`/g, (_, c: string) => guardar(`<code>${escapar(c)}</code>`));
  // Lacuna para escrever (___ ou \_\_\_) e caracteres escapados com \ (\* \_ \= ...)
  s = s.replace(/(?:\\_|_){3,}/g, () => guardar('<span class="lacuna"></span>'));
  s = s.replace(/\\([\\`*_{}[\]()#+\-.!|=~"'])/g, (_, c: string) => guardar(escapar(c)));
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, rotulo: string, url: string) =>
    guardar(`<a href="${escapar(url)}">${emLinha(rotulo)}</a>`),
  );
  // Aspas e apóstrofos tipográficos (“ ” ’), antes de escapar
  s = s.replace(/(^|[\s([{—–-])"/g, "$1\u201C").replace(/"/g, "\u201D").replace(/(^|[\s([{—–-])'/g, "$1\u2018").replace(/'/g, "\u2019");
  s = escapar(s);
  s = s.replace(/\*\*([^*]+?)\*\*/g, "<strong>$1</strong>").replace(/__([^_]+?)__/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\*)/g, "$1<em>$2</em>").replace(/(^|[^_\w])_([^_\s][^_]*?)_(?!\w)/g, "$1<em>$2</em>");
  s = s.replace(/==([^=]+?)==/g, "<mark>$1</mark>");
  s = s.replace(/ -- /g, " – ").replace(/---/g, "—");
  s = s.replace(/\\$/gm, "<br>");
  return s.replace(/\u0000(\d+)\u0000/g, (_, i: string) => guardados[Number(i)]);
}

// ---------- Cabeçalho (front matter) ----------

function lerCabecalho(linhas: string[]): { meta: Record<string, string>; resto: string[] } {
  const meta: Record<string, string> = {};
  if (linhas[0]?.trim() !== "---") return { meta, resto: linhas };
  let i = 1;
  for (; i < linhas.length && linhas[i].trim() !== "---"; i++) {
    const m = linhas[i].match(/^([\w-]+)\s*:\s*(.*)$/);
    if (m) meta[normalizarChave(m[1])] = m[2].trim().replace(/^["'](.*)["']$/, "$1");
  }
  return { meta, resto: linhas.slice(i + 1) };
}

function normalizarChave(chave: string): string {
  return chave
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/-/g, "_");
}

// ---------- Blocos ----------

const TABELA_SEPARADOR = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

function celulas(linha: string): string[] {
  return linha
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split(/(?<!\\)\|/)
    .map((c) => c.trim().replace(/\\\|/g, "|"));
}

function eInicioDeBloco(linha: string): boolean {
  return (
    /^\s*$/.test(linha) ||
    /^#{1,3}\s/.test(linha) ||
    /^\s*[-*+]\s/.test(linha) ||
    /^\s*\d+[.)]\s/.test(linha) ||
    /^>/.test(linha) ||
    /^:::/.test(linha) ||
    /^\s*\|/.test(linha) ||
    /^!\[/.test(linha) ||
    /^(\*\*\*|---|___)\s*$/.test(linha) ||
    /^\[\[quebra\]\]\s*$/i.test(linha)
  );
}

/** Lê as linhas de opção (chave: valor) do começo de uma caixa ou seção. */
function lerOpcoes(linhas: string[], chaves: string[]): { opcoes: Record<string, string>; resto: string[] } {
  const opcoes: Record<string, string> = {};
  let i = 0;
  while (i < linhas.length && linhas[i].trim() === "") i++;
  for (; i < linhas.length; i++) {
    const m = linhas[i].match(/^([\wçãéíóú]+)\s*:\s*(.+)$/i);
    if (!m || !chaves.includes(normalizarChave(m[1]))) break;
    opcoes[normalizarChave(m[1])] = m[2].trim();
  }
  return { opcoes, resto: linhas.slice(i) };
}

export function lerBlocos(linhas: string[], avisos: string[]): Bloco[] {
  const blocos: Bloco[] = [];
  let i = 0;
  while (i < linhas.length) {
    const linha = linhas[i];
    if (/^\s*$/.test(linha)) {
      i++;
      continue;
    }

    // Caixa :::tipo Título ... :::
    const caixa = linha.match(/^:::\s*([\wçã]+)\s*(.*)$/i);
    if (caixa) {
      const tipo = normalizarChave(caixa[1]);
      const titulo = caixa[2].trim();
      const dentro: string[] = [];
      let profundidade = 1;
      i++;
      for (; i < linhas.length; i++) {
        if (/^:::\s*[\wçã]+/i.test(linhas[i])) profundidade++;
        else if (/^:::\s*$/.test(linhas[i])) {
          profundidade--;
          if (profundidade === 0) break;
        }
        dentro.push(linhas[i]);
      }
      if (profundidade !== 0) avisos.push(`A caixa ":::${tipo}" não foi fechada com ":::" numa linha sozinha.`);
      i++;
      blocos.push(lerCaixa(tipo, titulo, dentro, avisos));
      continue;
    }

    if (/^\[\[quebra\]\]\s*$/i.test(linha)) {
      blocos.push({ t: "quebra" });
      i++;
      continue;
    }

    const titulo = linha.match(/^(#{2,3})\s+(.+?)\s*#*\s*$/);
    if (titulo) {
      if (titulo[1].length === 2) blocos.push({ t: "h2", html: emLinha(titulo[2]), texto: titulo[2].replace(/[*_=`]/g, "") });
      else blocos.push({ t: "h3", html: emLinha(titulo[2]) });
      i++;
      continue;
    }

    if (/^(\*\*\*|---|___)\s*$/.test(linha)) {
      blocos.push({ t: "hr" });
      i++;
      continue;
    }

    const imagem = linha.match(/^!\[([^\]]*)\]\(([^)]+)\)\s*$/);
    if (imagem) {
      blocos.push({ t: "img", legenda: emLinha(imagem[1]), src: imagem[2].trim() });
      i++;
      continue;
    }

    if (/^>/.test(linha)) {
      const partes: string[] = [];
      for (; i < linhas.length && /^>/.test(linhas[i]); i++) partes.push(linhas[i].replace(/^>\s?/, ""));
      blocos.push({ t: "quote", html: partes.map(emLinha).join("<br>") });
      continue;
    }

    if (/^\s*\|/.test(linha) && i + 1 < linhas.length && TABELA_SEPARADOR.test(linhas[i + 1])) {
      const cabecalho = celulas(linha).map(emLinha);
      const alinhar = celulas(linhas[i + 1]).map((c) => (/^:-+:$/.test(c) ? "centro" : /-:$/.test(c) ? "dir" : "esq")) as Array<"esq" | "centro" | "dir">;
      const linhasDaTabela: string[][] = [];
      i += 2;
      for (; i < linhas.length && /^\s*\|/.test(linhas[i]); i++) linhasDaTabela.push(celulas(linhas[i]).map(emLinha));
      blocos.push({ t: "tabela", cabecalho, linhas: linhasDaTabela, alinhar });
      continue;
    }

    // Listas: - item, 1. item, - [ ] tarefa
    if (/^\s*([-*+]|\d+[.)])\s/.test(linha)) {
      const numerada = /^\s*\d+[.)]\s/.test(linha);
      const itens: string[] = [];
      const marcas: Array<boolean | null> = [];
      const inicio = numerada ? Number(linha.match(/\d+/)![0]) : 1;
      for (; i < linhas.length; i++) {
        const l = linhas[i];
        const item = l.match(/^\s*(?:[-*+]|\d+[.)])\s+(.*)$/);
        if (item && (/^\s*\d+[.)]\s/.test(l) === numerada)) {
          const tarefa = item[1].match(/^\[([ xX])\]\s+(.*)$/);
          marcas.push(tarefa ? tarefa[1].toLowerCase() === "x" : null);
          itens.push(tarefa ? tarefa[2] : item[1]);
        } else if (/^\s+\S/.test(l) && itens.length) {
          // continuação do item (linha recuada)
          itens[itens.length - 1] += " " + l.trim().replace(/^[-*+]\s+/, "");
        } else break;
      }
      if (!numerada && marcas.every((m) => m !== null)) blocos.push({ t: "check", itens: itens.map((h, k) => ({ feito: marcas[k] === true, html: emLinha(h) })) });
      else if (numerada) blocos.push({ t: "ol", inicio, itens: itens.map(emLinha) });
      else blocos.push({ t: "ul", itens: itens.map(emLinha) });
      continue;
    }

    // Parágrafo: junta as linhas até a próxima coisa diferente
    const partes = [linha.trim()];
    for (i++; i < linhas.length && !eInicioDeBloco(linhas[i]); i++) partes.push(linhas[i].trim());
    blocos.push({ t: "p", html: emLinha(partes.join("\n")).replace(/\n/g, " ") });
  }
  return blocos;
}

function lerCaixa(tipo: string, titulo: string, dentro: string[], avisos: string[]): Bloco {
  if (tipo === "teste") return lerTeste(titulo, dentro, avisos);
  if (tipo === "plano") return lerPlano(titulo, dentro, avisos);
  const conhecido = (TIPOS_DE_CAIXA as readonly string[]).includes(tipo);
  if (!conhecido) avisos.push(`Caixa desconhecida ":::${tipo}" (virou :::nota). Use uma destas: ${TIPOS_DE_CAIXA.join(", ")}, teste, plano.`);
  const { opcoes, resto } = lerOpcoes(dentro, ["linhas", "autor", "fonte", "valor", "rotulo"]);
  return { t: "caixa", tipo: (conhecido ? tipo : "nota") as TipoDeCaixa, titulo: emLinha(titulo), opcoes, blocos: lerBlocos(resto, avisos) };
}

function lerTeste(titulo: string, dentro: string[], avisos: string[]): Bloco {
  const { opcoes, resto } = lerOpcoes(dentro, ["escala"]);
  const escala = (opcoes.escala ?? "Nunca=0 | Às vezes=1 | Sempre=2").split("|").map((p) => {
    const [rotulo, pontos] = p.split("=").map((x) => x.trim());
    return { rotulo, pontos: Number(pontos) || 0 };
  });
  const perguntas: string[] = [];
  const resultados: Array<{ de: number; ate: number; html: string }> = [];
  const texto: string[] = [];
  for (const l of resto) {
    const pergunta = l.match(/^\s*[-*]\s+(.*)$/);
    const resultado = l.match(/^\s*resultado\s+(\d+)\s*(?:-|a|–|até)\s*(\d+)\s*:\s*(.+)$/i);
    if (resultado) resultados.push({ de: Number(resultado[1]), ate: Number(resultado[2]), html: emLinha(resultado[3]) });
    else if (pergunta) perguntas.push(emLinha(pergunta[1]));
    else texto.push(l);
  }
  if (perguntas.length === 0) avisos.push(`O teste "${titulo}" não tem perguntas (linhas começando com "- ").`);
  return { t: "teste", titulo: emLinha(titulo), escala, perguntas, resultados, texto: lerBlocos(texto, avisos) };
}

function lerPlano(titulo: string, dentro: string[], avisos: string[]): Bloco {
  const grupos: Array<{ titulo: string; dias: Array<{ n: number; html: string }> }> = [];
  const texto: string[] = [];
  let contador = 0;
  for (const l of dentro) {
    const grupo = l.match(/^#{2,3}\s+(.+)$/);
    const dia = l.match(/^\s*(?:dia\s+)?(\d+)\s*[.):|-]\s*(.+)$/i);
    if (grupo) grupos.push({ titulo: emLinha(grupo[1]), dias: [] });
    else if (dia) {
      if (!grupos.length) grupos.push({ titulo: "", dias: [] });
      contador = Number(dia[1]);
      grupos[grupos.length - 1].dias.push({ n: contador, html: emLinha(dia[2]) });
    } else if (/^\s*[-*]\s+(.+)$/.test(l)) {
      if (!grupos.length) grupos.push({ titulo: "", dias: [] });
      contador += 1;
      grupos[grupos.length - 1].dias.push({ n: contador, html: emLinha(l.replace(/^\s*[-*]\s+/, "")) });
    } else texto.push(l);
  }
  if (!grupos.some((g) => g.dias.length)) avisos.push(`O plano "${titulo}" não tem dias (linhas como "1. tarefa do dia").`);
  return { t: "plano", titulo: emLinha(titulo), grupos, texto: lerBlocos(texto, avisos) };
}

// ---------- Documento ----------

const ROTULOS: Record<TipoDeSecao, string> = { capitulo: "", intro: "Antes de começar", bonus: "Bônus", final: "Para terminar" };

export function lerDocumento(markdown: string): Documento {
  const avisos: string[] = [];
  const linhas = markdown.replace(/\r\n?/g, "\n").replace(/\t/g, "  ").split("\n");
  const { meta, resto } = lerCabecalho(linhas);
  if (!meta.titulo) avisos.push('Falta "titulo:" no cabeçalho (entre as linhas ---).');

  const secoes: Secao[] = [];
  let atual: { titulo: string; linhas: string[] } | null = null;
  const antes: string[] = [];
  const fechar = () => {
    if (!atual) return;
    const { opcoes, resto: corpo } = lerOpcoes(atual.linhas, ["tipo", "promessa", "imagem", "rotulo"]);
    const tipo = (["intro", "bonus", "final", "capitulo"].includes(normalizarChave(opcoes.tipo ?? "")) ? normalizarChave(opcoes.tipo!) : "capitulo") as TipoDeSecao;
    if (opcoes.tipo && tipo === "capitulo" && normalizarChave(opcoes.tipo) !== "capitulo")
      avisos.push(`"tipo: ${opcoes.tipo}" em "${atual.titulo}" não existe (use capitulo, intro, bonus ou final).`);
    secoes.push({
      tipo,
      titulo: atual.titulo,
      promessa: opcoes.promessa ? emLinha(opcoes.promessa) : "",
      imagem: opcoes.imagem ?? "",
      rotulo: opcoes.rotulo ?? ROTULOS[tipo],
      blocos: lerBlocos(corpo, avisos),
    });
  };
  for (const linha of resto) {
    const h1 = linha.match(/^#\s+(.+?)\s*#*\s*$/);
    if (h1) {
      fechar();
      atual = { titulo: h1[1], linhas: [] };
    } else if (atual) atual.linhas.push(linha);
    else antes.push(linha);
  }
  fechar();
  if (antes.some((l) => l.trim())) {
    // Texto antes do primeiro # vira uma introdução
    secoes.unshift({ tipo: "intro", titulo: meta.titulo_da_intro ?? "Antes de começar", promessa: "", imagem: "", rotulo: "Introdução", blocos: lerBlocos(antes, avisos) });
  }
  for (const s of secoes) {
    if (s.tipo === "capitulo" && !s.promessa) avisos.push(`O capítulo "${s.titulo}" não tem "promessa:" (a frase da abertura).`);
    if (s.blocos.length === 0) avisos.push(`A seção "${s.titulo}" está vazia.`);
  }
  if (!secoes.some((s) => s.tipo === "capitulo")) avisos.push("Nenhum capítulo (# Título) encontrado.");
  return { meta, secoes, avisos };
}
