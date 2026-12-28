// Trechos da Bíblia ("Gênesis 16:13", "Gn 14:14", "Gênesis 19:1–11", "Gênesis 5:28–9:17",
// "Mateus 2", "Gênesis 10–11:9") lidos de um texto, para o conferir comparar o trecho do
// roteiro novo com o que já está no registro de episódios (episodios.md).
//
// Por quê (28/12/2026): no canal da Bíblia a mesma história saiu duas vezes (Agar em 19 e
// 21/12, as estrelas de Abrão em 18 e 26/12, os magos voltando por outro caminho duas vezes
// na fila). A regra "nunca repetir trecho já postado ou na fila" existia, mas dependia de a
// equipe ler o registro com atenção.

/** Um trecho: livro e o intervalo, com cada versículo como capítulo × 1000 + versículo. */
export type Trecho = { livro: string; de: number; ate: number; texto: string };

const LIVROS: Array<[string, string[]]> = [
  ["Gênesis", ["genesis", "gn", "gen"]],
  ["Êxodo", ["exodo", "ex"]],
  ["Levítico", ["levitico", "lv"]],
  ["Números", ["numeros", "nm"]],
  ["Deuteronômio", ["deuteronomio", "dt"]],
  ["Josué", ["josue", "js"]],
  ["Juízes", ["juizes", "jz"]],
  ["Rute", ["rute", "rt"]],
  ["1 Samuel", ["1 samuel", "1samuel", "1 sm", "1sm"]],
  ["2 Samuel", ["2 samuel", "2samuel", "2 sm", "2sm"]],
  ["1 Reis", ["1 reis", "1reis", "1 rs", "1rs"]],
  ["2 Reis", ["2 reis", "2reis", "2 rs", "2rs"]],
  ["1 Crônicas", ["1 cronicas", "1cronicas", "1 cr", "1cr"]],
  ["2 Crônicas", ["2 cronicas", "2cronicas", "2 cr", "2cr"]],
  ["Esdras", ["esdras", "ed"]],
  ["Neemias", ["neemias", "ne"]],
  ["Ester", ["ester", "et"]],
  ["Jó", ["jo"]], // sem acento, "jo" fica igual ao "Jo" de João: o original decide
  ["Salmos", ["salmos", "salmo", "sl"]],
  ["Provérbios", ["proverbios", "pv"]],
  ["Eclesiastes", ["eclesiastes", "ec"]],
  ["Isaías", ["isaias", "is"]],
  ["Jeremias", ["jeremias", "jr"]],
  ["Ezequiel", ["ezequiel", "ez"]],
  ["Daniel", ["daniel", "dn"]],
  ["Jonas", ["jonas", "jn"]],
  ["Mateus", ["mateus", "mt"]],
  ["Marcos", ["marcos", "mc"]],
  ["Lucas", ["lucas", "lc"]],
  ["João", ["joao"]],
  ["Atos", ["atos", "at"]],
  ["Romanos", ["romanos", "rm"]],
  ["Hebreus", ["hebreus", "hb"]],
  ["Apocalipse", ["apocalipse", "ap"]],
];

const semAcento = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const PELO_NOME = new Map<string, string>();
for (const [nome, apelidos] of LIVROS) for (const a of apelidos) PELO_NOME.set(a, nome);
// A busca é feita no texto sem acento e em minúsculas (do mesmo tamanho do original)
const nomes = [...PELO_NOME.keys()].sort((a, b) => b.length - a.length).map((n) => n.replace(/ /g, "\\s?"));
const REF = new RegExp(
  `(?<![\\p{L}\\d])(${nomes.join("|")})\\.?\\s+(\\d{1,3})(?:[:.](\\d{1,3}))?(?:\\s*[-–—]\\s*(\\d{1,3})(?:[:.](\\d{1,3}))?)?(?![\\p{L}\\d])`,
  "giu",
);

const FIM_DO_CAPITULO = 999;

/** Todos os trechos citados num texto, na ordem em que aparecem. */
export function trechosDoTexto(texto: string): Trecho[] {
  const achados: Trecho[] = [];
  const fonte = texto.normalize("NFC");
  // Sem acento cada letra continua uma letra só: as posições valem para o original
  const plano = semAcento(fonte);
  for (const m of plano.matchAll(REF)) {
    const original = fonte.slice(m.index, m.index + m[0].length);
    const nome = m[1].replace(/\s+/g, " ");
    const livro = nome === "jo" ? (/^jó/i.test(original) ? "Jó" : "João") : PELO_NOME.get(nome);
    if (!livro) continue;
    const cap = Number(m[2]);
    const vers = m[3] === undefined ? undefined : Number(m[3]);
    // Abreviação curta sem versículo ("ex 2", "at 3") é mais texto comum que referência
    if (nome.replace(/^\d\s?/, "").length <= 3 && vers === undefined) continue;
    const a = m[4] === undefined ? undefined : Number(m[4]);
    const b = m[5] === undefined ? undefined : Number(m[5]);
    let de: number;
    let ate: number;
    if (vers === undefined) {
      // "Gênesis 14" ou "Gênesis 10–11:9" / "Gênesis 10–11"
      de = cap * 1000 + 1;
      ate = a === undefined ? cap * 1000 + FIM_DO_CAPITULO : b === undefined ? a * 1000 + FIM_DO_CAPITULO : a * 1000 + b;
    } else if (a === undefined) {
      de = ate = cap * 1000 + vers;
    } else if (b === undefined) {
      // "16:1-16": versículos do mesmo capítulo
      de = cap * 1000 + vers;
      ate = cap * 1000 + a;
    } else {
      // "5:28–9:17": outro capítulo
      de = cap * 1000 + vers;
      ate = a * 1000 + b;
    }
    if (ate < de) continue;
    achados.push({ livro, de, ate, texto: original.trim() });
  }
  return achados;
}

export const seCruzam = (x: Trecho, y: Trecho) => x.livro === y.livro && x.de <= y.ate && y.de <= x.ate;

/** Quantos versículos o trecho cobre (capítulo inteiro conta como "grande"). */
const tamanho = (t: Trecho) => (Math.floor(t.de / 1000) === Math.floor(t.ate / 1000) ? t.ate - t.de + 1 : 1000);

export type LinhaDoRegistro = { data: string; formato: string; titulo: string; tema: string };

/** As linhas da tabela "Registro" do episodios.md. */
export function linhasDoRegistro(registro: string): LinhaDoRegistro[] {
  const linhas = registro.split("\n").filter((l) => l.startsWith("|"));
  const cabecalho = linhas[0]?.split("|").map((c) => semAcento(c.trim())) ?? [];
  const col = (nome: string) => cabecalho.indexOf(nome);
  const [cData, cFormato, cTitulo, cTema] = [col("data"), col("formato"), col("titulo"), col("tema")];
  if (cTema < 0) return [];
  return linhas.slice(2).map((l) => {
    const c = l.split("|").map((x) => x.trim());
    return { data: c[cData] ?? "", formato: c[cFormato] ?? "", titulo: c[cTitulo] ?? "", tema: c[cTema] ?? "" };
  });
}

export type Repeticao = { grave: boolean; texto: string };

/**
 * O trecho do roteiro contra o registro. Série/avulso que cruza outra série ou avulso é
 * repetição (a série segue de onde parou). Dica que cruza outra dica ou um trecho curto
 * (até 4 versículos) também. Dica dentro de um trecho longo já contado é o formato do canal
 * (um detalhe do texto), mas vai como aviso, com o tema daquele vídeo, para a revisora
 * conferir que o detalhe não é o ponto principal dele.
 */
export function repeticoesDoTrecho(trechos: Trecho[], ehDica: boolean, registro: LinhaDoRegistro[]): Repeticao[] {
  const saida: Repeticao[] = [];
  for (const linha of registro) {
    const dela = trechosDoTexto(linha.tema);
    const linhaEhDica = /dica/i.test(linha.formato) || /^\s*dica\b/i.test(linha.tema);
    for (const t of trechos) {
      const cruzou = dela.find((d) => seCruzam(t, d));
      if (!cruzou) continue;
      const onde = `${linha.data} "${linha.titulo}" (${cruzou.texto})`;
      const grave = ehDica ? linhaEhDica || tamanho(cruzou) <= 4 : !linhaEhDica;
      if (grave) saida.push({ grave, texto: `o trecho ${t.texto} já saiu em ${onde}: escolha outro trecho (o canal nunca repete trecho já postado ou na fila)` });
      else if (ehDica)
        saida.push({ grave, texto: `o trecho ${t.texto} já foi contado em ${onde}. Tema daquele vídeo: "${linha.tema.slice(0, 220)}". A dica só vale se o detalhe NÃO for o ponto principal dele; senão, escolha outro detalhe` });
      break;
    }
  }
  return saida;
}
