// Testes da letra dos rótulos do infográfico: node --test src/moldes/documentario/infografico/rotulos.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { ANTES_DA_FONTE, LETRA_MEDIA, letraDosRotulos, linhasDoRotulo } from "./rotulos.ts";

test("quebra nas palavras, como o navegador", () => {
  // 250 px com letra 30: cabem 15 letras por linha
  assert.equal(linhasDoRotulo("Reino da Escócia", 250, 30), 2);
  assert.equal(linhasDoRotulo("Escócia", 250, 30), 1);
  assert.equal(linhasDoRotulo("Arquipélago de St Kilda antes de 1930", 250, 30), 3);
  // Uma palavra maior que a linha não quebra: vaza
  assert.equal(linhasDoRotulo("Inconstitucionalissimamente", 250, 30), Infinity);
});

test("rótulo comprido da escala cabe em 2 linhas, antes da linha da fonte (crítica de 07/12)", () => {
  // A escala com 3 itens: a vaga mínima (320) mais o vão; o texto começa embaixo do número
  const largura = 320 + 50 - 14;
  const topo = 650 + 24 + 46 * 1.05 + 8;
  const rotulos = ["Ilhas Hébridas Exteriores hoje em dia", "Arquipélago de St Kilda antes de 1930", "Reino da Escócia inteiro, em 1700"].map((texto) => ({ texto, largura }));
  const letra = letraDosRotulos(rotulos, { maior: 30, menor: 22, altura: ANTES_DA_FONTE - topo, entreLinhas: 1.15 });
  // Com a vaga de 320, a letra de sempre (antes da vaga maior saía 23)
  assert.equal(letra, 30);
  for (const r of rotulos) {
    const n = linhasDoRotulo(r.texto, r.largura, letra);
    assert.ok(n <= 2, `"${r.texto}" ficou com ${n} linhas`);
    assert.ok(topo + n * letra * 1.15 <= ANTES_DA_FONTE, "passou da linha da fonte");
  }
});

test("barras em pé: 5 rótulos de até 40 letras não passam da linha da fonte", () => {
  const vaga = (1700 - 220) / 5;
  const topo = 720 + 22;
  const rotulos = ["Lewis e Harris, a maior das ilhas", "North Uist com Benbecula juntas", "South Uist e as ilhas pequenas do sul", "Barra, com o aeroporto na praia", "St Kilda antes da evacuação de 1930"].map((texto) => ({
    texto,
    largura: vaga - 8,
  }));
  const letra = letraDosRotulos(rotulos, { maior: Math.min(32, vaga * 0.2), menor: 20, altura: ANTES_DA_FONTE - topo, entreLinhas: 1.12 });
  for (const r of rotulos) assert.ok(topo + linhasDoRotulo(r.texto, r.largura, letra) * letra * 1.12 <= ANTES_DA_FONTE, `"${r.texto}" passou da linha da fonte (letra ${letra})`);
  // 10 barras (vaga de 148 px) com rótulos de até 20 letras: cabem antes da fonte
  const dez = Array.from({ length: 10 }, () => ({ texto: "Ilhas do sul, 1930", largura: (1700 - 220) / 10 - 8 }));
  const letraDez = letraDosRotulos(dez, { maior: Math.min(32, ((1700 - 220) / 10) * 0.2), menor: 20, altura: ANTES_DA_FONTE - topo, entreLinhas: 1.12 });
  for (const r of dez) assert.ok(topo + linhasDoRotulo(r.texto, r.largura, letraDez) * letraDez * 1.12 <= ANTES_DA_FONTE);
  // O limite: 10 barras com 40 letras cada não cabem nem com a menor letra (fica a menor, 20)
  const longos = dez.map((r) => ({ ...r, texto: "Rótulo bem comprido de quarenta letras" }));
  assert.equal(letraDosRotulos(longos, { maior: 29, menor: 20, altura: ANTES_DA_FONTE - topo, entreLinhas: 1.12 }), 20);
});

test("barras deitadas: o rótulo de 2 linhas não encosta no vizinho", () => {
  const altura = Math.min(84, 520 / 8);
  const rotulos = ["Lewis e Harris, a maior ilha do arco", "Vatersay, ligada a Barra por uma estrada", "Eriskay"].map((texto) => ({ texto, largura: 640 - 140 - 28 }));
  const letra = letraDosRotulos(rotulos, { maior: Math.min(36, altura * 0.46), menor: 18, altura: altura - 8, entreLinhas: 1.05 });
  for (const r of rotulos) assert.ok(linhasDoRotulo(r.texto, r.largura, letra) * letra * 1.05 <= altura - 8);
});

test("rótulo curto fica com a letra de sempre", () => {
  assert.equal(letraDosRotulos([{ texto: "Brasil", largura: 286 }], { maior: 30, menor: 22, altura: 88, entreLinhas: 1.15 }), 30);
  assert.equal(letraDosRotulos([{ texto: "Antes", largura: 572 }, { texto: "Depois", largura: 572 }], { maior: 42, menor: 28, altura: 142, entreLinhas: 1.1 }), 42);
  // A conta da largura é por cima: a Inter medida no render ocupa até 0,52 da letra (negrito)
  assert.ok(LETRA_MEDIA >= 0.53);
});
