// Testes das expressões do roteiro: node --test src/componentes/personagens/expressoes.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { EXPRESSOES, expressaoDoRoteiro, expressaoSchema } from "./expressoes.ts";

test("Palavra de emoção vira a expressão do desenho mais parecida", () => {
  // 09/12/2026: "triste" parou o render de um Mundo 3D
  assert.equal(expressaoDoRoteiro("triste"), "preocupada");
  assert.equal(expressaoDoRoteiro("Triste"), "preocupada");
  assert.equal(expressaoDoRoteiro("preocupado"), "preocupada");
  assert.equal(expressaoDoRoteiro("assustado"), "medo");
  assert.equal(expressaoDoRoteiro("sem graça"), "sem-graca");
  assert.equal(expressaoDoRoteiro("eufórica"), "radiante");
  assert.equal(expressaoDoRoteiro("com raiva"), "brava");
  for (const e of EXPRESSOES) assert.equal(expressaoDoRoteiro(e), e);
  assert.equal(expressaoDoRoteiro("xyz"), undefined);
});

test("O schema entrega a expressão do desenho e recusa a que não tem parecida", () => {
  assert.equal(expressaoSchema.parse("triste"), "preocupada");
  assert.equal(expressaoSchema.parse("feliz"), "feliz");
  const ruim = expressaoSchema.safeParse("xyz");
  assert.equal(ruim.success, false);
});
