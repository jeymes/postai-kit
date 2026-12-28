// Confere o roteiro contra o schema do molde (o mesmo que o Remotion usa) em
// menos de 1 segundo, ANTES da prévia e do render. Antes (até 28/12/2026) um
// valor errado (pose que não existe, texto 1 letra acima do limite, campo
// faltando) só aparecia depois de o Remotion empacotar o projeto, no meio da
// prévia, e com no máximo 6 problemas por vez: a equipe gastava uma volta por
// erro. Aqui vêm todos de uma vez, cada um numa linha com o campo, o valor que
// veio e o que vale.
//
// Usado pelo renderizar (prévia e vídeo) e pelo conferir. Se algo der errado
// AQUI (esbuild, import), devolve null e quem chamou segue como antes: este
// passo nunca trava um vídeo por defeito dele mesmo.
//
// Uso direto: npm run validar-roteiro -- conteudo/<arquivo>.json
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { explicar, type Resultado } from "../src/moldes/explicar-erro.ts";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");

// Os moldes com roteiro grande, feito pelas equipes. Os outros (Oferta, Lista...) são curtos e o
// Remotion já explica o erro bem rápido.
const ESQUEMAS: Record<string, { arquivo: string; nome: string }> = {
  Mundo3D: { arquivo: "src/moldes/Mundo3D", nome: "mundo3dSchema" },
  Conversa: { arquivo: "src/moldes/Conversa", nome: "conversaSchema" },
  Silhueta: { arquivo: "src/moldes/silhueta/schema", nome: "silhuetaSchema" },
  Documentario: { arquivo: "src/moldes/Documentario", nome: "documentarioSchema" },
};

type Schema = { safeParse: (dados: unknown) => Resultado<unknown> };
let carregados: Record<string, Schema> | null = null;

async function carregar(): Promise<Record<string, Schema>> {
  if (carregados) return carregados;
  const { buildSync } = await import("esbuild");
  const pasta = join(RAIZ, "node_modules", ".cache", "validar-roteiro");
  mkdirSync(pasta, { recursive: true });
  const entrada = join(pasta, "entrada.ts");
  const saida = join(pasta, "esquemas.mjs");
  writeFileSync(entrada, Object.values(ESQUEMAS).map(({ arquivo, nome }) => `export { ${nome} } from ${JSON.stringify(join(RAIZ, arquivo))};`).join("\n"));
  buildSync({
    entryPoints: [entrada],
    outfile: saida,
    bundle: true,
    platform: "node",
    format: "esm",
    jsx: "automatic",
    packages: "external",
    logLevel: "silent",
    loader: { ".png": "empty", ".jpg": "empty", ".svg": "empty", ".css": "empty" },
  });
  // O three avisa que o require é antigo: não é nosso e só polui a saída
  const antes = process.noDeprecation;
  process.noDeprecation = true;
  try {
    const modulo = (await import(`${pathToFileURL(saida).href}?v=${Date.now()}`)) as Record<string, Schema>;
    carregados = Object.fromEntries(Object.entries(ESQUEMAS).map(([molde, { nome }]) => [molde, modulo[nome]]));
  } finally {
    process.noDeprecation = antes;
  }
  return carregados;
}

/**
 * Os problemas do roteiro, um por linha (lista vazia = tudo certo). null = este
 * molde não é conferido aqui ou o validador não rodou (nunca é motivo para parar).
 */
export async function validarRoteiro(molde: string, props: unknown): Promise<string[] | null> {
  if (!ESQUEMAS[molde]) return null;
  try {
    const schema = (await carregar())[molde];
    if (!schema?.safeParse) return null;
    const resultado = schema.safeParse(props);
    if (resultado.success) return [];
    return resultado.error.issues.map((p) => explicar(p, props));
  } catch {
    return null;
  }
}

/** A mensagem para a equipe: todos os problemas e o que fazer. */
export function mensagemDosProblemas(molde: string, problemas: string[]): string {
  const mostrados = problemas.slice(0, 15);
  const resto = problemas.length - mostrados.length;
  return [
    `O roteiro tem ${problemas.length} campo(s) que o molde ${molde} não aceita (conferido antes de gastar a prévia ou o render):`,
    ...mostrados.map((linha) => `- ${linha}`),
    ...(resto > 0 ? [`- e mais ${resto}`] : []),
    "Corrija todos no JSON de uma vez e rode de novo.",
    // A Saúde do kit guarda o fim da saída: a última linha repete o primeiro problema
    `Primeiro problema: ${problemas[0]}`,
  ].join("\n");
}

// Rodado direto (npm run validar-roteiro -- arquivo.json)
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arquivo = process.argv.slice(2).find((arg) => !arg.startsWith("--"));
  if (!arquivo || process.argv.includes("--ajuda") || process.argv.includes("--help")) {
    console.log("Uso: npm run validar-roteiro -- conteudo/<arquivo>.json\nConfere o roteiro contra o molde (Mundo3D, Conversa, Silhueta, Documentario) em segundos, antes da prévia.");
    process.exit(arquivo ? 0 : 1);
  }
  const props = JSON.parse(readFileSync(arquivo, "utf8"));
  const molde = props.molde;
  delete props.molde;
  delete props.capa;
  delete props.post;
  const problemas = await validarRoteiro(molde, props);
  if (problemas === null) console.log(`Molde ${molde}: não conferido aqui (o Remotion confere na prévia).`);
  else if (problemas.length === 0) console.log(`Roteiro certo para o molde ${molde}.`);
  else {
    console.error(mensagemDosProblemas(molde, problemas));
    process.exit(1);
  }
}
