// Testes do detector de quadros quebrados (sem vídeo): node --test ferramentas/quadros-quebrados.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { acharNosQuadros, parecenca } from "./quadros-quebrados.mts";

const L = 90;
const A = 160;

/** Uma cena com desenho: céu em degradê, um morro e um sol, andando devagar com t */
function cena(t: number): Float32Array {
  const g = new Float32Array(L * A);
  for (let y = 0; y < A; y++)
    for (let x = 0; x < L; x++) {
      let v = 40 + y * 0.8;
      if (y > 110 - 20 * Math.sin((x + t) / 15)) v = 15;
      if ((x - 60 - t * 0.1) ** 2 + (y - 50) ** 2 < 100) v = 230;
      g[y * L + x] = v;
    }
  return g;
}

/** O clarão do relâmpago: camada clara por cima (como no Silhueta) */
const clarao = (g: Float32Array, forca: number) => g.map((v) => v * (1 - forca * 0.35) + 235 * forca * 0.35);

/** O mosaico da nuvem sem placa de vídeo: o topo repetido em tiras */
const mosaico = (g: Float32Array) => g.map((_, i) => g[((Math.floor(i / L) % 20) * L) + (i % L)]);

test("o relâmpago (só a luz muda) não é quadro quebrado", () => {
  const quadros = Array.from({ length: 30 }, (_, t) => cena(t));
  quadros[10] = clarao(quadros[10], 1);
  quadros[11] = clarao(quadros[11], 1);
  quadros[12] = clarao(quadros[12], 0.35);
  assert.ok(parecenca(cena(9), quadros[10]) > 0.9);
  assert.deepEqual(acharNosQuadros(quadros), []);
});

test("o mosaico (o desenho muda e volta) é quadro quebrado", () => {
  const quadros = Array.from({ length: 30 }, (_, t) => cena(t));
  quadros[15] = mosaico(quadros[15]);
  quadros[16] = mosaico(quadros[16]);
  assert.ok(parecenca(cena(14), quadros[15]) < 0.5);
  assert.deepEqual(acharNosQuadros(quadros), [15, 16]);
});

test("um corte de cena (não volta) não é quadro quebrado", () => {
  const outra = (t: number) => cena(t + 200).map((v) => 255 - v);
  const quadros = [...Array.from({ length: 15 }, (_, t) => cena(t)), ...Array.from({ length: 15 }, (_, t) => outra(t))];
  assert.deepEqual(acharNosQuadros(quadros), []);
});
