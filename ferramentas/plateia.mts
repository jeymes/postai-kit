// A plateia do vídeo de hoje (28/12/2026): soma os votos dos grupos
// (conteudo/plateia-<grupo>.json) nas versões da roteirista (conteudo/versoes.json),
// põe a vencedora na pauta-de-hoje.md e guarda a nota no Postaí (a estrategista
// compara depois com as views reais). Se todas forem fracas, o tema volta para o
// fim da pauta, uma vez só por dia. Nada vai para as redes.
//
// Uso: npm run plateia
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { NOTA_MINIMA, somarPlateia, type Pessoa, type Versao } from "./plateia.ts";
import { exigirChave, ferramenta } from "./postai.ts";

exigirChave();
const canal = (existsSync(".postai-canal") ? readFileSync(".postai-canal", "utf8").trim() : "") || "canal";
const pasta = `canais/${canal === "dark" ? "dark" : canal === "carrossel" ? "carrossel" : "canal"}`;
const hoje = new Date().toISOString().slice(0, 10);

function lerJson<T>(arquivo: string): T | null {
  try {
    return JSON.parse(readFileSync(arquivo, "utf8")) as T;
  } catch {
    return null;
  }
}

const versoes = lerJson<Versao[]>("conteudo/versoes.json") ?? [];
const arquivos = existsSync("conteudo") ? readdirSync("conteudo").filter((f) => /^plateia-[\w-]+\.json$/.test(f)) : [];
const pessoas = arquivos.flatMap((f) => {
  const lido = lerJson<Pessoa[] | { pessoas?: Pessoa[] }>(`conteudo/${f}`);
  return Array.isArray(lido) ? lido : (lido?.pessoas ?? []);
});
const limpar = () => {
  for (const f of arquivos) rmSync(`conteudo/${f}`, { force: true });
  rmSync("conteudo/versoes.json", { force: true });
};

const r = somarPlateia(versoes, pessoas);
if (!r) {
  console.log(
    "PLATEIA SEM VOTOS (faltou conteudo/versoes.json ou os arquivos conteudo/plateia-<grupo>.json). Siga sem ela: a roteirista escolhe a melhor versão. Nunca pare o vídeo por causa da plateia.",
  );
  process.exit(0);
}

const tabela = r.versoes.map((v) => `${v.versao}) ${v.titulo}: nota ${v.nota.toFixed(1)}`).join("\n");
const pautaDeHoje = existsSync(`${pasta}/pauta-de-hoje.md`) ? readFileSync(`${pasta}/pauta-de-hoje.md`, "utf8") : "";
// O que o dono pediu (irmão do Fazer outro assim, vídeo salvo) nunca é trocado
const doDono = pautaDeHoje.includes("IRMÃO DE CAMPEÃO (o dono escolheu)") || pautaDeHoje.includes("O jeito deste vídeo (o dono salvou");
const marca = `${pasta}/.plateia-trocou`;
const jaTrocou = existsSync(marca) && readFileSync(marca, "utf8").trim() === hoje;
const registro = {
  titulo: r.vencedora.titulo,
  nota: r.vencedora.nota,
  versoes: r.versoes.map((v) => ({ titulo: v.titulo, nota: v.nota })),
  comentarios: r.comentarios,
};

if (r.vencedora.nota < NOTA_MINIMA && !jaTrocou && !doDono) {
  await ferramenta("adiar_na_pauta", {}).catch(() => undefined);
  await ferramenta("registrar_plateia", { ...registro, trocou: true }).catch(() => undefined);
  mkdirSync(pasta, { recursive: true });
  writeFileSync(marca, hoje);
  limpar();
  console.log(
    `TROCAR TEMA: a plateia achou todas as versões fracas (${r.pessoas} pessoas).\n${tabela}\nO tema voltou para o fim da pauta. Rode source ferramentas/nuvem.sh && npm run pauta de novo e faça a plateia com o tema novo (só desta vez: se o próximo também for fraco, siga com a melhor versão).`,
  );
  process.exit(0);
}

const venc = r.vencedora;
const secao = [
  "",
  `## A plateia escolheu (${r.pessoas} pessoas simuladas, só no Postaí)`,
  "",
  `Título: ${venc.titulo}`,
  venc.comeco ? `Começo: ${venc.comeco}` : "",
  "",
  "As versões e as notas (0 a 10):",
  tabela,
  "",
  r.comentarios.length ? `O que a plateia disse da vencedora:\n${r.comentarios.map((c) => `- ${c}`).join("\n")}\n` : "",
  "Parta deste título e deste começo (pode polir, sem mudar a promessa). Use o que a plateia disse para mirar no que tocou as pessoas.",
  "",
]
  .filter((l) => l !== "")
  .join("\n");
mkdirSync(pasta, { recursive: true });
writeFileSync(`${pasta}/pauta-de-hoje.md`, `${pautaDeHoje.trimEnd()}\n\n${secao}\n`);
await ferramenta("registrar_plateia", registro).catch(() => undefined);
limpar();
console.log(
  `PLATEIA: venceu a versão ${venc.versao} (nota ${venc.nota.toFixed(1)} de 10, ${r.pessoas} pessoas).\n${tabela}\nGravado em ${pasta}/pauta-de-hoje.md: passe o arquivo inteiro para quem escreve.`,
);
