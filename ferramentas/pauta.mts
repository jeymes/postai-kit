// A pauta: os próximos vídeos que o dono vê (e muda) no Postaí antes de a
// equipe fazer. O vídeo de hoje sai do topo dela.
//
// Uso:
//   npm run pauta
//       pega o próximo vídeo da pauta (fica "em produção" no Postaí) e grava
//       em canais/<canal>/pauta-de-hoje.md. Se a pauta estiver vazia, avisa.
//   npm run pauta -- --propor <arquivo.json>
//       grava os próximos vídeos propostos: [{ "titulo": "...", "resumo": "...", "porque"?: "..." }]
//       (até 10, na ordem em que devem sair), depois dos que já estão na pauta.
// Pauta vazia (09/12/2026): quem propõe é a cacadora-de-temas (o que está em alta
// e o que as pessoas perguntam e quase ninguém respondeu, dentro do nicho), com o
// porquê de cada ideia, que o dono vê no Postaí e a roteirista recebe.
// No canal de carrosséis (.postai-canal = carrossel, 24/11/2026), a pauta é a
// dos próximos carrosséis e as mensagens falam de carrossel.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resumirCampeoes, resumirComeco, resumirDesempenho, type Campeao, type VideoDaRetencao } from "./desempenho.ts";
import { exigirChave, ferramenta } from "./postai.ts";

exigirChave();
const args = process.argv.slice(2);
const canal = (existsSync(".postai-canal") ? readFileSync(".postai-canal", "utf8").trim() : "") || "canal";
const pasta = `canais/${canal === "dark" ? "dark" : canal === "carrossel" ? "carrossel" : "canal"}`;
const carrossel = canal === "carrossel";

function json(resposta: unknown) {
  return JSON.parse(typeof resposta === "string" ? resposta : JSON.stringify(resposta));
}

// Os números das redes do canal (28/12/2026): os últimos vídeos do YouTube (com o
// começo de cada um) e, na Animação, os do Instagram. Se falhar, segue sem.
async function contasDaRotina() {
  try {
    const rotina = json(await ferramenta("ver_rotina", { tipo: canal === "dark" ? "dark" : "animacao" })) as { contas?: string[] };
    return rotina.contas ?? [];
  } catch {
    return [];
  }
}
async function videosDoYouTube(contas: string[]): Promise<VideoDaRetencao[]> {
  try {
    if (carrossel) return [];
    const contaId = contas.find((c) => c.startsWith("youtube"));
    const resposta = json(await ferramenta("ver_retencao", { ultimos: 10, ...(contaId ? { contaId } : {}) })) as { videos?: VideoDaRetencao[] };
    return resposta.videos ?? [];
  } catch {
    return [];
  }
}
async function campeoesDoYouTube(contas: string[]): Promise<Campeao[]> {
  try {
    if (carrossel) return [];
    const contaId = contas.find((c) => c.startsWith("youtube"));
    const resposta = json(await ferramenta("ver_campeoes", contaId ? { contaId } : {})) as { campeoes?: Campeao[] };
    return resposta.campeoes ?? [];
  } catch {
    return [];
  }
}
async function videosDoInstagram(contas: string[]): Promise<VideoDaRetencao[]> {
  try {
    // O Canal dark (vídeo longo) não vai para o Instagram; o carrossel não é vídeo
    if (carrossel || canal === "dark") return [];
    const contaId = contas.find((c) => c.startsWith("instagram"));
    const resposta = json(await ferramenta("ver_views_do_instagram", { ultimos: 10, ...(contaId ? { contaId } : {}) })) as {
      videos?: Array<{ titulo: string | null; visualizacoes: number | null }>;
    };
    // Reels do Instagram são curtos: a duração entra só para o filtro do formato
    return (resposta.videos ?? []).map((v) => ({ ...v, duracaoSeg: 60 }));
  } catch {
    return [];
  }
}

const indice = args.indexOf("--propor");
if (indice !== -1) {
  const arquivo = args[indice + 1];
  if (!arquivo || !existsSync(arquivo)) {
    console.error("Uso: npm run pauta -- --propor <arquivo.json>");
    process.exit(1);
  }
  // O Postaí aceita resumo de até 400 letras: corta com "…" em vez de falhar (16/12/2026)
  const cortar = (texto: string, max: number) => (texto.length > max ? `${texto.slice(0, max - 1).trimEnd()}…` : texto);
  const propostos = (JSON.parse(readFileSync(arquivo, "utf8")) as Array<{ titulo: string; resumo?: string; porque?: string }>).map(
    ({ titulo, resumo, porque }) => ({ titulo, resumo: cortar(resumo ?? "", 400), ...(porque ? { porque: porque.slice(0, 400) } : {}) }),
  );
  const atuais = (json(await ferramenta("ver_pauta", {})) as { itens: Array<{ id: string; titulo: string; resumo: string; porque?: string }> }).itens;
  const itens = [...atuais.map(({ id, titulo, resumo, porque }) => ({ id, titulo, resumo, ...(porque ? { porque } : {}) })), ...propostos].slice(0, 10);
  console.log(await ferramenta("salvar_pauta", { itens }));
  process.exit(0);
}

// A estrategista (28/12/2026): 1 vez por semana, antes do vídeo, ela olha os
// números reais e decide o rumo. A marca do dia evita pedir de novo se ela falhar.
const hoje = new Date().toISOString().slice(0, 10);
let ajusteDaPlateia = "";
// A plateia só roda se o dono não desligou no Postaí (ausente = ligada)
let plateiaLigada = true;
try {
  const e = json(await ferramenta("ver_estrategia", {})) as {
    precisa?: boolean;
    plateiaLigada?: boolean;
    estrategia?: { ajustePlateia?: string } | null;
  };
  ajusteDaPlateia = e.estrategia?.ajustePlateia ?? "";
  plateiaLigada = e.plateiaLigada !== false;
  const marca = `${pasta}/.estrategia-pedida`;
  const jaPediu = existsSync(marca) && readFileSync(marca, "utf8").trim() === hoje;
  if (e.precisa && !carrossel && !jaPediu) {
    mkdirSync(pasta, { recursive: true });
    writeFileSync(marca, hoje);
    console.log(
      `ESTRATÉGIA DA SEMANA (antes do vídeo de hoje): rode source ferramentas/nuvem.sh && npm run andamento -- estrategista-do-canal trabalhando "Olhando os números da semana" e chame a estrategista-do-canal (canal ${pasta}). ` +
        `Ela roda npm run estrategia -- dados, decide o rumo e grava com npm run estrategia -- salvar conteudo/estrategia.json. Depois rode npm run andamento -- estrategista-do-canal feito "<o rumo em poucas palavras>" e npm run pauta de novo. Se ela falhar, siga mesmo assim: rode npm run pauta de novo (não pede outra vez hoje).`,
    );
    process.exit(0);
  }
} catch {
  // sem a estrategista, segue
}
mkdirSync(pasta, { recursive: true });
writeFileSync(
  `${pasta}/plateia-ajuste.md`,
  ajusteDaPlateia ? `# O ajuste da plateia (a estrategista, pelos números reais)\n\n${ajusteDaPlateia}\n` : "# O ajuste da plateia\n\nNenhum ainda.\n",
);
// A plateia (28/12/2026): antes de escrever, pessoas simuladas escolhem o título e o começo
const plateia = (quem: string, oque: string) =>
  !plateiaLigada
    ? ""
    : `PLATEIA (antes de ${quem} escrever): (1) rode source ferramentas/nuvem.sh && npm run andamento -- plateia-do-canal trabalhando "Testando o título e o começo"; ` +
  `(2) chame ${quem} SÓ para escrever conteudo/versoes.json com 3 versões bem diferentes (de ângulo e de promessa) do título e da primeira frase ${oque}, a partir de ${pasta}/pauta-de-hoje.md: [{"versao":"A","titulo":"...","comeco":"..."}, ...]; ` +
  `(3) chame a plateia-do-canal 4 vezes AO MESMO TEMPO, uma por grupo (fas, morno, fora, busca), dizendo o grupo e o canal ${pasta}: cada uma grava conteudo/plateia-<grupo>.json; ` +
  `(4) rode source ferramentas/nuvem.sh && npm run plateia e siga o que ele disser; (5) npm run andamento -- plateia-do-canal feito "<a versão que venceu, em poucas palavras>". ` +
  `Se algo da plateia falhar, siga sem ela: nunca pare por causa da plateia.\n`;

const { item, soTraducoes } = json(await ferramenta("pegar_da_pauta", {})) as {
  item: {
    titulo: string;
    resumo: string;
    porque?: string;
    jeito?: { videoId: string; titulo: string; texto: string };
    traducao?: { videoId: string; titulo: string; idioma: string };
  } | null;
  soTraducoes?: boolean;
};
// Canal em outra língua (a Linguista, 29/12/2026): só publica as traduções que
// ela põe na pauta; sem nenhuma, não há vídeo hoje (nada de cacadora-de-temas)
if (!item && soTraducoes) {
  console.log(
    "SEM VÍDEO HOJE: este canal só publica as traduções que a Linguista põe na pauta, e hoje não há nenhuma. Termine a execução sem fazer vídeo (não proponha temas).",
  );
  process.exit(0);
}
if (!item) {
  // O que está em alta no nicho (aba Nicho do Postaí), para a roteirista propor
  // a partir do que funciona no YouTube. Se falhar, segue sem.
  let nicho = "";
  try {
    // O canal de carrosséis não tem a aba Nicho
    if (carrossel) throw new Error("sem nicho");
    const { texto, temVideos } = json(await ferramenta("ver_nicho", { canal: canal === "dark" ? "dark" : "animacao" })) as {
      texto: string;
      temVideos: boolean;
    };
    if (temVideos) {
      mkdirSync(pasta, { recursive: true });
      writeFileSync(`${pasta}/nicho.md`, `${texto}\n`);
      nicho = ` Antes, a roteirista lê ${pasta}/nicho.md (o que está em alta no nicho no YouTube e as ideias que o dono viu): prefira assuntos e ganchos que funcionam lá, sem copiar título, capa ou roteiro de ninguém.`;
    }
  } catch {
    // sem o nicho, a pauta sai só da bíblia do canal
  }
  // O que já deu certo no canal (28/12/2026): os últimos vídeos do YouTube (e do
  // Instagram, na Animação), do melhor para o pior, para a caçadora repetir o
  // jeito dos que foram bem. Se falhar (sem a rede, sem a permissão), segue sem.
  let desempenho = "";
  const contas = await contasDaRotina();
  const formato = canal === "dark" ? "longo" : "curto";
  const texto = [
    resumirDesempenho(await videosDoYouTube(contas), formato),
    resumirDesempenho(await videosDoInstagram(contas), "curto", "Instagram"),
  ]
    .filter(Boolean)
    .join("\n");
  // Os campeões de todos os tempos: 2 das 5 ideias são irmãs deles
  const campeoes = resumirCampeoes(await campeoesDoYouTube(contas), formato, "caçadora");
  if (campeoes) {
    mkdirSync(pasta, { recursive: true });
    writeFileSync(`${pasta}/campeoes.md`, campeoes);
    desempenho += ` Antes, a cacadora-de-temas lê ${pasta}/campeoes.md (os campeões do canal): 2 das 5 ideias são irmãs deles, com tema novo.`;
  }
  if (texto) {
    mkdirSync(pasta, { recursive: true });
    writeFileSync(`${pasta}/desempenho.md`, texto);
    desempenho += ` Antes, a cacadora-de-temas lê ${pasta}/desempenho.md (os últimos vídeos do canal, do que foi melhor para o pior) e segue o jeito dos que foram bem.`;
  }
  const tipo = carrossel ? "carrossel" : canal === "dark" ? "Canal dark (vídeo longo)" : "Animação (vídeo curto)";
  const reserva = carrossel
    ? "a redatora-de-carrossel propõe 5 carrosséis que sigam o canal e os modelos ligados, com um resumo que diga o modelo"
    : "a roteirista propõe 5 vídeos que sigam o canal (título até 120 caracteres e um resumo de uma ou duas frases)";
  console.log(
    `PAUTA VAZIA${carrossel ? " (carrosséis)" : ""}. Rode npm run andamento -- cacadora-de-temas trabalhando "Procurando os próximos temas em alta" e chame a cacadora-de-temas ` +
      `(canal ${pasta}, tipo ${tipo}): ela pesquisa o que está em alta e o que as pessoas perguntam e quase ninguém respondeu, dentro do nicho, e grava 5 ideias com ` +
      `npm run pauta -- --propor conteudo/pauta-temas.json. Depois rode npm run andamento -- cacadora-de-temas feito "<os 5 temas em poucas palavras>" e npm run pauta de novo. ` +
      `Só se ela falhar (não gravou nada em uns 25 minutos): ${reserva}, grave em conteudo/pauta.json como [{"titulo", "resumo"}] e rode npm run pauta -- --propor conteudo/pauta.json.` +
      nicho.replace("a roteirista lê", "a cacadora-de-temas lê") +
      desempenho,
  );
  process.exit(0);
}
// O porquê da cacadora-de-temas: a pergunta que as pessoas fazem e o que falta no YouTube. A roteirista responde a ela.
function porqueDo(i: { porque?: string }) {
  return i.porque
    ? `\n## Por que este tema (a pesquisa da cacadora-de-temas)\n\n${i.porque}\n\nResponda no vídeo exatamente à dúvida que as pessoas têm, e use no título e no gancho o jeito como elas perguntam.\n`
    : "";
}
mkdirSync(pasta, { recursive: true });
// A tradução de um vídeo de outro canal (a Linguista): o MESMO vídeo na língua
// deste canal, a partir do roteiro guardado no Postaí
if (item.traducao) {
  const t = item.traducao;
  let original: unknown = null;
  try {
    const r = json(await ferramenta("ver_roteiro_do_video", { videoId: t.videoId })) as { roteiro?: unknown };
    original = r.roteiro ?? null;
  } catch {
    original = null;
  }
  if (!original) {
    console.log(
      `SEM VÍDEO HOJE: a tradução de "${t.titulo}" não achou o roteiro guardado no Postaí (ver_roteiro_do_video). Termine sem fazer vídeo e diga isso no fim.`,
    );
    process.exit(0);
  }
  writeFileSync(`${pasta}/roteiro-original.json`, `${JSON.stringify(original, null, 2)}\n`);
  writeFileSync(
    `${pasta}/pauta-de-hoje.md`,
    `# O vídeo de hoje: uma TRADUÇÃO (da pauta que o dono vê no Postaí)\n\n**${item.titulo}**\n\n${item.resumo}\n\n` +
      `O vídeo "${t.titulo}" (https://www.youtube.com/watch?v=${t.videoId}) foi bem no canal de origem. Hoje ele sai de novo, IGUAL, na língua deste canal (o IDIOMA do canal-postai.md).\n\n` +
      `## Como fazer\n\n` +
      `1. Não escreva roteiro novo. Copie ${pasta}/roteiro-original.json para conteudo/<nome>.json e mude só o texto: falas, título, capa, texto na tela, cartões, capítulos e o post (título, legenda e hashtags), na língua do canal. Ponha "idioma" com a língua do canal.\n` +
      `2. Traduza como um nativo falaria (expressões, ritmo e humor do lugar), não palavra por palavra. A fala traduzida deve ter mais ou menos o mesmo tamanho da original (a cena tem o mesmo tempo).\n` +
      `3. Mantenha as cenas, a ordem, os personagens, o molde, o estilo e as imagens. Se o roteiro apontar para fotos ou arquivos que não estão aqui, busque ou gere de novo imagens iguais pela mesma descrição.\n` +
      `4. Tire do roteiro o que for da narração antiga (áudio, tempos das legendas), se houver: o narrar faz de novo na língua.\n` +
      `5. Daí para frente, tudo igual a um vídeo normal: revisora, elenco (se o molde usa), narrar, renderizar, crítica e aprovar.\n`,
  );
  console.log(
    `TRADUÇÃO DE HOJE (da pauta): "${t.titulo}" na língua deste canal. A roteirista NÃO escreve roteiro novo: traduz ${pasta}/roteiro-original.json como diz ${pasta}/pauta-de-hoje.md (leia o arquivo inteiro). Sem plateia hoje. Depois, o resto segue igual.`,
  );
  process.exit(0);
}
if (carrossel) {
  writeFileSync(
    `${pasta}/pauta-de-hoje.md`,
    `# O carrossel de hoje (da pauta que o dono vê no Postaí)\n\n**${item.titulo}**\n\n${item.resumo}\n${porqueDo(item)}\nFaça exatamente este carrossel: o título pode melhorar, mas o tema é este.\n`,
  );
  console.log(
    `${plateia("a redatora-de-carrossel", "do carrossel (o texto da capa)")}CARROSSEL DE HOJE (da pauta): ${item.titulo}\n${item.resumo}\nGravado em ${pasta}/pauta-de-hoje.md.`,
  );
  process.exit(0);
}
// O começo dos campeões e dos últimos vídeos (o que prendeu e o que perdeu gente), para o gancho de hoje
const contasDeHoje = await contasDaRotina();
const formatoDeHoje = canal === "dark" ? "longo" : "curto";
const comeco = [
  resumirCampeoes(await campeoesDoYouTube(contasDeHoje), formatoDeHoje, "roteirista"),
  resumirComeco(await videosDoYouTube(contasDeHoje), formatoDeHoje),
]
  .filter(Boolean)
  .join("\n");
// Irmão de campeão ("Fazer outro assim" no Postaí): o tema ainda não existe, a equipe escolhe
const irmao = item.porque?.startsWith("IRMÃO DE CAMPEÃO (o dono escolheu)") ?? false;
const pedido = irmao
  ? "Este é um IRMÃO DE CAMPEÃO: escolha primeiro um tema NOVO, nunca feito no canal (confira o Registro do episodios.md), do mesmo tipo e com a mesma promessa do campeão. O título é seu, no mesmo formato do campeão; o começo segue o jeito dele. Nunca refaça o tema do campeão."
  : "Faça exatamente este vídeo: o título pode melhorar, mas o assunto é este.";
// Vídeo salvo para engenharia reversa (aba Salvos): este vídeo sai no jeito daquele
const jeito = item.jeito
  ? `\n## O jeito deste vídeo (o dono salvou "${item.jeito.titulo}", https://www.youtube.com/watch?v=${item.jeito.videoId})\n\nSiga o mesmo tipo de gancho, a estrutura e a duração das partes, o ritmo, o jeito da narração, as imagens, o texto na tela, a música e a chamada, com uma história do canal. Nunca copie o título, o roteiro, as frases nem as imagens. Vale só para este vídeo.\n\n${item.jeito.texto}\n`
  : "";
writeFileSync(
  `${pasta}/pauta-de-hoje.md`,
  `# O vídeo de hoje (da pauta que o dono vê no Postaí)\n\n**${item.titulo}**\n\n${item.resumo}\n${porqueDo(item)}\n${pedido}\n${jeito}${comeco ? `\n${comeco}` : ""}`,
);
console.log(
  `${plateia(canal === "dark" ? "a roteirista-narrado" : "a roteirista", "do vídeo")}VÍDEO DE HOJE (da pauta): ${item.titulo}\n${item.resumo}\nGravado em ${pasta}/pauta-de-hoje.md${irmao ? " (IRMÃO DE CAMPEÃO: a roteirista escolhe o tema novo; leia o arquivo inteiro)" : ""}${item.jeito ? " (com o jeito de um vídeo salvo: leia o arquivo inteiro)" : ""}.`,
);
