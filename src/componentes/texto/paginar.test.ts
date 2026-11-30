// Testes da legenda: node --test src/componentes/texto/paginar.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { espalharPalavras, paginar, type Legenda } from "./paginar.ts";

const palavra = (texto: string, inicioMs: number, fimMs: number): Legenda => ({ texto, inicioMs, fimMs });

test("número por extenso que o Whisper deu no mesmo instante ganha tempo, sem passar da próxima palavra", () => {
  const legendas = [
    palavra("Eram", 0, 300),
    palavra("cento", 400, 450),
    palavra("e", 400, 450),
    palavra("noventa", 410, 460),
    palavra("navios.", 1500, 1900),
  ];
  const r = espalharPalavras(legendas);
  // A ordem e os textos não mudam; a primeira e a última ficam como estavam
  assert.deepEqual(r.map((l) => l.texto), ["Eram", "cento", "e", "noventa", "navios."]);
  assert.deepEqual([r[0].inicioMs, r[0].fimMs], [0, 300]);
  assert.deepEqual([r[4].inicioMs, r[4].fimMs], [1500, 1900]);
  // Cada palavra colada começa depois da outra, com pelo menos 160 ms, e a última não passa de "navios"
  for (let k = 1; k <= 3; k++) {
    assert.ok(r[k].fimMs - r[k].inicioMs >= 160, `${r[k].texto}: ${r[k].fimMs - r[k].inicioMs} ms`);
    assert.ok(r[k].inicioMs >= r[k - 1].inicioMs + 160 || k === 1);
  }
  assert.equal(r[1].inicioMs, 400);
  assert.ok(r[3].fimMs <= 1500);
  // A palavra longa fica mais tempo que o "e"
  assert.ok(r[3].fimMs - r[3].inicioMs > r[2].fimMs - r[2].inicioMs);
});

test("sem espaço até a próxima palavra, a de antes divide o tempo dela", () => {
  const legendas = [palavra("Em", 0, 900), palavra("mil", 1000, 1040), palavra("novecentos", 1000, 1040), palavra("e", 1000, 1040), palavra("oitenta,", 1010, 1050), palavra("tudo", 1100, 1400)];
  const r = espalharPalavras(legendas);
  for (let k = 1; k < r.length; k++) assert.ok(r[k].inicioMs > r[k - 1].inicioMs, `${r[k].texto} começa depois de ${r[k - 1].texto}`);
  assert.equal(r[5].inicioMs, 1100);
  assert.ok(r[4].fimMs <= 1100);
  // "Em" cedeu tempo: o trecho começa nela
  assert.equal(r[0].inicioMs, 0);
  assert.ok(r[1].inicioMs < 1000);
});

test("no fim da fala, as coladas não passam do fim do áudio", () => {
  const r = espalharPalavras([palavra("ano", 0, 300), palavra("vinte", 2000, 2050), palavra("e", 2000, 2050), palavra("um.", 2000, 2050)], 2600);
  assert.ok(r[3].fimMs <= 2600);
  assert.ok(r[3].inicioMs > r[2].inicioMs && r[2].inicioMs > r[1].inicioMs);
});

test("palavras com tempo bom ficam iguais (o mesmo objeto)", () => {
  const legendas = [palavra("A", 0, 200), palavra("casa", 220, 600), palavra("caiu.", 650, 1000)];
  assert.equal(espalharPalavras(legendas), legendas);
});

test("não junta palavras de cenas diferentes (nova)", () => {
  const legendas: Legenda[] = [palavra("fim", 0, 50), { ...palavra("começo", 30, 400), nova: true }];
  const r = espalharPalavras(legendas);
  assert.equal(r[1].inicioMs, 30);
});

test("depois de espalhar, a página não mostra a frase de uma vez: cada palavra entra no seu tempo", () => {
  const legendas = [palavra("cento", 400, 450), palavra("e", 400, 450), palavra("noventa", 400, 450), palavra("anos", 1500, 1800)];
  const tokens = paginar(espalharPalavras(legendas), 40).flatMap((p) => p.tokens);
  const inicios = tokens.map((t) => t.fromMs);
  assert.equal(new Set(inicios).size, inicios.length);
});
