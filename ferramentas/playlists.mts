// Playlists automáticas (28/12/2026), 1 vez por semana, pela estrategista.
//
// Uso:
//   npm run playlists -- ver
//       os vídeos do canal ainda sem playlist (os mais antigos primeiro) e os nomes
//       já usados. Grava canais/<canal>/playlists.json.
//   npm run playlists -- aplicar <arquivo.json>
//       { "itens": [{ "videoId", "playlist" }] }: até 10 por semana (cada um gasta
//       cota do YouTube de todo o Postaí; as publicações nunca podem travar).
//
// Só funciona com a permissão de edição do YouTube (o Google aprovando o pedido e a
// pessoa reconectando o YouTube). Sem ela, o ver diz que não há nada a fazer.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { exigirChave, ferramenta } from "./postai.ts";

exigirChave();
const args = process.argv.slice(2);
const canal = (existsSync(".postai-canal") ? readFileSync(".postai-canal", "utf8").trim() : "") || "canal";
const pasta = `canais/${canal === "dark" ? "dark" : "canal"}`;

function json(resposta: unknown) {
  return JSON.parse(typeof resposta === "string" ? resposta : JSON.stringify(resposta));
}

async function youtubeDoCanal() {
  try {
    const rotina = json(await ferramenta("ver_rotina", { tipo: canal === "dark" ? "dark" : "animacao" })) as { contas?: string[] };
    return (rotina.contas ?? []).find((c) => c.startsWith("youtube"));
  } catch {
    return undefined;
  }
}

if (args[0] === "ver") {
  const contaId = await youtubeDoCanal();
  const resposta = await ferramenta("ver_playlists", contaId ? { contaId } : {});
  let dados: { ligado?: boolean; motivo?: string; semPlaylist?: unknown[]; faltam?: number };
  try {
    dados = json(resposta);
  } catch {
    console.log(String(resposta));
    process.exit(0);
  }
  if (!dados.ligado) {
    console.log("Playlists: ainda sem a permissão do YouTube. Pule esta parte.");
    process.exit(0);
  }
  writeFileSync(`${pasta}/playlists.json`, JSON.stringify({ contaId, ...dados }, null, 2));
  if (!dados.faltam) {
    console.log("Playlists: todos os vídeos já estão numa playlist. Pule esta parte.");
    process.exit(0);
  }
  console.log(
    `Playlists: ${dados.faltam} vídeo(s) sem playlist. Leia ${pasta}/playlists.json, escreva conteudo/playlists.json com até 10 { "videoId", "playlist" } (os mais antigos primeiro) e rode npm run playlists -- aplicar conteudo/playlists.json`,
  );
  process.exit(0);
}

if (args[0] === "aplicar") {
  const arquivo = args[1];
  if (!arquivo || !existsSync(arquivo)) {
    console.error("Uso: npm run playlists -- aplicar <arquivo.json>");
    process.exit(1);
  }
  const { itens } = JSON.parse(readFileSync(arquivo, "utf8")) as { itens?: Array<{ videoId: string; playlist: string }> };
  if (!Array.isArray(itens) || !itens.length) {
    console.error('O arquivo precisa de { "itens": [{ "videoId", "playlist" }] }.');
    process.exit(1);
  }
  const contaId = existsSync(`${pasta}/playlists.json`)
    ? (JSON.parse(readFileSync(`${pasta}/playlists.json`, "utf8")) as { contaId?: string }).contaId
    : await youtubeDoCanal();
  console.log(await ferramenta("organizar_playlists", { itens: itens.slice(0, 10), ...(contaId ? { contaId } : {}) }));
  process.exit(0);
}

console.error("Uso: npm run playlists -- ver | aplicar <arquivo.json>");
process.exit(1);
