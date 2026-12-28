// A estrategista do canal (28/12/2026), 1 vez por semana.
//
// Uso:
//   npm run estrategia -- dados
//       junta em canais/<canal>/estrategia-dados.md os números reais do canal
//       (campeões, últimos vídeos do YouTube e do Instagram), o que a plateia
//       previu x o que aconteceu, o rumo anterior e a pauta (com os ids).
//   npm run estrategia -- salvar <arquivo.json>
//       grava o rumo: { "rumo", "ajustePlateia", "resumo", "tirarDaPauta": ["id"] }.
//       O rumo vai para o canal-postai.md de toda a equipe; o resumo, para o sino do dono.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resumirCampeoes, resumirDesempenho, type Campeao, type VideoDaRetencao } from "./desempenho.ts";
import { compararPlateia, type PlateiaGuardada } from "./plateia.ts";
import { exigirChave, ferramenta } from "./postai.ts";

exigirChave();
const args = process.argv.slice(2);
const canal = (existsSync(".postai-canal") ? readFileSync(".postai-canal", "utf8").trim() : "") || "canal";
const pasta = `canais/${canal === "dark" ? "dark" : canal === "carrossel" ? "carrossel" : "canal"}`;
const formato = canal === "dark" ? "longo" : "curto";

function json(resposta: unknown) {
  return JSON.parse(typeof resposta === "string" ? resposta : JSON.stringify(resposta));
}
async function tentar<T>(passo: () => Promise<T>, padrao: T): Promise<T> {
  try {
    return await passo();
  } catch {
    return padrao;
  }
}

if (args[0] === "salvar") {
  const arquivo = args[1];
  if (!arquivo || !existsSync(arquivo)) {
    console.error("Uso: npm run estrategia -- salvar <arquivo.json>");
    process.exit(1);
  }
  const dados = JSON.parse(readFileSync(arquivo, "utf8"));
  console.log(await ferramenta("salvar_estrategia", dados));
  rmSync(`${pasta}/.estrategia-pedida`, { force: true });
  console.log("Rumo gravado. Agora rode source ferramentas/nuvem.sh && npm run pauta de novo para seguir com o vídeo de hoje.");
  process.exit(0);
}

if (args[0] !== "dados") {
  console.error("Uso: npm run estrategia -- dados | salvar <arquivo.json>");
  process.exit(1);
}

const contas = await tentar(async () => {
  const rotina = json(await ferramenta("ver_rotina", { tipo: canal === "dark" ? "dark" : "animacao" })) as { contas?: string[] };
  return rotina.contas ?? [];
}, [] as string[]);
const youtube = contas.find((c) => c.startsWith("youtube"));
const instagram = contas.find((c) => c.startsWith("instagram"));
const videos = await tentar(async () => {
  const r = json(await ferramenta("ver_retencao", { ultimos: 10, ...(youtube ? { contaId: youtube } : {}) })) as { videos?: VideoDaRetencao[] };
  return r.videos ?? [];
}, [] as VideoDaRetencao[]);
const campeoes = await tentar(async () => {
  const r = json(await ferramenta("ver_campeoes", youtube ? { contaId: youtube } : {})) as { campeoes?: Campeao[] };
  return r.campeoes ?? [];
}, [] as Campeao[]);
const doInstagram = canal === "dark" ? [] : await tentar(async () => {
  const r = json(await ferramenta("ver_views_do_instagram", { ultimos: 10, ...(instagram ? { contaId: instagram } : {}) })) as {
    videos?: Array<{ titulo: string | null; visualizacoes: number | null }>;
  };
  return (r.videos ?? []).map((v): VideoDaRetencao => ({ ...v, duracaoSeg: 60 }));
}, [] as VideoDaRetencao[]);
const estrategia = await tentar(async () => json(await ferramenta("ver_estrategia", {})) as {
  estrategia: { rumo: string; ajustePlateia: string; em: number } | null;
  plateias: PlateiaGuardada[];
}, { estrategia: null, plateias: [] });
const pauta = await tentar(async () => (json(await ferramenta("ver_pauta", {})) as {
  itens: Array<{ id: string; titulo: string; porque?: string; emProducao?: number }>;
}).itens, [] as Array<{ id: string; titulo: string; porque?: string; emProducao?: number }>);

const comparacao = compararPlateia(estrategia.plateias, videos);
const partes = [
  `# Os números do canal para a estrategia (${new Date().toISOString().slice(0, 10)})`,
  "",
  "Sem números do YouTube na pauta nem no rumo: use só a ordem (FOI BEM, no meio, FOI FRACO).",
  "",
  resumirCampeoes(campeoes, formato, "caçadora").replace(/\nComo usar:.*$/s, "") || "## Os campeões do canal\n\nAinda não há campeões (poucos vídeos ou nenhum bem acima do resto).",
  resumirDesempenho(videos, formato) || "## Os últimos vídeos do YouTube\n\nPoucos vídeos com números ainda.",
  doInstagram.length ? resumirDesempenho(doInstagram, "curto", "Instagram") : "",
  "## A plateia acertou? (o que ela previu x o que aconteceu)",
  "",
  comparacao.length ? comparacao.join("\n") : "Ainda não há vídeos julgados pela plateia com números no YouTube.",
  "",
  "## O rumo anterior",
  "",
  estrategia.estrategia ? `${estrategia.estrategia.rumo}\n\nAjuste da plateia: ${estrategia.estrategia.ajustePlateia || "(nenhum)"}` : "Nenhum (é a primeira semana).",
  "",
  "## A pauta agora (id: título; [caçadora] = pode sair se estiver fora do rumo)",
  "",
  ...pauta.map(
    (i) =>
      `- ${i.id}: ${i.titulo}${i.emProducao ? " (em produção, fica)" : i.porque && !i.porque.startsWith("IRMÃO DE CAMPEÃO (o dono escolheu)") ? " [caçadora]" : " (do dono, fica)"}`,
  ),
  "",
];
mkdirSync(pasta, { recursive: true });
writeFileSync(`${pasta}/estrategia-dados.md`, partes.filter((p) => p !== "").join("\n"));
console.log(`Números do canal em ${pasta}/estrategia-dados.md (${videos.length} vídeos do YouTube, ${campeoes.length} campeões, ${comparacao.length} julgados pela plateia).`);
