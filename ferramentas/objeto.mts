// Um objeto novo feito de peças (09/12/2026), para o bicho, o objeto ou a
// construção que o roteiro pede e o kit não tem (camelo, arca, torre, harpa...).
// A modeladora escreve o objeto em JSON (src/moldes/mundo3d/pecas.ts), e este
// comando confere, mostra o objeto no mundo 3D ao lado de uma pessoa (para ver o
// tamanho) em 3 planos, e com --gravar guarda na biblioteca do Postaí, para
// esta e as próximas contas usarem sem criar de novo.
//
// Uso:
//   npm run objeto -- objetos-novos/<id>.json [--ambiente deserto]   confere e faz a ficha (olhe as 3 imagens)
//   npm run objeto -- objetos-novos/<id>.json --gravar               grava na biblioteca do Postaí
//   npm run objeto -- objetos-novos/<id>.json --gravar --melhorar    troca um que já existe (só se ficou melhor)
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { avisosDoObjeto, medidasDoObjeto, objetoDePecasSchema } from "../src/moldes/mundo3d/pecas.ts";
import { OBJETOS } from "../src/moldes/mundo3d/nomes-dos-objetos.ts";

const args = process.argv.slice(2);
const arquivo = args.find((a) => !a.startsWith("--") && a.endsWith(".json"));
const valor = (nome: string) => {
  const i = args.indexOf(`--${nome}`);
  return i >= 0 ? args[i + 1] : undefined;
};
if (!arquivo || !existsSync(arquivo)) {
  console.error("Uso: npm run objeto -- objetos-novos/<id>.json [--ambiente <ambiente>] [--gravar]");
  process.exit(1);
}

const lido = JSON.parse(readFileSync(arquivo, "utf8"));
const conferido = objetoDePecasSchema.safeParse(lido.objeto ?? lido);
if (!conferido.success) {
  console.error("Objeto com problema:");
  for (const p of conferido.error.issues) console.error(`- ${p.path.join(".") || "(objeto)"}: ${p.message}`);
  process.exit(1);
}
const objeto = conferido.data;
if ((OBJETOS as readonly string[]).includes(objeto.id)) {
  console.error(`"${objeto.id}" já é um objeto do kit: use ele direto no roteiro (objetos[].tipo), sem criar.`);
  process.exit(1);
}
const m = medidasDoObjeto(objeto);
console.log(`${objeto.nome} (${objeto.id}): ${objeto.pecas.length} peças, ${Object.keys(objeto.partes ?? {}).length} partes que se mexem, ${m.largura.toFixed(2)} × ${m.altura.toFixed(2)} × ${m.fundo.toFixed(2)} m (largura × altura × fundo).`);
const avisos = avisosDoObjeto(objeto);
for (const a of avisos) console.log(`Aviso: ${a}`);

if (args.includes("--gravar")) {
  const { exigirChave, ferramenta } = await import("./postai.ts");
  exigirChave();
  try {
    console.log(await ferramenta("guardar_objeto", { objeto, ...(args.includes("--melhorar") ? { melhorar: true } : {}) }));
  } catch (falha) {
    console.error(`Não gravou: ${falha instanceof Error ? falha.message : String(falha)}`);
    process.exit(1);
  }
  process.exit(0);
}

// A ficha: o objeto no mundo, uma pessoa ao lado (1,7 m, para ver o tamanho), em 3 planos
const grande = Math.max(m.largura, m.fundo);
const longe = Math.max(1.4, 0.7 + grande / 2);
const roteiro = {
  molde: "Mundo3D",
  bonecos: "pecas",
  titulo: objeto.nome,
  personagens: [
    {
      id: "pessoa",
      onde: [-0.9, 2.6],
      visual: { pele: "#D9A273", cabelo: "#4A3226", roupa: "#3E6E8E", calca: "#3B4A6B", sapato: "#8B5A2B", penteado: "curto", roupaEstilo: "blusa" },
      detalhes3d: { figurino: "tunica-longa", acessorio: "nenhum" },
    },
  ],
  multidao: null,
  cenario: { ambiente: valor("ambiente") ?? "deserto", hora: "dia", figurantes: false },
  objetos: [{ tipo: objeto.id, onde: [-0.9 + longe, 2.6 - Math.max(0, m.fundo / 2 - 0.4)] }],
  objetosProprios: [objeto],
  cenas: [
    { fala: "Olhe este objeto de longe, inteiro, com a pessoa ao lado.", plano: "aberto", foco: objeto.id, estados: { pessoa: { pose: "apontando", expressao: "feliz" } } },
    { fala: "Agora mais perto, para ver as peças e as cores.", plano: "medio-aberto", foco: objeto.id, estados: { pessoa: { pose: "normal", expressao: "surpresa" } } },
    { fala: "E de baixo, como alguém que olha para ele.", plano: "de-baixo", foco: objeto.id, estados: { pessoa: { pose: "normal", expressao: "neutra" } } },
  ],
  voz: "pm_alex",
  idioma: "pt",
  semLegenda: true,
};
mkdirSync("conteudo", { recursive: true });
const nome = `.ficha-${objeto.id}`;
const caminho = join("conteudo", `${nome}.json`);
writeFileSync(caminho, JSON.stringify(roteiro, null, 2));
rmSync(join("out", nome), { recursive: true, force: true });
const r = spawnSync("npm", ["run", "--silent", "previa", "--", caminho, "--tudo"], { encoding: "utf8" });
rmSync(caminho, { force: true });
if (r.status !== 0) {
  console.error(`A ficha não saiu:\n${`${r.stdout}\n${r.stderr}`.trim().split("\n").slice(-12).join("\n")}`);
  process.exit(1);
}
const pasta = join("out", "objetos", objeto.id);
mkdirSync(pasta, { recursive: true });
const fichas = [1, 2, 3].flatMap((n) => {
  const de = join("out", nome, `previa-${n}.jpg`);
  if (!existsSync(de)) return [];
  const para = join(pasta, `ficha-${n}.jpg`);
  writeFileSync(para, readFileSync(de));
  return [para];
});
rmSync(join("out", nome), { recursive: true, force: true });
console.log(`Ficha (olhe as ${fichas.length} imagens: aberto, médio e de baixo):\n${fichas.map((f) => `  ${f}`).join("\n")}`);
console.log(
  "Confira: dá para reconhecer o que é de longe? Está do tamanho certo perto da pessoa? Está no chão (nem voando nem enterrado)? As cores são as do estilo (foscas, sem preto puro)? Se sim: npm run objeto -- " +
    `${arquivo} --gravar`,
);
