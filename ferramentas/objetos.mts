// Os objetos que o roteiro pede e o kit não tem (09/12/2026): depois do roteiro
// e antes do conferir. Para cada objetos[].tipo que não é do kit nem está em
// objetosProprios, procura nos objetos-prontos/ do kit e na biblioteca do
// Postaí (feita pelas modeladoras de todas as contas) e põe no roteiro. O que
// não existir em lugar nenhum, a modeladora cria (.claude/agents/modeladora.md).
//
// Uso: npm run objetos -- conteudo/<roteiro>.json
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { OBJETOS } from "../src/moldes/mundo3d/nomes-dos-objetos.ts";
import { objetoDePecasSchema, type ObjetoDePecas } from "../src/moldes/mundo3d/pecas.ts";
// Lê o passe do Postaí (~/.postai-passe) para a POSTAI_CHAVE
import { ferramenta } from "./postai.ts";

const caminho = process.argv.slice(2).find((a) => a.endsWith(".json"));
if (!caminho || !existsSync(caminho)) {
  console.error("Uso: npm run objetos -- conteudo/<roteiro>.json");
  process.exit(1);
}
const roteiro = JSON.parse(readFileSync(caminho, "utf8")) as {
  molde?: string;
  objetos?: Array<{ tipo?: string }>;
  objetosProprios?: ObjetoDePecas[];
};
if (roteiro.molde !== "Mundo3D") {
  console.log("Este roteiro não é do Mundo 3D: nada a fazer.");
  process.exit(0);
}
const doKit = new Set<string>(OBJETOS);
const proprios = roteiro.objetosProprios ?? [];
const jaTem = new Set(proprios.map((o) => o.id));
const pedidos = [...new Set((roteiro.objetos ?? []).map((o) => o.tipo ?? "").filter((t) => t && !doKit.has(t) && !jaTem.has(t)))];
if (!pedidos.length) {
  console.log("Todos os objetos do roteiro já existem (do kit ou em objetosProprios).");
  process.exit(0);
}

const achados: ObjetoDePecas[] = [];
const origem: Record<string, string> = {};
const aceitar = (bruto: unknown, de: string) => {
  const lido = objetoDePecasSchema.safeParse(bruto);
  if (!lido.success || !pedidos.includes(lido.data.id) || achados.some((a) => a.id === lido.data.id)) return;
  achados.push(lido.data);
  origem[lido.data.id] = de;
};

// 1) Os que vêm com o kit (objetos-prontos/<id>.json)
const pasta = "objetos-prontos";
if (existsSync(pasta))
  for (const id of pedidos) {
    const arquivo = join(pasta, `${id}.json`);
    if (existsSync(arquivo)) aceitar(JSON.parse(readFileSync(arquivo, "utf8")), "kit");
  }

// 2) A biblioteca do Postaí (sem o acesso, segue só com os do kit)
const resto = pedidos.filter((id) => !achados.some((a) => a.id === id));
let parecidos: Array<{ id: string; nome: string }> = [];
if (resto.length && process.env.POSTAI_CHAVE) {
  try {
    const resposta = JSON.parse(await ferramenta("buscar_objetos", { ids: resto, q: resto.join(" ").replace(/-/g, " ") })) as {
      objetos: unknown[];
      parecidos?: Array<{ id: string; nome: string }>;
    };
    for (const o of resposta.objetos) aceitar(o, "biblioteca");
    parecidos = (resposta.parecidos ?? []).filter((p) => !pedidos.includes(p.id));
  } catch (falha) {
    console.log(`A biblioteca do Postaí não respondeu (${falha instanceof Error ? falha.message : String(falha)}): seguindo com os do kit.`);
  }
} else if (resto.length)
  console.log(
    "Sem o passe do Postaí: procurei só nos objetos-prontos do kit. No PC, chame a ferramenta buscar_objetos do conector com estes ids e ponha os objetos que vierem em objetosProprios do roteiro.",
  );

if (achados.length) {
  roteiro.objetosProprios = [...proprios, ...achados];
  writeFileSync(caminho, `${JSON.stringify(roteiro, null, 2)}\n`);
  console.log(`No roteiro agora (objetosProprios): ${achados.map((a) => `${a.id} (${origem[a.id] === "kit" ? "do kit" : "da biblioteca"})`).join(", ")}.`);
}
const faltam = pedidos.filter((id) => !achados.some((a) => a.id === id));
if (faltam.length) {
  console.log(`\nFALTAM ${faltam.length}: ${faltam.join(", ")}.`);
  if (parecidos.length)
    console.log(`Parecidos que já existem na biblioteca (se servir, troque o tipo no roteiro e rode de novo): ${parecidos.map((p) => `${p.id} (${p.nome})`).join(", ")}.`);
  console.log(
    "Chame a modeladora (.claude/agents/modeladora.md) para cada um: ela monta, confere a ficha, grava na biblioteca e roda este comando de novo. Não troque a história nem anote limite por causa de um objeto que falta.",
  );
}
