import assert from "node:assert/strict";
import { test } from "node:test";
import { contraste, derivarPaleta, luminancia } from "./paleta.ts";

const PALETAS = [
  ["#1E1B4B", "#7C5CFF", "#FBBF24", "#F472B6"],
  ["#0F766E", "#F59E0B", "#F8FAFC"],
  ["#FDE68A", "#FCA5A5", "#BFDBFE"],
  ["#111111", "#EEEEEE"],
];

test("ebook: qualquer paleta dá texto legível no papel e nas cores cheias", () => {
  for (const cores of PALETAS) {
    const p = derivarPaleta(cores);
    assert.ok(luminancia(p.tinta) <= 0.035, `tinta escura em ${cores}`);
    assert.ok(contraste(p.texto, p.papel) >= 7, `texto em ${cores}`);
    assert.ok(contraste(p.textoSuave, p.papel) >= 4.5, `texto suave em ${cores}`);
    for (const tom of [p.principal, p.destaque, p.extra]) {
      assert.ok(contraste(tom.texto, p.papel) >= 4.5, `${tom.cor} como texto em ${cores}`);
      assert.ok(contraste(tom.sobre, tom.cor) >= 3, `texto sobre ${tom.cor} em ${cores}`);
    }
    assert.ok(contraste(p.luzSobreTinta, p.tinta) >= 4.5, `luz sobre a tinta em ${cores}`);
  }
});

test("ebook: a principal é a primeira cor do meio e o papel usa a cor quase branca", () => {
  const roxo = derivarPaleta(PALETAS[0]);
  assert.equal(roxo.principal.cor, "#7C5CFF");
  assert.equal(roxo.tinta, "#1E1B4B");
  assert.equal(roxo.destaque.cor, "#FBBF24");
  const verde = derivarPaleta(PALETAS[1]);
  assert.equal(verde.principal.cor, "#0F766E");
  assert.equal(verde.destaque.cor, "#F59E0B");
  assert.ok(luminancia(verde.papel) > 0.9);
});
