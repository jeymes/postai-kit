import assert from "node:assert/strict";
import { test } from "node:test";
import { resumirDesempenho } from "./desempenho.ts";

// Vídeos de verdade do canal da Bíblia (dezembro de 2026)
const VIDEOS = [
  {
    titulo: "Acã roubou. Por que a família caiu com ele?",
    duracaoSeg: 548,
    visualizacoes: 0,
  },
  {
    titulo: "Abrão dormiu. Deus passou sozinho entre os animais",
    duracaoSeg: 73,
    visualizacoes: 115,
    comparadoAParecidos: "na média",
  },
  {
    titulo: "Lia, a esposa que Jacó não escolheu: 7 fatos",
    duracaoSeg: 545,
    visualizacoes: 155,
  },
  {
    titulo: "O que aconteceu com Diná, a filha de Jacó?",
    duracaoSeg: 544,
    visualizacoes: 257,
    comparadoAParecidos: "abaixo",
  },
  {
    titulo: "Enoque andou com Deus e sumiu. O que aconteceu?",
    duracaoSeg: 554,
    visualizacoes: 65,
  },
  {
    titulo: "O sacerdote achou que ela estava bêbada. Ela orava em silêncio",
    duracaoSeg: 509,
    visualizacoes: 5,
  },
  {
    titulo: "A serva fugitiva que deu um nome a Deus",
    duracaoSeg: 41,
    visualizacoes: 1023,
  },
  { titulo: null, duracaoSeg: 500, visualizacoes: 40 },
];

test("separa longos de curtos e ordena do melhor para o pior, sem números", () => {
  const texto = resumirDesempenho(VIDEOS, "longo");
  const linhas = texto.split("\n").filter((l) => l.startsWith("- "));
  assert.equal(linhas.length, 5);
  assert.match(
    linhas[0],
    /^- FOI BEM: O que aconteceu com Diná.*prendeu menos que vídeos parecidos/,
  );
  assert.match(linhas[1], /^- no meio: Lia/);
  assert.match(linhas[3], /^- FOI FRACO: O sacerdote.*quase não mostrou/);
  assert.match(linhas[4], /^- FOI FRACO: Acã/);
  assert.doesNotMatch(texto, /\b(257|155|65)\b/);
  assert.doesNotMatch(texto, /ATENÇÃO/);
});

test("com menos de 3 vídeos do formato não escreve nada", () => {
  assert.equal(resumirDesempenho(VIDEOS, "curto"), "");
});

test("avisa quando o YouTube quase não mostra nenhum", () => {
  const fracos = [21, 13, 7, 4, 1].map((visualizacoes, i) => ({
    titulo: `Vídeo ${i}`,
    duracaoSeg: 550,
    visualizacoes,
  }));
  const texto = resumirDesempenho(fracos, "longo");
  assert.match(texto, /ATENÇÃO: quase todos/);
  assert.match(texto, /- FOI BEM: Vídeo 0/);
  assert.match(texto, /- FOI FRACO: Vídeo 4.*quase não mostrou/);
});

test("começo: os que prenderam e os que perderam gente, sem números", async () => {
  const { resumirComeco } = await import("./desempenho.ts");
  const v = (titulo: string, perda: number, fala: string) => ({
    titulo,
    duracaoSeg: 540,
    visualizacoes: 100,
    saiuNoGancho: `${perda}% nos 30 s iniciais`,
    falaDoGancho: [fala],
  });
  const texto = resumirComeco(
    [
      v("Diná", 20, "Ninguém conta o que aconteceu depois."),
      v("Lia", 45, "Olá, hoje vamos falar de Lia."),
      v("Enoque", 30, "Ele andou com Deus e sumiu."),
      { ...v("Curto", 10, "x"), duracaoSeg: 60 },
    ],
    "longo",
  );
  assert.ok(
    texto.includes("Diná") && texto.indexOf("Diná") < texto.indexOf("PERDERAM"),
  );
  assert.ok(!texto.includes("Curto"));
  assert.ok(texto.indexOf("Lia") > texto.indexOf("PERDERAM"));
  assert.ok(!/\d+%/.test(texto));
  assert.equal(resumirComeco([v("A", 1, "a"), v("B", 2, "b")], "longo"), "");
});

test("desempenho do Instagram: o nome da rede no título", () => {
  const texto = resumirDesempenho(
    [
      { titulo: "A", duracaoSeg: 60, visualizacoes: 900 },
      { titulo: "B", duracaoSeg: 60, visualizacoes: 300 },
      { titulo: "C", duracaoSeg: 60, visualizacoes: 50 },
    ],
    "curto",
    "Instagram",
  );
  assert.ok(texto.includes("do Instagram"));
  assert.ok(texto.indexOf("FOI BEM: A") !== -1);
});

test("campeões: só os do formato, com o começo, sem números", async () => {
  const { resumirCampeoes } = await import("./desempenho.ts");
  const campeoes = [
    {
      titulo: "Lúcifer: o que a Bíblia diz de verdade",
      formato: "longo" as const,
      comeco: ["Ele já foi o mais brilhante de todos."],
    },
    { titulo: "Um short", formato: "curto" as const },
  ];
  const texto = resumirCampeoes(campeoes, "longo", "caçadora");
  assert.ok(texto.includes("Lúcifer") && texto.includes("Começava assim"));
  assert.ok(!texto.includes("Um short"));
  assert.ok(texto.includes("IRMÃO DE CAMPEÃO"));
  assert.equal(resumirCampeoes(campeoes.slice(1), "longo", "roteirista"), "");
});
