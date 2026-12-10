// Um objeto novo feito de peças (09/12/2026), para o bicho, o objeto ou a
// construção que o roteiro pede e o kit não tem (camelo, arca, torre, harpa...).
// A modeladora escreve o objeto em JSON (src/moldes/mundo3d/pecas.ts), e este
// comando confere, mostra o objeto no mundo 3D ao lado de uma pessoa (para ver o
// tamanho) em 3 planos, e com --gravar guarda na biblioteca do Postaí, para
// esta e as próximas contas usarem sem criar de novo.
//
// Desde 09/12/2026 vale para outras espécies da biblioteca, pelo campo "especie" no
// topo do arquivo (sem ele, "objeto"): cada espécie tem a sua ficha em FICHAS.
// - "lugar": um lugar criado do Mundo 3D (src/moldes/mundo3d/lugares.ts): a ficha é
//   uma pessoa no lugar em 3 planos (aberto, médio-aberto e de baixo), em out/lugares/<id>/.
// - O objeto com "ator" (criatura que atua, 09/12/2026, src/moldes/mundo3d/criatura.ts):
//   a ficha é a criatura atuando ao lado de uma pessoa (andando, falando e de perto), em
//   out/objetos/<id>/; com --acoes, uma 4ª imagem rugindo.
// - "objeto2d": um objeto 2D do molde Conversa (src/componentes/objetos/objeto2d.ts,
//   ficha em ferramentas/ficha-objeto2d.mts): o objeto na mão, ao lado e no selo em 8
//   estilos, em out/objetos/objeto2d/<id>/ficha-1..2.jpg.
// - "silhueta": um elemento da paisagem do molde Silhueta (src/moldes/silhueta/elementos.ts,
//   ficha em ferramentas/ficha-silhueta.mts): o elemento ao lado da pessoa no aberto, de
//   perto e andando (se tem pernas), em out/objetos/silhueta/<id>/ficha-1..3.jpg.
//
// Uso:
//   npm run objeto -- objetos-novos/<id>.json [--ambiente deserto]   confere e faz a ficha (olhe as 3 imagens)
//   npm run objeto -- objetos-novos/lugares/<id>.json [--hora noite] a ficha de um lugar
//   npm run objeto -- objetos-novos/<id>.json --gravar               grava na biblioteca do Postaí
//   npm run objeto -- objetos-novos/<id>.json --gravar --melhorar    troca um que já existe (só se ficou melhor)
//   npm run objeto -- objetos-novos/2d/<id>.json                     objeto 2D do Conversa (especie "objeto2d")
//   npm run objeto -- objetos-novos/silhueta/<id>.json [--cenario deserto] [--camada longe]   elemento da Silhueta
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { avisosDoObjeto, medidasDoObjeto, objetoDePecasSchema, type ObjetoDePecas } from "../src/moldes/mundo3d/pecas.ts";
import { OBJETOS } from "../src/moldes/mundo3d/nomes-dos-objetos.ts";
import { AMBIENTES } from "../src/moldes/mundo3d/ambientes.ts";
import { avisosDoLugar, LIMITES_DO_LUGAR, lugarProprioSchema, objetosDoLugar } from "../src/moldes/mundo3d/lugares.ts";
import { medidasDaCriatura } from "../src/moldes/mundo3d/criatura.ts";
import { quadrosDaCenaDoMundo3D } from "../src/moldes/tempos.ts";
import { fichaDoObjeto2d } from "./ficha-objeto2d.mts";
import { fichaDaSilhueta } from "./ficha-silhueta.mts";

const args = process.argv.slice(2);
const arquivo = args.find((a) => !a.startsWith("--") && a.endsWith(".json"));
const valor = (nome: string) => {
  const i = args.indexOf(`--${nome}`);
  return i >= 0 ? args[i + 1] : undefined;
};
if (!arquivo || !existsSync(arquivo)) {
  console.error(
    "Uso: npm run objeto -- objetos-novos/<id>.json [--ambiente <ambiente>] [--gravar] (lugar: objetos-novos/lugares/<id>.json [--hora noite]; objeto 2D: objetos-novos/2d/<id>.json; Silhueta: objetos-novos/silhueta/<id>.json [--cenario deserto] [--camada longe])",
  );
  process.exit(1);
}

const lido = JSON.parse(readFileSync(arquivo, "utf8"));

/** Guarda na biblioteca do Postaí (a ferramenta guardar_objeto, com a espécie) */
async function gravar(dado: unknown, especie: string) {
  const { exigirChave, ferramenta } = await import("./postai.ts");
  exigirChave();
  try {
    console.log(
      await ferramenta("guardar_objeto", { objeto: dado, ...(especie !== "objeto" ? { especie } : {}), ...(args.includes("--melhorar") ? { melhorar: true } : {}) }),
    );
  } catch (falha) {
    const motivo = falha instanceof Error ? falha.message : String(falha);
    // "Já existe" não é falha do kit (não vai para a Saúde do kit): é a vez de usar o de lá ou melhorar
    if (/Já existe/.test(motivo)) {
      console.log(
        `Não gravou: ${motivo}\nSe foi você que gravou esse mesmo item antes nesta rodada (e agora ajustou a ficha), mande de novo com --gravar --melhorar.`,
      );
      process.exit(1);
    }
    console.error(`Não gravou: ${motivo}`);
    process.exit(1);
  }
  process.exit(0);
}

/** Tira as prévias de um roteiro de ficha e guarda em `pasta` como ficha-1..3.jpg (pulando as `pular` primeiras cenas) */
function tirarFicha(roteiro: unknown, nome: string, pasta: string, pular = 0, quantas = 3) {
  mkdirSync("conteudo", { recursive: true });
  const caminho = join("conteudo", `${nome}.json`);
  writeFileSync(caminho, JSON.stringify(roteiro, null, 2));
  rmSync(join("out", nome), { recursive: true, force: true });
  const r = spawnSync("npm", ["run", "--silent", "previa", "--", caminho, "--tudo"], { encoding: "utf8" });
  rmSync(caminho, { force: true });
  if (r.status !== 0) {
    console.error(`A ficha não saiu:\n${`${r.stdout}\n${r.stderr}`.trim().split("\n").slice(-12).join("\n")}`);
    process.exit(1);
  }
  mkdirSync(pasta, { recursive: true });
  const fichas = Array.from({ length: quantas }, (_, i) => i + 1).flatMap((n) => {
    const de = join("out", nome, `previa-${n + pular}.jpg`);
    if (!existsSync(de)) return [];
    const para = join(pasta, `ficha-${n}.jpg`);
    writeFileSync(para, readFileSync(de));
    return [para];
  });
  rmSync(join("out", nome), { recursive: true, force: true });
  return fichas;
}

/** A pessoa das fichas (1,7 m, para ver o tamanho) */
const PESSOA = { pele: "#D9A273", cabelo: "#4A3226", roupa: "#3E6E8E", calca: "#3B4A6B", sapato: "#8B5A2B", penteado: "curto", roupaEstilo: "blusa" };

// ---------- Objeto feito de peças ----------
async function fichaDoObjeto(bruto: unknown) {
  const conferido = objetoDePecasSchema.safeParse((bruto as { objeto?: unknown }).objeto ?? bruto);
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

  if (objeto.ator) {
    const c = medidasDaCriatura(objeto);
    console.log(
      `Criatura que atua: ${c.alto.toFixed(2)} m de altura, raio do corpo ${c.raio.toFixed(2)} m, passada ${c.passada.toFixed(2)} m, cabeça ${c.cabeca.toFixed(2)} m, rosto em [${c.rosto.map((v) => v.toFixed(2)).join(", ")}].`,
    );
  }

  if (args.includes("--gravar")) await gravar(objeto, "objeto");
  if (objeto.ator) return fichaDaCriatura(objeto);

  // A ficha: o objeto no mundo, uma pessoa ao lado (1,7 m, para ver o tamanho), em 3 planos
  const grande = Math.max(m.largura, m.fundo);
  const longe = Math.max(1.4, 0.7 + grande / 2);
  const roteiro = {
    molde: "Mundo3D",
    bonecos: "pecas",
    titulo: objeto.nome,
    personagens: [{ id: "pessoa", onde: [-0.9, 2.6], visual: PESSOA, detalhes3d: { figurino: "tunica-longa", acessorio: "nenhum" } }],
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
  const fichas = tirarFicha(roteiro, `.ficha-${objeto.id}`, join("out", "objetos", objeto.id));
  console.log(`Ficha (olhe as ${fichas.length} imagens: aberto, médio e de baixo):\n${fichas.map((f) => `  ${f}`).join("\n")}`);
  console.log(
    "Confira: dá para reconhecer o que é de longe? Está do tamanho certo perto da pessoa? Está no chão (nem voando nem enterrado)? As cores são as do estilo (foscas, sem preto puro)? Se sim: npm run objeto -- " +
      `${arquivo} --gravar`,
  );
}

// ---------- Criatura que atua (09/12/2026) ----------
/** A ficha da criatura: ela anda ao lado de uma pessoa, fala olhando para ela e de perto (e ruge, com --acoes) */
function fichaDaCriatura(objeto: ObjetoDePecas) {
  const c = medidasDaCriatura(objeto);
  const andar = "Ela anda de um lado para o outro, devagar, para ver as pernas.";
  // Anda a cena inteira (a prévia pega 75% da cena: o meio do passo)
  const quadros = quadrosDaCenaDoMundo3D({ fala: andar });
  const inicio: [number, number] = [-(0.6 + c.raio * 0.6), 1.6];
  // Até 2,5 m: mais longe, o plano aberto abria para caber a pessoa e a criatura ficava pequena
  const ate: [number, number] = [inicio[0] + Math.min(2.5, (1.15 * quadros) / 30), 1.6];
  const pessoa: [number, number] = [inicio[0] - c.raio - 1.6, 2.6];
  // Sem cortes: cada cena com o plano dela (nos primeiros 10 s o vídeo corta a cada ~1,8 s)
  const parada = { cortar: false };
  const rugir = "E agora um rugido bem alto, com a cabeça para cima e a boca aberta.";
  const quadrosDoRugido = quadrosDaCenaDoMundo3D({ fala: rugir });
  const roteiro = {
    molde: "Mundo3D",
    bonecos: "pecas",
    titulo: objeto.nome,
    personagens: [
      { id: "pessoa", onde: pessoa, visual: PESSOA, detalhes3d: { figurino: "tunica-longa", acessorio: "nenhum" } },
      { id: "criatura", criatura: objeto.id, onde: inicio },
    ],
    vozes: { criatura: { voz: "pm_santa" } },
    multidao: null,
    cenario: { ambiente: valor("ambiente") ?? "campo", hora: "dia", figurantes: false },
    objetosProprios: [objeto],
    cenas: [
      { fala: andar, plano: "aberto", foco: "criatura", camera: parada, acoes: [{ quem: "criatura", em: 0.2, acao: "andar", ate }] },
      {
        fala: "Agora ela fala, e a boca abre e fecha com as palavras.",
        quem: "criatura",
        plano: "medio-aberto",
        foco: "criatura",
        camera: parada,
        acoes: [{ quem: "criatura", em: "Agora", acao: "olhar", para: "pessoa" }],
      },
      {
        fala: "De perto: os olhos, a boca e a cabeça no meio da tela.",
        quem: "criatura",
        plano: "close",
        foco: "criatura",
        camera: parada,
        // A boca fica aberta na imagem (sem a voz, a boca da fala pode cair fechada no quadro da prévia)
        estados: { criatura: { pose: "normal", expressao: "surpresa" } },
      },
      ...(args.includes("--acoes")
        ? [
            {
              fala: rugir,
              plano: "medio-aberto",
              foco: "criatura",
              camera: parada,
              // O meio do rugido cai nos 75% da cena (a prévia)
              acoes: [{ quem: "criatura", em: Math.max(0, (0.75 * quadrosDoRugido - 9) / 30), acao: "rugir" }],
            },
          ]
        : []),
    ],
    voz: "pm_alex",
    idioma: "pt",
    // Com a legenda: sem ela (o modo da capa), a criatura não fala e a boca não mexe na ficha
    semLegenda: false,
  };
  const quantas = args.includes("--acoes") ? 4 : 3;
  const fichas = tirarFicha(roteiro, `.ficha-${objeto.id}`, join("out", "objetos", objeto.id), 0, quantas);
  console.log(`Ficha da criatura (olhe as ${fichas.length} imagens: andando, falando, de perto${quantas > 3 ? " e rugindo" : ""}):\n${fichas.map((f) => `  ${f}`).join("\n")}`);
  console.log(
    [
      "Confira:",
      "- as pernas alternam (uma na frente, outra atrás) e tocam o chão?",
      "- a boca abre e se vê de frente e de lado (o \"dentro\" escuro aparece)?",
      "- os olhos estão no rosto, grandes, e se veem de três quartos?",
      "- a cabeça cabe inteira no close?",
      "- nada atravessa o corpo (perna na barriga, asa no chão, boca solta no ar)?",
      `Se sim: npm run objeto -- ${arquivo} --gravar (já existe sem ator na biblioteca: --gravar --melhorar)`,
    ].join("\n"),
  );
}

// ---------- Lugar criado do Mundo 3D (09/12/2026) ----------
/** Um objeto feito de peças que o lugar espalha e não traz junto: dos prontos do kit ou dos novos da modeladora */
function objetoLocal(id: string): ObjetoDePecas | null {
  for (const pasta of ["objetos-prontos", "objetos-novos"]) {
    const caminho = join(pasta, `${id}.json`);
    if (!existsSync(caminho)) continue;
    const bruto = JSON.parse(readFileSync(caminho, "utf8"));
    const o = objetoDePecasSchema.safeParse(bruto.objeto ?? bruto);
    if (o.success) return o.data;
  }
  return null;
}

async function fichaDoLugar(bruto: unknown) {
  const conferido = lugarProprioSchema.safeParse(bruto);
  if (!conferido.success) {
    console.error("Lugar com problema:");
    for (const p of conferido.error.issues.slice(0, 12)) console.error(`- ${p.path.join(".") || "(lugar)"}: ${p.message}`);
    process.exit(1);
  }
  const lugar = conferido.data;
  if ((AMBIENTES as readonly string[]).includes(lugar.id)) {
    console.error(`"${lugar.id}" já é um lugar do kit: use direto em cenario.ambiente ou em lugar, sem criar.`);
    process.exit(1);
  }
  // Os objetos que ele espalha e não traz junto: precisam existir antes (a modeladora cria, espécie objeto)
  const deFora = objetosDoLugar(lugar);
  const achados = deFora.map((id) => objetoLocal(id)).filter((o): o is ObjetoDePecas => Boolean(o));
  const faltam = deFora.filter((id) => !achados.some((o) => o.id === id));
  if (faltam.length) {
    console.error(
      `O lugar espalha ${faltam.join(", ")}, que não existe${faltam.length > 1 ? "m" : ""} (nem no kit, nem em "objetos" do lugar, nem em objetos-prontos/ ou objetos-novos/): crie com a modeladora antes (espécie objeto) ou ponha em "objetos" do lugar.`,
    );
    process.exit(1);
  }
  const bytes = JSON.stringify(lugar).length;
  console.log(
    `${lugar.nome} (${lugar.id}): base ${lugar.base}, ${lugar.objetos?.length ?? 0} objeto(s) do lugar, ${(lugar.espalhar ?? []).reduce((s, e) => s + e.quantos, 0)} espalhado(s), ${lugar.fixos?.length ?? 0} fixo(s), ${bytes} letras (até ${LIMITES_DO_LUGAR.bytes}).`,
  );
  for (const a of avisosDoLugar(lugar, achados.map((o) => o.id))) console.log(`Aviso: ${a}`);

  if (args.includes("--gravar")) await gravar(lugar, "lugar");

  // A ficha: uma pessoa no meio do lugar, com a roupa que o lugar pede, em 3 planos
  const hora = valor("hora");
  const roteiro = {
    molde: "Mundo3D",
    bonecos: "pecas",
    titulo: lugar.nome,
    personagens: [{ id: "pessoa", onde: [0, 2.6], visual: PESSOA }],
    multidao: null,
    cenario: { ambiente: lugar.id, hora: hora ?? lugar.hora ?? "dia", figurantes: false },
    lugaresProprios: [hora ? { ...lugar, hora } : lugar],
    ...(achados.length ? { objetosProprios: achados } : {}),
    // A 1ª cena é só a entrada: nos primeiros 10 s o vídeo corta de plano a cada ~1,8 s
    // (camera.ts), e a ficha quer os 3 planos certos; ela fica de fora das fichas
    cenas: [
      {
        fala: "Este é o lugar inteiro, visto com calma, de um lado e do outro, com a pessoa parada no meio dele, enquanto a câmera passeia devagar por tudo o que tem em volta, perto e longe.",
        plano: "aberto",
        foco: "pessoa",
        estados: { pessoa: { pose: "normal", expressao: "neutra" } },
      },
      { fala: "Olhe este lugar de longe, inteiro, com a pessoa no meio dele.", plano: "aberto", foco: "pessoa", estados: { pessoa: { pose: "apontando", expressao: "feliz" } } },
      { fala: "Agora um pouco mais perto, andando pelo lugar.", plano: "medio-aberto", foco: "pessoa", estados: { pessoa: { pose: "normal", expressao: "surpresa", ate: [1.5, 1.8] } } },
      { fala: "E de baixo, para ver o céu e o fundo.", plano: "de-baixo", foco: "pessoa", estados: { pessoa: { pose: "normal", expressao: "neutra" } } },
    ],
    voz: "pm_alex",
    idioma: "pt",
    semLegenda: true,
  };
  const fichas = tirarFicha(roteiro, `.ficha-lugar-${lugar.id}`, join("out", "lugares", lugar.id), 1);
  console.log(`Ficha (olhe as ${fichas.length} imagens: aberto, médio-aberto e de baixo):\n${fichas.map((f) => `  ${f}`).join("\n")}`);
  console.log(
    "Confira: dá para saber onde é sem ler? A pessoa se destaca do fundo? Nada tapa a pessoa nem o caminho? O céu não estourou nem ficou preto? Os objetos espalhados estão no chão e em escala? Combina com o low-poly fosco do kit? Se sim: npm run objeto -- " +
      `${arquivo} --gravar`,
  );
}

/** A ficha de cada espécie da biblioteca (cada espécie nova acrescenta a sua linha) */
const FICHAS: Record<string, (bruto: unknown) => Promise<void>> = {
  objeto: fichaDoObjeto,
  lugar: fichaDoLugar,
  objeto2d: (bruto) => fichaDoObjeto2d(bruto, arquivo, args),
  silhueta: (bruto) => fichaDaSilhueta(bruto, arquivo, args),
};

const especie = String(lido.especie ?? lido.objeto?.especie ?? "objeto");
const ficha = FICHAS[especie];
if (!ficha) {
  console.error(`Espécie "${especie}" sem ficha (vale ${Object.keys(FICHAS).join(", ")}).`);
  process.exit(1);
}
await ficha(lido);
