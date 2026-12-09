import { strict as assert } from "node:assert";
import { test } from "node:test";
import { trechosLongos, trechosNaTela } from "./imagem-na-tela.ts";

const FPS = 30;
const seg = (s: number) => s * FPS;

test("a mesma foto em cenas seguidas soma o tempo (o caso do Baruque)", () => {
  const cenas = [
    { foto: "fotos/baruque/rolo.jpg", quadros: seg(8) },
    { foto: "fotos/baruque/cidade.jpg", quadros: seg(9) },
    { foto: "fotos/baruque/cidade.jpg", quadros: seg(9) },
    { foto: "fotos/baruque/cidade.jpg", quadros: seg(8) },
    { foto: "fotos/baruque/cidade.jpg", quadros: seg(9) },
    { foto: "fotos/baruque/templo.jpg", quadros: seg(7) },
  ];
  assert.deepEqual(trechosLongos(cenas, FPS), [{ imagem: "fotos/baruque/cidade.jpg", de: 2, ate: 5, segundos: 35 }]);
});

test("a cena sem foto continua a anterior e entra no mesmo trecho", () => {
  const cenas = [{ foto: "a.jpg", quadros: seg(12) }, { quadros: seg(12) }, { foto: "a.jpg", quadros: seg(12) }, { foto: "b.jpg", quadros: seg(5) }];
  assert.deepEqual(trechosNaTela(cenas, FPS), [
    { imagem: "a.jpg", de: 1, ate: 3, segundos: 36 },
    { imagem: "b.jpg", de: 4, ate: 4, segundos: 5 },
  ]);
});

test("a mesma foto separada por outra não soma", () => {
  const cenas = [{ foto: "a.jpg", quadros: seg(20) }, { foto: "b.jpg", quadros: seg(5) }, { foto: "a.jpg", quadros: seg(20) }];
  assert.deepEqual(trechosLongos(cenas, FPS), []);
});

test("gráfico do Infográfico quebra o trecho e não vira aviso", () => {
  const cenas = [{ foto: "a.jpg", quadros: seg(20) }, { propria: true, quadros: seg(40) }, { quadros: seg(5) }, { foto: "a.jpg", quadros: seg(20) }];
  assert.deepEqual(trechosLongos(cenas, FPS), []);
  assert.equal(trechosNaTela(cenas, FPS)[1].imagem, "#2");
});

test("1ª cena sem imagem não conta", () => {
  assert.deepEqual(trechosNaTela([{ quadros: seg(10) }, { foto: "a.jpg", quadros: seg(10) }], FPS), [{ imagem: "a.jpg", de: 2, ate: 2, segundos: 10 }]);
});
