// A ficha de um elemento da Silhueta (espécie "silhueta", 09/12/2026). O
// objeto.mts chama daqui quando o arquivo tem "especie": "silhueta". Fica num
// arquivo separado das fichas do 3D e do 2D.
//
// Confere o formato (src/moldes/silhueta/elementos.ts), mostra o tamanho em
// pessoas e os avisos e tira as prévias de um roteiro de Silhueta: o elemento ao
// lado da pessoa no aberto, de perto (médio com foco nele) e, se ele tem pernas
// ("anda"), andando. No entardecer (contraluz), para ver a borda de luz. Com
// --gravar, guarda na biblioteca do Postaí (guardar_objeto com especie "silhueta").
//
// Uso: npm run objeto -- objetos-novos/silhueta/<id>.json [--cenario deserto] [--variacao 3] [--camada longe] [--clima noite]
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { avisosDoElemento, CAMADAS_DO_ELEMENTO, eDoKit, elementoDaSilhuetaSchema, medidasDoElemento } from "../src/moldes/silhueta/elementos.ts";
import { CENARIOS_DA_SILHUETA, CLIMAS_DA_SILHUETA } from "../src/moldes/silhueta/schema.ts";

export async function fichaDaSilhueta(bruto: unknown, arquivo: string, args: string[]) {
  const valor = (nome: string) => {
    const i = args.indexOf(`--${nome}`);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const conferido = elementoDaSilhuetaSchema.safeParse((bruto as { objeto?: unknown }).objeto ?? bruto);
  if (!conferido.success) {
    console.error("Elemento da Silhueta com problema:");
    for (const p of conferido.error.issues.slice(0, 12)) console.error(`- ${p.path.join(".") || "(elemento)"}: ${p.message}`);
    process.exit(1);
  }
  const el = conferido.data;
  if (eDoKit(el.id)) {
    console.error(`"${el.id}" já é um elemento do kit da Silhueta: use direto no roteiro (cenas[].elementos[].tipo), sem criar.`);
    process.exit(1);
  }
  const m = medidasDoElemento(el);
  const pontos = el.formas.length;
  console.log(
    `${el.nome} (${el.id}): ${pontos} forma(s), ${Object.keys(el.partes ?? {}).length} parte(s) que mexem, ${Math.round(m.largura)} × ${Math.round(m.altura)} unidades (${(m.largura / 100).toFixed(2)} × ${(m.altura / 100).toFixed(2)} pessoas de largura × altura), base em y = ${m.base.toFixed(1)}, camada ${el.camada ?? "perto"}.`,
  );
  for (const a of avisosDoElemento(el)) console.log(`Aviso: ${a}`);

  if (args.includes("--gravar")) {
    const { exigirChave, ferramenta } = await import("./postai.ts");
    exigirChave();
    try {
      console.log(await ferramenta("guardar_objeto", { objeto: { ...el, especie: "silhueta" }, especie: "silhueta", ...(args.includes("--melhorar") ? { melhorar: true } : {}) }));
    } catch (falha) {
      console.error(`Não gravou: ${falha instanceof Error ? falha.message : String(falha)}`);
      process.exit(1);
    }
    process.exit(0);
  }

  const escolha = <T extends string>(nome: string, lista: readonly T[], padrao: T): T => {
    const v = valor(nome);
    if (v && !(lista as readonly string[]).includes(v)) {
      console.error(`--${nome} ${v}: vale ${lista.join(", ")}`);
      process.exit(1);
    }
    return (v as T | undefined) ?? padrao;
  };
  const cenario = escolha("cenario", CENARIOS_DA_SILHUETA, "deserto");
  const clima = escolha("clima", CLIMAS_DA_SILHUETA, "entardecer");
  const camada = escolha("camada", CAMADAS_DO_ELEMENTO, el.camada ?? "perto");
  // Padrão: o deserto das dunas (chão aberto, céu grande, o sol baixo atrás)
  const variacao = Number(valor("variacao") ?? 1);
  const anda = Object.values(el.partes ?? {}).some((p) => p.mov === "anda");
  const base = { cenario, variacao, clima, figura: "de-pe", camera: "parada", destaque: [] };
  const elemento = { tipo: el.id, camada };
  // As 2 primeiras cenas são a entrada (o título grande no alto): ficam de fora da ficha
  const roteiro = {
    titulo: `${el.nome}?`,
    paleta: "sepia",
    tituloNoFim: false,
    efeitos: false,
    voz: "masculina-12",
    elementosProprios: [el],
    cenas: [
      { ...base, fala: "Olhe.", plano: "aberto", elementos: [elemento] },
      { ...base, fala: "Olhe.", plano: "aberto", elementos: [elemento] },
      { ...base, fala: "Olhe este elemento de longe, inteiro, com a pessoa ao lado.", plano: "aberto", elementos: [elemento] },
      { ...base, fala: "Agora mais perto, para ver o contorno e a borda de luz.", plano: "medio", foco: el.id, elementos: [elemento] },
      ...(anda ? [{ ...base, figura: "caminhando", fala: "E andando, para ver as pernas mexerem no passo.", plano: "medio", foco: el.id, elementos: [{ ...elemento, anda: [90, 0] }] }] : []),
    ],
  };
  const nome = `.ficha-silhueta-${el.id}`;
  const caminho = join("conteudo", `${nome}.json`);
  mkdirSync("conteudo", { recursive: true });
  writeFileSync(caminho, JSON.stringify({ molde: "Silhueta", ...roteiro }, null, 2));
  rmSync(join("out", nome), { recursive: true, force: true });
  const r = spawnSync("npm", ["run", "--silent", "previa", "--", caminho, "--tudo"], { encoding: "utf8" });
  rmSync(caminho, { force: true });
  if (r.status !== 0) {
    console.error(`A ficha não saiu:\n${`${r.stdout}\n${r.stderr}`.trim().split("\n").slice(-12).join("\n")}`);
    process.exit(1);
  }
  // A pasta tem a espécie no caminho: o camelo 3D e o camelo da Silhueta não se misturam
  const pasta = join("out", "objetos", "silhueta", el.id);
  rmSync(pasta, { recursive: true, force: true });
  mkdirSync(pasta, { recursive: true });
  const fichas = [3, 4, 5].flatMap((n, i) => {
    const de = join("out", nome, `previa-${n}.jpg`);
    if (!existsSync(de) || (n === 5 && !anda)) return [];
    const para = join(pasta, `ficha-${i + 1}.jpg`);
    writeFileSync(para, readFileSync(de));
    return [para];
  });
  rmSync(join("out", nome), { recursive: true, force: true });
  console.log(`Ficha (olhe as ${fichas.length} imagens: aberto, médio${anda ? " e andando" : ""}):\n${fichas.map((f) => `  ${f}`).join("\n")}`);
  console.log(
    [
      "Confira:",
      "- dá para reconhecer o que é só pelo contorno, no aberto?",
      "- está do tamanho certo ao lado da pessoa (ela tem 100 de altura)?",
      "- a base está no chão (nem voando nem enterrada)?",
      "- a borda de luz aparece do lado do sol (no médio)?",
      "- parece da mesma família da paisagem (contorno limpo, sem detalhe que some por dentro)?",
      `Se sim: npm run objeto -- ${arquivo} --gravar (já existe na biblioteca: --gravar --melhorar)`,
    ].join("\n"),
  );
}
