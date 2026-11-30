// Testes dos tempos dos moldes: node --test src/moldes/tempos.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { FPS, iniciosDasCenas, quadrosDaFala, quadrosDasCenasDoDocumentario } from "./tempos.ts";

const cena = (duracaoSeg: number, capitulo?: string) => ({ fala: "x", narracao: { duracaoSeg }, ...(capitulo ? { capitulo } : {}) });

test("Documentario: todo capítulo começa num segundo inteiro (o mesmo da lista do YouTube)", () => {
  const cenas = [cena(4.37, "Um"), cena(7.81), cena(5.02, "Dois"), cena(3.33), cena(9.9), cena(6.47, "Três"), cena(2.2)];
  const inicios = iniciosDasCenas("Documentario", { cenas });
  cenas.forEach((c, i) => {
    if (c.capitulo) assert.equal(inicios[i] % FPS, 0, `capítulo da cena ${i + 1} começa no quadro ${inicios[i]}`);
  });
  // Só a cena antes de um capítulo cresce, e menos de 1 s
  const duracoes = quadrosDasCenasDoDocumentario(cenas);
  duracoes.forEach((d, i) => {
    const extra = d - quadrosDaFala(cenas[i]);
    if (cenas[i + 1]?.capitulo) assert.ok(extra >= 0 && extra < FPS);
    else assert.equal(extra, 0);
  });
});
