// A segunda chance (28/12/2026): o vídeo longo que ficou para trás ganha uma capa nova.
//
// Uso (Canal dark, 1 vez por semana, pela estrategista):
//   npm run segunda-chance -- listar
//       até 2 vídeos longos do Postaí, de 7 a 30 dias, que ficaram no meio para baixo
//       no canal e ainda não ganharam capa nova. Grava canais/dark/segunda-chance.json.
//   npm run segunda-chance -- aplicar <videoId> <roteiro.json>
//       renderiza só a capa do roteiro (molde Documentario, com "capa" e "cenas": []),
//       sobe e troca a capa do vídeo no YouTube. Cada vídeo ganha só uma segunda chance.
//
// Até 2 recentes (7 a 30 dias) e 1 antigo (mais de 30 dias) por semana. O título só
// muda se a conta tiver a permissão de edição do YouTube (podeTrocarTitulo).
// Shorts não entram: o YouTube não deixa trocar a capa deles.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { exigirChave, ferramenta } from "./postai.ts";

exigirChave();
const args = process.argv.slice(2);
const arquivoDaLista = "canais/dark/segunda-chance.json";

interface Candidato {
  videoId: string;
  titulo: string;
  publicadoEm: string;
  antigo?: boolean;
  enviarCapaPara: string;
}

function json(resposta: unknown) {
  return JSON.parse(typeof resposta === "string" ? resposta : JSON.stringify(resposta));
}

async function youtubeDoDark() {
  try {
    const rotina = json(await ferramenta("ver_rotina", { tipo: "dark" })) as { contas?: string[] };
    return (rotina.contas ?? []).find((c) => c.startsWith("youtube"));
  } catch {
    return undefined;
  }
}

if (args[0] === "listar") {
  const contaId = await youtubeDoDark();
  const resposta = await ferramenta("ver_segunda_chance", contaId ? { contaId } : {});
  let dados: { candidatos?: Candidato[]; podeTrocarTitulo?: boolean };
  try {
    dados = json(resposta);
  } catch {
    console.log(String(resposta));
    process.exit(0);
  }
  const candidatos = dados.candidatos ?? [];
  writeFileSync(arquivoDaLista, JSON.stringify({ contaId, candidatos }, null, 2));
  if (!candidatos.length) {
    console.log("Nenhum vídeo precisa de segunda chance esta semana.");
    process.exit(0);
  }
  console.log(`SEGUNDA CHANCE: ${candidatos.length} vídeo(s) ficaram para trás. Para cada um, faça uma capa nova:`);
  for (const c of candidatos)
    console.log(`- ${c.videoId}: "${c.titulo}" (de ${c.publicadoEm.slice(0, 10)}${c.antigo ? ", antigo: vive da busca" : ""})`);
  console.log(
    dados.podeTrocarTitulo
      ? 'Capa e título novos: a capa traz OUTRA promessa e OUTRA imagem, e o "tituloNovo" (até 100 letras) conta a mesma história com a promessa da capa nova. Escreva conteudo/segunda-<videoId>.json ({"molde":"Documentario","titulo":"<título novo>","tituloNovo":"<título novo>","capa":{...},"cenas":[]}) e rode npm run segunda-chance -- aplicar <videoId> conteudo/segunda-<videoId>.json'
      : 'O título fica o mesmo: a capa nova traz OUTRA promessa e OUTRA imagem, que combinem com ele. Escreva conteudo/segunda-<videoId>.json ({"molde":"Documentario","titulo":"<título do vídeo>","capa":{...},"cenas":[]}) e rode npm run segunda-chance -- aplicar <videoId> conteudo/segunda-<videoId>.json',
  );
  process.exit(0);
}

if (args[0] === "aplicar") {
  const [, videoId, roteiro] = args;
  if (!videoId || !roteiro || !existsSync(roteiro)) {
    console.error("Uso: npm run segunda-chance -- aplicar <videoId> <roteiro.json>");
    process.exit(1);
  }
  if (!existsSync(arquivoDaLista)) {
    console.error("Rode antes: npm run segunda-chance -- listar");
    process.exit(1);
  }
  const lista = JSON.parse(readFileSync(arquivoDaLista, "utf8")) as { contaId?: string; candidatos: Candidato[] };
  const candidato = lista.candidatos.find((c) => c.videoId === videoId);
  if (!candidato) {
    console.error(`O vídeo ${videoId} não está na lista da segunda chance.`);
    process.exit(1);
  }
  const peca = JSON.parse(readFileSync(roteiro, "utf8")) as { molde?: string; capa?: unknown; tituloNovo?: string };
  if (peca.molde !== "Documentario" || !peca.capa) {
    console.error('O roteiro da capa precisa de "molde": "Documentario" e da "capa".');
    process.exit(1);
  }
  const render = spawnSync("npm", ["run", "renderizar", "--", roteiro, "--capa"], { stdio: "inherit" });
  const capa = join("out", basename(roteiro).replace(/\.json$/, ""), "capa.jpg");
  if (render.status !== 0 || !existsSync(capa)) {
    console.error("A capa não renderizou: confira o roteiro e rode de novo.");
    process.exit(1);
  }
  if (statSync(capa).size > 2 * 1024 * 1024) {
    console.error("A capa passou de 2 MB (o limite do YouTube): use uma foto mais leve.");
    process.exit(1);
  }
  const envio = await fetch(candidato.enviarCapaPara, {
    method: "PUT",
    headers: { "Content-Type": "image/jpeg" },
    body: readFileSync(capa),
  });
  if (!envio.ok) {
    console.error(`A capa não subiu (${envio.status}). O link vale 1 hora: rode o listar de novo e tente outra vez.`);
    process.exit(1);
  }
  console.log(
    await ferramenta("aplicar_capa_nova", {
      videoId,
      ...(peca.tituloNovo ? { tituloNovo: peca.tituloNovo } : {}),
      ...(lista.contaId ? { contaId: lista.contaId } : {}),
    }),
  );
  process.exit(0);
}

console.error("Uso: npm run segunda-chance -- listar | aplicar <videoId> <roteiro.json>");
process.exit(1);
