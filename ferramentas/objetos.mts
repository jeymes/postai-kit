// Os objetos que o roteiro pede e o kit não tem (09/12/2026): depois do roteiro
// e antes do conferir. Para cada objetos[].tipo que não é do kit nem está em
// objetosProprios, procura nos objetos-prontos/ do kit e na biblioteca do
// Postaí (feita pelas modeladoras de todas as contas) e põe no roteiro. O que
// não existir em lugar nenhum, a modeladora cria (.claude/agents/modeladora.md).
//
// Desde 09/12/2026 traz também as outras espécies da biblioteca que o molde do
// roteiro usa (ESPECIES_DO_MOLDE), na ordem da tabela:
// - "lugar" (Mundo3D): cenario.ambiente e cena.lugar que não são dos 11 do kit
//   vão para lugaresProprios (de objetos-prontos/lugares/, objetos-novos/lugares/ ou
//   da biblioteca), e os objetos que esses lugares espalham entram nos pedidos de objeto.
// - Criaturas que atuam (Mundo3D, 09/12/2026): personagens[].criatura é o id de um objeto
//   com "ator" (espécie objeto). Vem junto com os objetos; a que existe sem ator conta como
//   falta (a modeladora acrescenta o ator e grava com --melhorar).
// - "objeto2d" (Conversa, e o selo da ilustração no Mundo3D, 09/12/2026): cenas[].objetos[].tipo e
//   o objeto do selo (ilustra tipo "objeto") que não são dos 9 do kit vão para objetosProprios2d
//   (de objetos-prontos/2d/, objetos-novos/2d/ ou da biblioteca com especie "objeto2d").
// - "silhueta" (Silhueta, 09/12/2026): cenas[].elementos[].tipo que não são dos 8 do kit vão para
//   elementosProprios (de objetos-prontos/silhueta/, objetos-novos/silhueta/ ou da biblioteca com
//   especie "silhueta"; src/moldes/silhueta/elementos.ts).
//
// Uso: npm run objetos -- conteudo/<roteiro>.json
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { OBJETOS } from "../src/moldes/mundo3d/nomes-dos-objetos.ts";
import { objetoDePecasSchema, type ObjetoDePecas } from "../src/moldes/mundo3d/pecas.ts";
import { AMBIENTES } from "../src/moldes/mundo3d/ambientes.ts";
import { lugarProprioSchema, objetosDoLugar, type LugarProprio } from "../src/moldes/mundo3d/lugares.ts";
import { objeto2dSchema, objetosPedidos2d, type Objeto2D } from "../src/componentes/objetos/objeto2d.ts";
import { eDoKit, elementoDaSilhuetaSchema, type ElementoDaSilhueta } from "../src/moldes/silhueta/elementos.ts";
// Lê o passe do Postaí (~/.postai-passe) para a POSTAI_CHAVE
import { ferramenta } from "./postai.ts";

const caminho = process.argv.slice(2).find((a) => a.endsWith(".json"));
if (!caminho || !existsSync(caminho)) {
  console.error("Uso: npm run objetos -- conteudo/<roteiro>.json");
  process.exit(1);
}
type Roteiro = {
  molde?: string;
  objetos?: Array<{ tipo?: string }>;
  objetosProprios?: ObjetoDePecas[];
  personagens?: Array<{ id?: string; criatura?: string }>;
  cenario?: { ambiente?: string };
  cenas?: Array<{ lugar?: string; objetos?: Array<{ tipo?: unknown }>; ilustra?: Array<{ tipo?: unknown; objeto?: unknown }>; elementos?: Array<{ tipo?: unknown }> }>;
  lugaresProprios?: LugarProprio[];
  objetosProprios2d?: Objeto2D[];
  elementosProprios?: ElementoDaSilhueta[];
};
const roteiro = JSON.parse(readFileSync(caminho, "utf8")) as Roteiro;

/** As espécies da biblioteca que cada molde usa, na ordem em que são trazidas (o lugar traz objetos) */
const ESPECIES_DO_MOLDE: Record<string, readonly string[]> = {
  Mundo3D: ["lugar", "objeto", "objeto2d"],
  Conversa: ["objeto2d"],
  Silhueta: ["silhueta"],
};
const especies = ESPECIES_DO_MOLDE[roteiro.molde ?? ""];
if (!especies) {
  console.log(`Este roteiro (${roteiro.molde ?? "sem molde"}) não usa nada da biblioteca: nada a fazer.`);
  process.exit(0);
}

type Achados<T> = { achados: T[]; faltam: string[]; parecidos: Array<{ id: string; nome: string }>; origem: Record<string, string> };
let semPasseAvisado = false;

/**
 * Procura os ids pedidos: primeiro nas pastas do kit (arquivo <id>.json), depois na
 * biblioteca do Postaí (buscar_objetos com a espécie). `ler` confere o formato.
 */
async function procurar<T extends { id: string }>(especie: string, pedidos: string[], pastas: string[], ler: (bruto: unknown) => T | null): Promise<Achados<T>> {
  const achados: T[] = [];
  const origem: Record<string, string> = {};
  const aceitar = (bruto: unknown, de: string) => {
    const lido = ler(bruto);
    if (!lido || !pedidos.includes(lido.id) || achados.some((a) => a.id === lido.id)) return;
    achados.push(lido);
    origem[lido.id] = de;
  };
  // 1) Os que vêm com o kit (e os que a modeladora acabou de criar, no PC sem o passe)
  for (const pasta of pastas)
    for (const id of pedidos) {
      const arquivo = join(pasta, `${id}.json`);
      if (existsSync(arquivo)) aceitar(JSON.parse(readFileSync(arquivo, "utf8")), pasta.startsWith("objetos-prontos") ? "kit" : "pasta");
    }
  // 2) A biblioteca do Postaí (sem o acesso, segue só com os do kit)
  const resto = pedidos.filter((id) => !achados.some((a) => a.id === id));
  let parecidos: Array<{ id: string; nome: string }> = [];
  if (resto.length && process.env.POSTAI_CHAVE) {
    try {
      const resposta = JSON.parse(
        await ferramenta("buscar_objetos", { ids: resto, q: resto.join(" ").replace(/-/g, " "), ...(especie !== "objeto" ? { especie } : {}) }),
      ) as { objetos: unknown[]; parecidos?: Array<{ id: string; nome: string }> };
      for (const o of resposta.objetos) aceitar(o, "biblioteca");
      parecidos = (resposta.parecidos ?? []).filter((p) => !pedidos.includes(p.id));
    } catch (falha) {
      console.log(`A biblioteca do Postaí não respondeu (${falha instanceof Error ? falha.message : String(falha)}): seguindo com os do kit.`);
    }
  } else if (resto.length && !semPasseAvisado) {
    semPasseAvisado = true;
    console.log(
      "Sem o passe do Postaí: procurei só nas pastas do kit. No PC, chame a ferramenta buscar_objetos do conector com estes ids (e a espécie) e ponha o que vier no roteiro (objetosProprios, lugaresProprios, objetosProprios2d ou elementosProprios).",
    );
  }
  return { achados, faltam: pedidos.filter((id) => !achados.some((a) => a.id === id)), parecidos, origem };
}

const deOnde = (o: Record<string, string>, id: string) => (o[id] === "kit" ? "do kit" : o[id] === "pasta" ? "de objetos-novos" : "da biblioteca");
let mudou = false;
const avisosDeFalta: string[] = [];

// ---------- Lugares criados (Mundo3D) ----------
async function trazerLugares() {
  const proprios = roteiro.lugaresProprios ?? [];
  const jaTem = new Set(proprios.map((l) => l.id));
  const usados = [roteiro.cenario?.ambiente ?? "campo", ...(roteiro.cenas ?? []).map((c) => c.lugar ?? "")];
  const pedidos = [...new Set(usados.filter((id) => id && !(AMBIENTES as readonly string[]).includes(id) && !jaTem.has(id)))];
  if (!pedidos.length) return;
  const r = await procurar("lugar", pedidos, [join("objetos-prontos", "lugares"), join("objetos-novos", "lugares")], (bruto) => {
    const lido = lugarProprioSchema.safeParse(bruto);
    return lido.success ? lido.data : null;
  });
  if (r.achados.length) {
    roteiro.lugaresProprios = [...proprios, ...r.achados];
    mudou = true;
    console.log(`No roteiro agora (lugaresProprios): ${r.achados.map((a) => `${a.id} (${deOnde(r.origem, a.id)})`).join(", ")}.`);
  }
  if (r.faltam.length) {
    avisosDeFalta.push(`FALTAM ${r.faltam.length} lugar(es): ${r.faltam.join(", ")}.`);
    if (r.parecidos.length)
      avisosDeFalta.push(`Lugares parecidos que já existem na biblioteca (se servir, troque o id no roteiro e rode de novo): ${r.parecidos.map((p) => `${p.id} (${p.nome})`).join(", ")}.`);
    avisosDeFalta.push("A modeladora cria cada lugar que falta (espécie lugar, .claude/agents/modeladora.md), grava na biblioteca e roda este comando de novo.");
  }
}

// ---------- Objetos feitos de peças (Mundo3D) ----------
async function trazerObjetos() {
  const doKit = new Set<string>(OBJETOS);
  const proprios = roteiro.objetosProprios ?? [];
  const jaTem = new Set(proprios.map((o) => o.id));
  // Os do roteiro, os que os lugares criados espalham sem trazer junto e as criaturas do elenco
  const dosLugares = (roteiro.lugaresProprios ?? []).flatMap((l) => objetosDoLugar(l));
  const criaturas = [...new Set((roteiro.personagens ?? []).map((p) => p.criatura ?? "").filter(Boolean))];
  const pedidos = [...new Set([...(roteiro.objetos ?? []).map((o) => o.tipo ?? ""), ...dosLugares, ...criaturas].filter((t) => t && !doKit.has(t) && !jaTem.has(t)))];
  if (!pedidos.length) {
    console.log("Todos os objetos do roteiro já existem (do kit ou em objetosProprios).");
    semAtor(criaturas);
    return;
  }
  // objetos-novos: o que a modeladora acabou de criar no PC (sem o passe, ainda não está na biblioteca)
  const r = await procurar("objeto", pedidos, ["objetos-prontos", "objetos-novos"], (bruto) => {
    const lido = objetoDePecasSchema.safeParse(bruto);
    return lido.success ? lido.data : null;
  });
  if (r.achados.length) {
    roteiro.objetosProprios = [...proprios, ...r.achados];
    mudou = true;
    console.log(`No roteiro agora (objetosProprios): ${r.achados.map((a) => `${a.id} (${deOnde(r.origem, a.id)})`).join(", ")}.`);
  }
  semAtor(criaturas);
  if (r.faltam.length) {
    const deCriatura = r.faltam.filter((id) => criaturas.includes(id));
    avisosDeFalta.push(
      `FALTAM ${r.faltam.length}: ${r.faltam.join(", ")}.${deCriatura.length ? ` Criatura${deCriatura.length > 1 ? "s" : ""} que atua${deCriatura.length > 1 ? "m" : ""} (personagem): ${deCriatura.join(", ")}: crie COM ator (seção "Criatura que atua" da modeladora).` : ""}`,
    );
    if (r.parecidos.length)
      avisosDeFalta.push(`Parecidos que já existem na biblioteca (se servir, troque o tipo no roteiro e rode de novo): ${r.parecidos.map((p) => `${p.id} (${p.nome})`).join(", ")}.`);
    avisosDeFalta.push(
      "Chame a modeladora (.claude/agents/modeladora.md) para cada um: ela monta, confere a ficha, grava na biblioteca e roda este comando de novo. Não troque a história nem anote limite por causa de um objeto que falta.",
    );
  }
}

/** A criatura do elenco que existe mas não atua (sem ator): conta como falta */
function semAtor(criaturas: string[]) {
  for (const id of criaturas) {
    const o = (roteiro.objetosProprios ?? []).find((x) => x.id === id);
    if (o && !o.ator)
      avisosDeFalta.push(`SEM ATOR: ${id} existe mas não atua (é um objeto parado); a modeladora acrescenta "ator" e grava com npm run objeto -- <arquivo> --gravar --melhorar.`);
  }
}

// ---------- Objetos 2D (Conversa; no Mundo3D, só o selo da ilustração) ----------
async function trazerObjetos2d() {
  const proprios = roteiro.objetosProprios2d ?? [];
  const jaTem = new Set(proprios.map((o) => (o as { id?: string }).id));
  const pedidos = objetosPedidos2d(roteiro).filter((id) => !jaTem.has(id));
  if (!pedidos.length) {
    if (roteiro.molde === "Conversa") console.log("Todos os objetos 2D do roteiro já existem (do kit ou em objetosProprios2d).");
    return;
  }
  // Só o .data conferido vai para o roteiro: o zod tira o que a biblioteca manda a mais (versao etc.)
  const r = await procurar("objeto2d", pedidos, [join("objetos-prontos", "2d"), join("objetos-novos", "2d")], (bruto) => {
    const lido = objeto2dSchema.safeParse(bruto);
    return lido.success ? lido.data : null;
  });
  if (r.achados.length) {
    roteiro.objetosProprios2d = [...proprios, ...r.achados];
    mudou = true;
    console.log(`No roteiro agora (objetosProprios2d): ${r.achados.map((a) => `${a.id} (${deOnde(r.origem, a.id)})`).join(", ")}.`);
  }
  if (r.faltam.length) {
    avisosDeFalta.push(`FALTAM ${r.faltam.length} objeto(s) 2D: ${r.faltam.join(", ")}.`);
    if (r.parecidos.length)
      avisosDeFalta.push(`Objetos 2D parecidos que já existem na biblioteca (se servir, troque o tipo no roteiro e rode de novo): ${r.parecidos.map((p) => `${p.id} (${p.nome})`).join(", ")}.`);
    avisosDeFalta.push(
      'A modeladora cria cada objeto 2D que falta (especie "objeto2d", seção "Objeto 2D" de .claude/agents/modeladora.md), grava na biblioteca e roda este comando de novo. Não troque a história nem tire o objeto por causa disso.',
    );
  }
}

// ---------- Elementos da Silhueta (09/12/2026) ----------
async function trazerElementos() {
  const proprios = roteiro.elementosProprios ?? [];
  const jaTem = new Set(proprios.map((e) => (e as { id?: string }).id));
  const tipos = (roteiro.cenas ?? []).flatMap((c) => (c.elementos ?? []).map((e) => e.tipo)).filter((t): t is string => typeof t === "string");
  const pedidos = [...new Set(tipos.filter((t) => !eDoKit(t) && !jaTem.has(t)))];
  if (!pedidos.length) {
    console.log("Todos os elementos da Silhueta do roteiro já existem (do kit ou em elementosProprios).");
    return;
  }
  // Pasta própria: o camelo 3D (objetos-prontos/camelo.json) e o da Silhueta têm o mesmo id; o zod
  // da Silhueta recusa o 3D (e a biblioteca separa pela espécie)
  const r = await procurar("silhueta", pedidos, [join("objetos-prontos", "silhueta"), join("objetos-novos", "silhueta")], (bruto) => {
    const lido = elementoDaSilhuetaSchema.safeParse(bruto);
    return lido.success ? lido.data : null;
  });
  if (r.achados.length) {
    roteiro.elementosProprios = [...proprios, ...r.achados];
    mudou = true;
    console.log(`No roteiro agora (elementosProprios): ${r.achados.map((a) => `${a.id} (${deOnde(r.origem, a.id)})`).join(", ")}.`);
  }
  if (r.faltam.length) {
    avisosDeFalta.push(`FALTAM ${r.faltam.length} elemento(s) da Silhueta: ${r.faltam.join(", ")}.`);
    if (r.parecidos.length)
      avisosDeFalta.push(`Elementos parecidos que já existem na biblioteca (se servir, troque o tipo no roteiro e rode de novo): ${r.parecidos.map((p) => `${p.id} (${p.nome})`).join(", ")}.`);
    avisosDeFalta.push(
      'A modeladora cria cada elemento que falta (especie "silhueta", seção "Silhueta" de .claude/agents/modeladora.md; ficha com npm run objeto -- objetos-novos/silhueta/<id>.json), grava na biblioteca e roda este comando de novo. Não troque a história nem tire o elemento por causa disso.',
    );
  }
}

/** Como trazer cada espécie (cada espécie nova acrescenta a sua linha) */
const TRAZER: Record<string, () => Promise<void>> = {
  lugar: trazerLugares,
  objeto: trazerObjetos,
  objeto2d: trazerObjetos2d,
  silhueta: trazerElementos,
};
for (const especie of especies) await TRAZER[especie]?.();

if (mudou) writeFileSync(caminho, `${JSON.stringify(roteiro, null, 2)}\n`);
if (avisosDeFalta.length) console.log(`\n${avisosDeFalta.join("\n")}`);
