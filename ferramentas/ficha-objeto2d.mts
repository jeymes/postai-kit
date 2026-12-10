// A ficha de um objeto 2D do molde Conversa (espécie "objeto2d", 09/12/2026). O
// objeto.mts chama daqui quando o arquivo tem "especie": "objeto2d". Fica num
// arquivo separado para não misturar com as fichas do 3D (objeto, lugar, criatura).
//
// Confere o formato (src/componentes/objetos/objeto2d.ts), mostra as medidas e os
// avisos e tira 2 imagens da composição FichaDoObjeto2D (8 estilos: o objeto na mão,
// ao lado e no selo), com um navegador só. Com --gravar, guarda na biblioteca do
// Postaí (guardar_objeto com especie "objeto2d").
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { OBJETOS_DA_FALA } from "../src/componentes/ilustracao/schema.ts";
import {
  apoioDe,
  avisosDoObjeto2d,
  escalaDoObjeto2d,
  exageroAoLado,
  metadeNaTela,
  objeto2dSchema,
  vaiNaMao,
} from "../src/componentes/objetos/objeto2d.ts";

export async function fichaDoObjeto2d(bruto: unknown, arquivo: string, args: string[]) {
  const conferido = objeto2dSchema.safeParse((bruto as { objeto?: unknown }).objeto ?? bruto);
  if (!conferido.success) {
    console.error("Objeto 2D com problema:");
    for (const p of conferido.error.issues.slice(0, 12)) console.error(`- ${p.path.join(".") || "(objeto)"}: ${p.message}`);
    process.exit(1);
  }
  const objeto = conferido.data;
  if ((OBJETOS_DA_FALA as readonly string[]).includes(objeto.id)) {
    console.error(`"${objeto.id}" já é um objeto do kit: use direto no roteiro, sem criar.`);
    process.exit(1);
  }
  const k = escalaDoObjeto2d(objeto);
  const largura = (objeto.caixa[0] / objeto.caixa[1]) * objeto.cm;
  console.log(
    `${objeto.nome} (${objeto.id}): ${objeto.formas.length} formas, ${Object.keys(objeto.partes ?? {}).length} partes, ${objeto.cm} cm de altura (${largura.toFixed(0)} cm de largura), na mão: ${vaiNaMao(objeto) ? "sim" : "não"}, ao lado: ${apoioDe(objeto)}, na tela ao lado: ${Math.round(objeto.caixa[0] * k * exageroAoLado(objeto) * 0.9)} px de largura (meia largura com o suporte: ${Math.round(metadeNaTela(objeto))} px).`,
  );
  for (const a of avisosDoObjeto2d(objeto)) console.log(`Aviso: ${a}`);

  if (args.includes("--gravar")) {
    const { exigirChave, ferramenta } = await import("./postai.ts");
    exigirChave();
    try {
      console.log(await ferramenta("guardar_objeto", { objeto, especie: "objeto2d", ...(args.includes("--melhorar") ? { melhorar: true } : {}) }));
    } catch (falha) {
      console.error(`Não gravou: ${falha instanceof Error ? falha.message : String(falha)}`);
      process.exit(1);
    }
    process.exit(0);
  }

  // A pasta tem a espécie no caminho: não mistura com um objeto 3D de mesmo id
  const pasta = join("out", "objetos", "objeto2d", objeto.id);
  mkdirSync(pasta, { recursive: true });
  const { tirarImagens } = await import("./varias-imagens.mts");
  // Os quadros 12 e 40 mostram as partes em posições diferentes (compare as duas)
  const fichas = [
    { dados: { objeto, pagina: 1 }, quadro: 12, destino: join(pasta, "ficha-1.jpg") },
    { dados: { objeto, pagina: 2 }, quadro: 40, destino: join(pasta, "ficha-2.jpg") },
  ];
  await tirarImagens("FichaDoObjeto2D", fichas);
  console.log(`Ficha (olhe as 2 imagens, 8 estilos: na mão, ao lado e no selo):\n${fichas.map((f) => `  ${f.destino}`).join("\n")}`);
  console.log(
    [
      "Confira:",
      "- dá para saber o que é nos 8 estilos, inclusive no giz e no neon (ao lado, só o contorno aparece)?",
      "- na mão: do tamanho certo e preso na mão (nem flutuando, nem atravessando o braço)?",
      "- ao lado: inteiro, apoiado na mesa ou no chão, sem cobrir a pessoa?",
      "- no selo: centrado e inteiro?",
      "- as partes mexem pouco e no lugar certo (compare a ficha-1 com a ficha-2)?",
      `Se sim: npm run objeto -- ${arquivo} --gravar (troca um que já existe: --gravar --melhorar)`,
    ].join("\n"),
  );
}
