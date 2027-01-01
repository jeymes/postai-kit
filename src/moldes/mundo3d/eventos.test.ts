import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { luzDaHora, PALETAS } from "./ambientes.ts";
import { quadroDaAcao } from "./atuacao.ts";
import {
  aplicarClima,
  CAIXAS,
  CLIMA_NEUTRO,
  climaNoQuadro,
  eventoSchema,
  eventosDaCenaSchema,
  intensidade,
  LIMITES_DOS_EVENTOS,
  particula,
  particulasDoQuadro,
  planejarEventos,
  raiosDaTempestade,
  sonsDosEventos,
  tremorDaCamera,
  type ContextoDosEventos,
} from "./eventos.ts";
import { linhaDoTempo } from "./plano.ts";

type CenaDeTeste = { fala: string; plano: string; foco: string; lugar?: string; eventos?: unknown[] };
const contexto = (cenas: CenaDeTeste[], ambiente = "campo"): ContextoDosEventos => ({
  ondeDe: (id) => (id === "noe" ? [0, 2.6] : null),
  focoDe: () => [0, 2.6],
  lugarDaCena: (n) => {
    let l = ambiente;
    for (let k = 0; k <= n; k++) l = cenas[k]?.lugar ?? l;
    return l;
  },
  interior: (n) => {
    let l = ambiente;
    for (let k = 0; k <= n; k++) l = cenas[k]?.lugar ?? l;
    return l === "salao";
  },
});
const planejar = (cenas: CenaDeTeste[], ambiente = "campo") => {
  const linha = linhaDoTempo(cenas);
  return { linha, eventos: planejarEventos(linha, contexto(cenas, ambiente), 1234) };
};

const DILUVIO = [
  { tipo: "tempestade", em: "chuva", forca: 0.9, continua: true },
  { tipo: "enchente", em: "águas", forca: 0.8 },
];

test("o formato aceita os exemplos e recusa o que não existe", () => {
  for (const e of DILUVIO) assert.ok(eventoSchema.safeParse(e).success);
  assert.ok(eventoSchema.safeParse({ tipo: "fogo", em: "pegou", onde: [2.5, -1], cresce: true, forca: 0.8 }).success);
  assert.ok(eventoSchema.safeParse({ tipo: "explosao", em: "explosão", onde: "noe" }).success);
  assert.equal(eventoSchema.parse({ tipo: "chuva" }).forca, 0.6);
  assert.ok(!eventoSchema.safeParse({ tipo: "furacao" }).success);
  assert.equal(eventoSchema.parse({ tipo: "chuva", forca: 1.5 }).forca, 1); // acima de 1 vira 1
  assert.ok(!eventoSchema.safeParse({ tipo: "chuva", forca: -0.5 }).success);
  assert.ok(!eventoSchema.safeParse({ tipo: "fumaca", cor: "vermelho" }).success);
  assert.ok(!eventosDaCenaSchema.safeParse(Array.from({ length: 5 }, () => ({ tipo: "chuva" }))).success);
});

test("a palavra vira quadro como nas ações; sem em, o começo da cena; ate em segundos corta o fim", () => {
  const cenas: CenaDeTeste[] = [
    { fala: "O céu ficou escuro e começou a chover forte.", plano: "aberto", foco: "noe", eventos: [{ tipo: "chuva", em: "chover" }] },
    { fala: "Noé olhou para cima e esperou.", plano: "medio", foco: "noe", eventos: [{ tipo: "nevoa" }, { tipo: "poeira", ate: 1 }] },
    { fala: "Depois tudo ficou calmo de novo.", plano: "aberto", foco: "noe" },
  ];
  const { linha, eventos } = planejar(cenas);
  const chuva = eventos.find((e) => e.tipo === "chuva");
  assert.equal(chuva?.inicio, quadroDaAcao(linha[0], "chover"));
  assert.equal(chuva?.fim, linha[0].fim);
  const nevoa = eventos.find((e) => e.tipo === "nevoa");
  assert.equal(nevoa?.inicio, linha[1].inicio);
  const poeira = eventos.find((e) => e.tipo === "poeira");
  assert.ok(poeira && poeira.fim <= linha[1].inicio + 30 + 20 + 2 && poeira.fim < linha[1].fim);
});

test("continua passa para a cena seguinte, para na troca de lugar e com o mesmo tipo em forca 0", () => {
  const cenas: CenaDeTeste[] = [
    { fala: "Começou a chover sem parar no campo.", plano: "aberto", foco: "noe", eventos: [{ tipo: "chuva", em: "chover", continua: true }, { tipo: "escurecer" }, { tipo: "enchente", em: "campo", forca: 0.5 }] },
    { fala: "A chuva seguiu a noite inteira.", plano: "medio", foco: "noe" },
    { fala: "Até que a chuva parou e o sol voltou.", plano: "aberto", foco: "noe", eventos: [{ tipo: "chuva", em: "parou", forca: 0 }, { tipo: "clarear", em: "sol" }] },
    { fala: "Longe dali, no deserto, fazia calor.", plano: "aberto", foco: "noe", lugar: "deserto", eventos: [{ tipo: "neve", continua: true }] },
    { fala: "E a neve seguiu caindo no deserto.", plano: "medio", foco: "noe" },
  ];
  const { linha, eventos } = planejar(cenas);
  const chuva = eventos.find((e) => e.tipo === "chuva");
  const parou = quadroDaAcao(linha[2], "parou") as number;
  assert.ok(chuva);
  assert.ok(intensidade(chuva, linha[1].inicio + 10) > 0.5, "a chuva continua na cena 2");
  assert.equal(chuva.fim, parou + 20, "forca 0 desliga a chuva (some em 20 quadros)");
  assert.equal(intensidade(chuva, parou + 20), 0);
  // O clarear apaga o escurecer
  const escurecer = eventos.find((e) => e.tipo === "escurecer");
  const sol = quadroDaAcao(linha[2], "sol") as number;
  assert.equal(escurecer?.fim, sol + 20);
  // A enchente persiste depois da cena dela, até o lugar mudar
  const enchente = eventos.find((e) => e.tipo === "enchente");
  assert.ok(enchente && intensidade(enchente, linha[2].fim - 1) > 0.4);
  assert.equal(enchente?.fim, linha[3].inicio);
  assert.equal(climaNoQuadro(eventos, linha[3].inicio + 5).agua, 0, "a troca de lugar tira a água");
  // A neve continua até o fim do vídeo (o mesmo lugar)
  const neve = eventos.find((e) => e.tipo === "neve");
  assert.ok(neve && intensidade(neve, linha[4].fim - 2) > 0.5);
});

test("o mesmo tipo que chega de novo emenda sem cair a zero", () => {
  const cenas: CenaDeTeste[] = [
    { fala: "Chovia de leve no campo.", plano: "aberto", foco: "noe", eventos: [{ tipo: "chuva", forca: 0.4, continua: true }] },
    { fala: "E a chuva apertou de repente.", plano: "medio", foco: "noe", eventos: [{ tipo: "chuva", em: "apertou", forca: 0.9 }] },
  ];
  const { linha, eventos } = planejar(cenas);
  const q = quadroDaAcao(linha[1], "apertou") as number;
  const antes = climaNoQuadro(eventos, q - 1).chuva;
  assert.ok(antes > 0.2);
  for (let k = q; k < linha[1].fim - 20; k++) assert.ok(climaNoQuadro(eventos, k).chuva >= antes - 0.01);
});

test("a força entra, fica e sai; a explosão é um impulso", () => {
  const cenas: CenaDeTeste[] = [
    { fala: "De repente uma explosão sacudiu o chão e a chuva caiu forte por muito tempo.", plano: "aberto", foco: "noe", eventos: [{ tipo: "explosao", em: "explosão", forca: 0.9 }, { tipo: "chuva", forca: 0.8 }] },
  ];
  const { eventos } = planejar(cenas);
  const chuva = eventos.find((e) => e.tipo === "chuva")!;
  assert.equal(intensidade(chuva, chuva.inicio - 1), 0);
  assert.ok(Math.abs(intensidade(chuva, chuva.inicio + 60) - 0.8) < 1e-9);
  assert.equal(intensidade(chuva, chuva.fim), 0);
  const ex = eventos.find((e) => e.tipo === "explosao")!;
  const pico = intensidade(ex, ex.inicio + 3);
  for (let dt = 0; dt < 40; dt++) assert.ok(intensidade(ex, ex.inicio + dt) <= pico + 1e-9);
  assert.ok(Math.abs(pico - 0.9) < 1e-9);
  assert.ok(intensidade(ex, ex.inicio + 45) < 0.05);
});

test("o clima: tempestade escurece, venta e chove; terremoto treme só no trecho; o mesmo quadro dá o mesmo clima", () => {
  const cenas: CenaDeTeste[] = [
    { fala: "Veio a tempestade e o vento sacudia tudo por muito tempo sem parar.", plano: "aberto", foco: "noe", eventos: [{ tipo: "tempestade", forca: 0.9 }] },
    { fala: "Depois o chão começou a tremer forte de repente.", plano: "medio", foco: "noe", eventos: [{ tipo: "terremoto", em: "tremer", ate: "forte", forca: 0.8 }] },
  ];
  const { linha, eventos } = planejar(cenas);
  const c = climaNoQuadro(eventos, linha[0].inicio + 80);
  assert.ok(c.escuro >= 0.6 && c.vento > 0.8 && c.chuva > 0.8);
  assert.deepEqual(climaNoQuadro(eventos, linha[0].inicio + 80), c);
  const tremer = quadroDaAcao(linha[1], "tremer") as number;
  assert.equal(climaNoQuadro(eventos, tremer - 1).tremor, 0);
  assert.ok(climaNoQuadro(eventos, tremer + 15).tremor > 0.5);
  assert.equal(climaNoQuadro(eventos, linha[1].fim - 1).tremor, 0);
});

test("sem eventos o clima é neutro e a luz é a de sempre", () => {
  assert.deepEqual(climaNoQuadro([], 100), CLIMA_NEUTRO);
  for (const lugar of Object.keys(PALETAS) as Array<keyof typeof PALETAS>)
    for (const hora of ["dia", "tarde", "noite"] as const) {
      const luz = luzDaHora(PALETAS[lugar], hora);
      assert.deepEqual(aplicarClima(luz, CLIMA_NEUTRO, luzDaHora(PALETAS[lugar], "dia")), luz);
    }
});

test("escurecer de noite não apaga a luz do céu (a pessoa não some)", () => {
  const luz = luzDaHora(PALETAS.campo, "noite");
  const escura = aplicarClima(luz, { ...CLIMA_NEUTRO, escuro: 1 }, luzDaHora(PALETAS.campo, "dia"));
  assert.ok(escura.forcaDoCeu >= Math.min(luz.forcaDoCeu, 0.35));
  const dia = aplicarClima(luzDaHora(PALETAS.campo, "noite"), { ...CLIMA_NEUTRO, dia: 1 }, luzDaHora(PALETAS.campo, "dia"));
  assert.equal(dia.forcaDoSol, luzDaHora(PALETAS.campo, "dia").forcaDoSol);
});

test("o tremor da câmera é determinístico e pequeno", () => {
  for (let q = 0; q < 400; q += 3) {
    const t = tremorDaCamera(q, 0.8, 77);
    assert.deepEqual(t, tremorDaCamera(q, 0.8, 77));
    assert.ok(Math.abs(t.dx) <= 0.12 * 0.8 + 1e-9 && Math.abs(t.dy) <= 0.12 * 0.8 + 1e-9 && Math.abs(t.dz) <= 0.12 * 0.8 + 1e-9);
  }
  assert.deepEqual(tremorDaCamera(50, 0, 77), { dx: 0, dy: 0, dz: 0, rolar: 0 });
});

test("as partículas ficam na caixa em volta da câmera, não pulam e somem perto da lente", () => {
  for (const tipo of ["chuva", "neve", "poeira"] as const) {
    const { lado: L, altura: H } = CAIXAS[tipo];
    for (const centro of [[0, 0], [13.7, -42.1], [-80, 9]] as Array<[number, number]>) {
      const lente: [number, number, number] = [centro[0], 1.6, centro[1] + 7];
      for (let i = 0; i < 40; i++) {
        let antes: [number, number, number] | null = null;
        for (let q = 0; q < 300; q++) {
          const p = particula(tipo, i, q, centro, lente, 99, q * 0.5);
          if (p) {
            assert.ok(Math.abs(p[0] - centro[0]) <= L / 2 + 1e-9 && Math.abs(p[2] - centro[1]) <= L / 2 + 1e-9 && p[1] >= 0 && p[1] <= H, `${tipo} fora da caixa`);
            assert.ok(Math.hypot(p[0] - lente[0], p[1] - lente[1], p[2] - lente[2]) >= CAIXAS[tipo].perto);
            if (antes) {
              const salto: number = Math.hypot(p[0] - antes[0], p[1] - antes[1], p[2] - antes[2]);
              const dobrou: boolean = Math.abs(p[1] - antes[1]) > H / 2 || Math.abs(p[0] - antes[0]) > L / 2 || Math.abs(p[2] - antes[2]) > L / 2;
              assert.ok(dobrou || salto < 0.6, `${tipo} pulou ${salto.toFixed(2)} m`);
            }
          }
          antes = p;
        }
      }
    }
  }
  // A câmera anda: a partícula que não dobrou fica no mesmo lugar do mundo
  const a = particula("neve", 3, 10, [0, 0], [0, 1.6, 7], 5, 0);
  const b = particula("neve", 3, 10, [0.5, 0.3], [0.5, 1.6, 7.3], 5, 0);
  assert.ok(a && b && Math.hypot(a[0] - b[0], a[2] - b[2]) < 1e-9);
});

test("a soma das partículas nunca passa do limite", () => {
  const n = particulasDoQuadro({ ...CLIMA_NEUTRO, chuva: 1, neve: 1, poeira: 1 }, 290);
  assert.ok(n.chuva + n.neve + n.poeira + 290 <= LIMITES_DOS_EVENTOS.particulas);
  assert.deepEqual(particulasDoQuadro({ ...CLIMA_NEUTRO, chuva: 0.5 }), { chuva: 600, neve: 0, poeira: 0 });
});

test("os raios da tempestade ficam no trecho e nunca dois clarões a menos de 1 s", () => {
  const cenas: CenaDeTeste[] = [
    { fala: "A tempestade caiu com raios e trovões, e uma explosão iluminou a noite inteira por um bom tempo.", plano: "aberto", foco: "noe", eventos: [{ tipo: "tempestade", forca: 1, continua: true }, { tipo: "explosao", em: "explosão" }, { tipo: "raio", em: "iluminou" }] },
    { fala: "E os raios seguiram caindo por muito tempo no campo aberto.", plano: "medio", foco: "noe" },
  ];
  const { eventos } = planejar(cenas);
  const tempestade = eventos.find((e) => e.tipo === "tempestade")!;
  const raios = raiosDaTempestade(tempestade);
  assert.ok(raios.length >= 2);
  const claroes = [...raios, ...eventos.filter((e) => (e.tipo === "explosao" || e.tipo === "raio") && e.clarao).map((e) => e.inicio)].sort((a, b) => a - b);
  for (let k = 1; k < claroes.length; k++) assert.ok(claroes[k] - claroes[k - 1] >= LIMITES_DOS_EVENTOS.quadrosEntreClaroes);
  for (const r of raios) assert.ok(r >= tempestade.inicio && r < tempestade.fim);
  // O clarão na tela nunca passa do máximo
  for (let q = 0; q < tempestade.fim; q++) assert.ok(climaNoQuadro(eventos, q).clarao <= LIMITES_DOS_EVENTOS.claraoMaximo);
});

test("lugar fechado: a chuva não é desenhada, mas o som fica; os loops nunca passam de 3", () => {
  const cenas: CenaDeTeste[] = [
    {
      fala: "Dentro do salão ouvia-se a chuva, o vento, o fogo, a água e o chão tremendo.",
      plano: "aberto",
      foco: "noe",
      eventos: [{ tipo: "chuva" }, { tipo: "fogo" }, { tipo: "enchente", forca: 0.2 }, { tipo: "terremoto" }],
    },
  ];
  const { linha, eventos } = planejar(cenas, "salao");
  const chuva = eventos.find((e) => e.tipo === "chuva")!;
  assert.ok(chuva.dentro);
  assert.equal(climaNoQuadro(eventos, linha[0].inicio + 60).chuva, 0);
  const sons = sonsDosEventos(eventos);
  assert.ok(sons.some((s) => s.tipo === "chuva"));
  for (let q = 0; q < linha[0].fim; q += 5) {
    const LOOP: Record<string, number> = { chuva: 112, vento: 112, agua: 82, ronco: 82, brasa: 52 };
    const tocando = new Set(sons.filter((s) => LOOP[s.tipo] && q >= s.em && q < s.em + LOOP[s.tipo]).map((s) => s.tipo));
    assert.ok(tocando.size <= 3, `quadro ${q}: ${[...tocando].join(", ")}`);
  }
});

test("os roteiros de exemplo do Mundo3D continuam sem eventos", () => {
  for (const arquivo of readdirSync("conteudo").filter((a) => /^exemplo-.*\.json$/.test(a))) {
    const doc = JSON.parse(readFileSync(`conteudo/${arquivo}`, "utf8"));
    if (doc.molde !== "Mundo3D") continue;
    const linha = linhaDoTempo(doc.cenas);
    assert.deepEqual(planejarEventos(linha, contexto(doc.cenas), 1), [], arquivo);
  }
});
