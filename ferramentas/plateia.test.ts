import assert from "node:assert/strict";
import { test } from "node:test";
import { NOTA_MINIMA, somarPlateia } from "./plateia.ts";

test("plateia: soma os votos e escolhe a versão que mais prende", () => {
  const versoes = [
    { versao: "A", titulo: "Sansão: a história do homem mais forte" },
    { versao: "B", titulo: "Por que Sansão voltou para Dalila 3 vezes?" },
  ];
  const r = somarPlateia(versoes, [
    {
      pessoa: "Marta",
      grupo: "fas",
      votos: {
        A: { clicaria: true },
        B: {
          clicaria: true,
          ficaria: true,
          curtiria: true,
          comentario: "Eu também volto",
        },
      },
    },
    {
      pessoa: "Lucas",
      grupo: "fora",
      votos: {
        A: {},
        B: { clicaria: true, ficaria: true, comentario: "Me pegou" },
      },
    },
    {
      pessoa: "Ana",
      grupo: "fas",
      votos: { A: {}, B: { comentario: "não clicaria" } },
    },
  ]);
  assert.equal(r?.vencedora.versao, "B");
  assert.equal(r?.pessoas, 3);
  // B: 2 cliques, 2 ficaria, 1 curtiria em 3 = 10*(1+0.7+0.15)/3 = 6.2
  assert.equal(r?.vencedora.nota, 6.2);
  assert.equal(r?.versoes[0].nota, 1.7);
  assert.equal(r?.comentarios[0], "Marta: Eu também volto");
  assert.equal(r?.comentarios[1], "Lucas: Me pegou");
  assert.ok(NOTA_MINIMA > 0);
  assert.equal(somarPlateia(versoes, []), null);
});

test("plateia x real: casa o título e diz como foi, sem números do YouTube", async () => {
  const { compararPlateia } = await import("./plateia.ts");
  const linhas = compararPlateia(
    [
      {
        titulo: "Lúcifer: o que a Bíblia diz de verdade sobre a queda do anjo",
        nota: 4.8,
        em: 1,
      },
      { titulo: "Uzias leproso", nota: 7, em: 2 },
      { titulo: "Trocado", nota: 1, em: 3, trocou: true },
    ],
    [
      {
        titulo: "Lúcifer: o que a Bíblia diz de verdade sobre a queda do anjo",
        duracaoSeg: 600,
        visualizacoes: 138,
      },
      { titulo: "Manassés", duracaoSeg: 540, visualizacoes: 110 },
      { titulo: "Uzias leproso", duracaoSeg: 560, visualizacoes: 9 },
    ],
  );
  assert.equal(linhas.length, 2);
  assert.ok(linhas[0].includes("FOI BEM") && linhas[0].includes("4.8"));
  assert.ok(linhas[1].includes("FOI FRACO"));
  assert.ok(!linhas.join(" ").includes("138"));
});
