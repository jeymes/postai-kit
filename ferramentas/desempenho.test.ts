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
