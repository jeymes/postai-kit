// Testes dos planos parecidos: node --test src/moldes/conversa/regras2d.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { planoDoRoteiro } from "./regras2d.ts";

test("plano parecido vira o do kit", () => {
  assert.equal(planoDoRoteiro("aberta"), "aberto");
  assert.equal(planoDoRoteiro("Médio"), "medio");
  assert.equal(planoDoRoteiro("close-up"), "close");
  assert.equal(planoDoRoteiro("close"), "close");
});

test("o que não se conhece segue igual (o erro diz o que vale)", () => {
  assert.equal(planoDoRoteiro("zoom"), "zoom");
  assert.equal(planoDoRoteiro(undefined), undefined);
});
