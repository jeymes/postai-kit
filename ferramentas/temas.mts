// A pesquisa da cacadora-de-temas (09/12/2026): o que as pessoas procuram e
// quanta concorrência cada tema tem, SEM a API do YouTube (a cota do Postaí
// fica livre). Roda no Claude da rotina, nunca no servidor do Postaí: só lê
// páginas e listas públicas, devagar, sem login e sem cookie (decisão do dono
// em 09/12/2026). Nada daqui é guardado: os números servem só para escolher.
//
// Uso (o idioma vem do .postai-idioma do canal; --idioma it troca):
//   npm run temas -- buscas "<semente>" ...      o autocompletar do YouTube com as
//                                                 palavras de pergunta (até 6 sementes;
//                                                 --fundo também com cada letra, e
//                                                 --contexto "<palavra do nicho>" junto)
//   npm run temas -- buscas --google "<semente>"  o mesmo, no autocompletar do Google
//   npm run temas -- alta                         as buscas em alta hoje no país (Google Trends)
//   npm run temas -- youtube "<tema>" ...         a concorrência de cada tema no YouTube
//                                                 (até 15; uma página por tema, com pausa).
//                                                 No Canal dark mede vídeo longo; nos outros,
//                                                 curto (--longo ou --short troca)
import { existsSync, readFileSync } from "node:fs";
import {
  PAIS_DO_IDIOMA,
  PERGUNTAS_DO_IDIOMA,
  concorrencia,
  dadosDaPagina,
  emAltaDoRss,
  falaDoAssunto,
  normalizar,
  palavrasDoAssunto,
  sugestoesDoAutocompletar,
  videosDaBusca,
  type IdiomaDosTemas,
} from "./temas-youtube.ts";

const NAVEGADOR = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const MAX_SEMENTES = 6;
const MAX_TEMAS = 15;
const MAX_LINHAS = 30;
const PAUSA_YOUTUBE_MS = 2500;
const PAUSA_AUTOCOMPLETAR_MS = 400;

const args = process.argv.slice(2);
const comando = args[0];
const opcao = (nome: string) => {
  const i = args.indexOf(nome);
  return i === -1 ? undefined : args[i + 1];
};
const doCanal = existsSync(".postai-idioma") ? readFileSync(".postai-idioma", "utf8").trim() : "";
const pedido = opcao("--idioma") ?? doCanal;
const idioma: IdiomaDosTemas = pedido in PAIS_DO_IDIOMA ? (pedido as IdiomaDosTemas) : "pt";
const pais = PAIS_DO_IDIOMA[idioma];
// O formato do canal: o Canal dark faz vídeo longo; a Animação e os carrosséis, curto
const canal = existsSync(".postai-canal") ? readFileSync(".postai-canal", "utf8").trim() : "";
const formato: "longo" | "short" = args.includes("--short") ? "short" : args.includes("--longo") ? "longo" : canal === "dark" ? "longo" : "short";
const termos = args.slice(1).filter((a, i, todos) => !a.startsWith("--") && todos[i - 1] !== "--idioma");

const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const formatar = (n: number) =>
  n >= 1e6 ? `${(n / 1e6).toFixed(1)} mi` : n >= 1e3 ? `${Math.round(n / 1e3)} mil` : String(n);

async function ler(url: string, aceitar = "text/html") {
  const resposta = await fetch(url, {
    headers: { "User-Agent": NAVEGADOR, "Accept-Language": "en-US,en;q=0.9", Accept: aceitar },
    signal: AbortSignal.timeout(20_000),
  });
  if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
  return resposta.text();
}

/** Sem acesso à rede (a nuvem pode barrar um site): avisa e sai sem erro, para a agente seguir pela web */
function semAcesso(onde: string, erro: unknown, dica: string): never {
  console.log(`SEM ACESSO a ${onde} (${erro instanceof Error ? erro.message : String(erro)}). ${dica}`);
  process.exit(0);
}

function uso(): never {
  console.error(
    'Uso: npm run temas -- buscas "<semente>" ... [--google] [--fundo --contexto "<palavra>"] | alta | youtube "<tema>" ... [--longo|--short]  [--idioma pt|en|es|it|fr|de]',
  );
  process.exit(1);
}

if (comando === "buscas") {
  if (!termos.length) uso();
  const google = args.includes("--google");
  // --fundo: também a semente com cada letra (a, b, c...): acha as buscas do meio da cauda
  const fundo = args.includes("--fundo");
  // --contexto "bíblia": no --fundo, a palavra do nicho vai junto ("noé bíblia a"), para não vir o
  // rum Matusalém nem o jogador chamado Noé
  const contexto = opcao("--contexto");
  const sementes = termos.slice(0, MAX_SEMENTES);
  if (termos.length > MAX_SEMENTES) console.log(`(só as ${MAX_SEMENTES} primeiras sementes)`);
  console.log(`O que as pessoas procuram no ${google ? "Google" : "YouTube"} (${idioma}, ${pais}): o autocompletar mostra buscas reais e frequentes.\n`);
  const vistas = new Set<string>();
  for (const semente of sementes) {
    const assunto = palavrasDoAssunto(semente);
    const linhas: string[] = [];
    // A pergunta antes ("perché Sansone") e depois ("Sansone perché"): cada língua acha num jeito
    const pedidos = [
      { q: semente },
      ...PERGUNTAS_DO_IDIOMA[idioma].flatMap((p) => [{ q: `${p} ${semente}` }, { q: `${semente} ${p}` }]),
      ...(fundo ? [..."abcdefghijklmnopqrstuvwz"].map((letra) => ({ q: `${semente}${contexto ? ` ${contexto}` : ""} ${letra}` })) : []),
    ];
    let respondeu = false;
    for (const { q } of pedidos) {
      const url =
        `https://suggestqueries.google.com/complete/search?client=firefox${google ? "" : "&ds=yt"}` +
        `&hl=${idioma}&gl=${pais}&q=${encodeURIComponent(q)}`;
      let sugestoes: string[] = [];
      try {
        sugestoes = sugestoesDoAutocompletar(JSON.parse(await ler(url, "application/json")));
        respondeu = true;
      } catch (erro) {
        if (!respondeu && q === semente) semAcesso("o autocompletar do Google", erro, "Pesquise as dúvidas pelo WebSearch.");
      }
      for (const sugestao of sugestoes) {
        const chave = sugestao.toLowerCase();
        // Só o que fala da semente (o autocompletar às vezes foge do assunto)
        if (vistas.has(chave) || chave === semente.toLowerCase() || !falaDoAssunto(sugestao, assunto)) continue;
        vistas.add(chave);
        // É pergunta só se a sugestão tem a palavra de pergunta (o Google às vezes a tira)
        const ehPergunta = PERGUNTAS_DO_IDIOMA[idioma].some((p) => ` ${normalizar(chave)} `.includes(` ${normalizar(p)} `));
        linhas.push(`  ${ehPergunta ? "?" : "-"} ${sugestao}`);
      }
      await esperar(PAUSA_AUTOCOMPLETAR_MS);
    }
    // As perguntas primeiro, e no máximo 30 por semente (o --fundo trazia 250 linhas, quase tudo fora do nicho)
    const ordenadas = linhas.sort((a, b) => (a.startsWith("  ?") === b.startsWith("  ?") ? 0 : a.startsWith("  ?") ? -1 : 1));
    console.log(
      `"${semente}": ${linhas.length} busca(s)${linhas.length ? (linhas.length > MAX_LINHAS ? ` (mostro ${MAX_LINHAS})` : "") : " (ninguém procura assim: tente outra palavra)"}`,
    );
    if (linhas.length) console.log(ordenadas.slice(0, MAX_LINHAS).join("\n"));
    console.log("");
  }
  console.log(
    '"?" = uma pergunta que as pessoas fazem (ótimo para gancho e título). Leve as melhores para o npm run temas -- youtube. ' +
      "Poucas buscas não quer dizer tema ruim (o autocompletar só mostra o que muita gente digita): confirme a procura na web.",
  );
} else if (comando === "alta") {
  let xml = "";
  try {
    xml = await ler(`https://trends.google.com/trending/rss?geo=${pais}`, "application/rss+xml");
  } catch (erro) {
    semAcesso("o Google Trends", erro, "Procure as notícias e datas do nicho pelo WebSearch.");
  }
  const itens = emAltaDoRss(xml);
  console.log(`Buscas em alta hoje no Google (${pais}), as mais procuradas primeiro. Use só o que cabe no nicho do canal (a maioria não cabe: tudo bem).\n`);
  for (const item of itens) console.log(`- ${item.busca} (${item.trafego || "?"})${item.noticias.length ? `: ${item.noticias.join(" | ")}` : ""}`);
} else if (comando === "youtube") {
  if (!termos.length) uso();
  const temas = termos.slice(0, MAX_TEMAS);
  if (termos.length > MAX_TEMAS) console.log(`(só os ${MAX_TEMAS} primeiros temas)`);
  console.log(`A concorrência de cada tema no YouTube (${idioma}, ${pais}, vídeo ${formato === "longo" ? "longo: só os vídeos longos contam" : "curto: shorts e vídeos contam"}): a página pública de resultados, sem login. Leva uns ${Math.ceil((temas.length * PAUSA_YOUTUBE_MS) / 1000) + temas.length * 2} s.\n`);
  const resultado: ReturnType<typeof concorrencia>[] = [];
  for (const [i, tema] of temas.entries()) {
    if (i) await esperar(PAUSA_YOUTUBE_MS);
    let html = "";
    try {
      html = await ler(`https://www.youtube.com/results?search_query=${encodeURIComponent(tema)}&hl=en&gl=${pais}`);
    } catch (erro) {
      if (i === 0)
        semAcesso("o YouTube", erro, `Estime a concorrência pelo WebSearch (site:youtube.com "${tema}"): quantos vídeos, de quando.`);
      console.log(`"${tema}": a página não abriu (${erro instanceof Error ? erro.message : erro}); pulei.\n`);
      continue;
    }
    const dados = dadosDaPagina(html);
    if (!dados) {
      if (i === 0) semAcesso("o YouTube", new Error("a página veio sem os resultados"), `Estime pelo WebSearch (site:youtube.com "${tema}").`);
      console.log(`"${tema}": a página veio sem os resultados; pulei.\n`);
      continue;
    }
    const videos = videosDaBusca(dados);
    const c = concorrencia(tema, videos, formato);
    resultado.push(c);
    const assunto = palavrasDoAssunto(tema);
    const exemplos = videos.filter((v) => falaDoAssunto(v.titulo, assunto)).slice(0, 4);
    console.log(
      `"${tema}": ${c.sinal}, nota ${c.nota}/10 — ${c.disputam} disputam (${c.longos} vídeo(s) + ${c.shorts} short(s)), ${c.recentes} do último ano; ${c.vizinhos} do assunto em volta; ` +
        `${c.lidos} resultado(s) lido(s); ` +
        `procura de até ${formatar(c.procuraPorMes)} views/mês` +
        (c.maisNovoMeses !== null ? `; o mais novo tem ${c.maisNovoMeses < 1 ? "menos de 1 mês" : Math.round(c.maisNovoMeses) === 1 ? "1 mês" : `${Math.round(c.maisNovoMeses)} meses`}` : ""),
    );
    for (const v of exemplos)
      console.log(
        `    ${v.short ? "[short] " : ""}${v.titulo.slice(0, 90)} — ${v.views === null ? "?" : formatar(v.views)} views, ${v.idadeMeses === null ? "?" : v.idadeMeses < 1 ? "<1 mês" : `${Math.round(v.idadeMeses)} meses`}`,
      );
    console.log("");
  }
  if (resultado.length > 1) {
    console.log("Do melhor para o pior (nota):");
    for (const c of [...resultado].sort((a, b) => b.nota - a.nota)) console.log(`  ${c.nota.toFixed(1)}  ${c.sinal.padEnd(13)} ${c.termo}`);
  }
  console.log(
    "\nSinais: LEITURA FALHOU = a página veio com poucos resultados (meça de novo com outras palavras, ou estime pela web); LACUNA = procura e pouco vídeo deste ângulo (ótimo; às vezes o público vê o assunto em volta e ninguém respondeu esta pergunta); INEXPLORADO = nenhum vídeo (bom só se o autocompletar ou a web mostram procura); " +
      "BOM = espaço para mais um; DISPUTADO = muita gente fazendo; BATIDO = fuja; POUCA PROCURA = quase ninguém assiste. " +
      "Os números são só para escolher: não escreva views nem números do YouTube na pauta.",
  );
} else uso();
