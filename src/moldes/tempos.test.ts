// Testes dos tempos dos moldes: node --test src/moldes/tempos.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { duracaoDoMolde, FINAL_NA_LUZ, FPS, iniciosDasCenas, quadrosDaFala, quadrosDasCenasDoDocumentario, quadrosDoFinal } from "./tempos.ts";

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

test("Frase na luz: 5 s sem voz; com a voz do narrador, o tempo dela e o respiro", () => {
  assert.equal(quadrosDoFinal(undefined), 0);
  assert.equal(quadrosDoFinal({ frase: "Deus é amor." }), FINAL_NA_LUZ.quadros);
  // Voz curta: nunca menos que os 5 s de sempre
  assert.equal(quadrosDoFinal({ frase: "Deus é amor.", narracao: { duracaoSeg: 1.2 } }), FINAL_NA_LUZ.quadros);
  // Voz longa: a cena espera a voz acabar
  assert.equal(quadrosDoFinal({ frase: "x", narracao: { duracaoSeg: 8 } }), FINAL_NA_LUZ.antesDaVoz + 8 * FPS + FINAL_NA_LUZ.depoisDaVoz);
  // Antes do narrar, o conferir estima a leitura; o vídeo sem a voz fica nos 5 s
  const longa = { frase: "O Senhor é o meu pastor, nada me faltará; deitar-me faz em verdes pastos, guia-me mansamente a águas tranquilas." };
  assert.ok(quadrosDoFinal(longa, true) > FINAL_NA_LUZ.quadros);
  assert.equal(quadrosDoFinal(longa), FINAL_NA_LUZ.quadros);
  // A duração do vídeo acompanha (Mundo3D, Silhueta e Conversa)
  const cenas = [{ fala: "x", narracao: { duracaoSeg: 3 } }];
  for (const molde of ["Mundo3D", "Silhueta", "Conversa"]) {
    const sem = duracaoDoMolde(molde, { cenas, final: { frase: "x" } });
    const com = duracaoDoMolde(molde, { cenas, final: { frase: "x", narracao: { duracaoSeg: 8 } } });
    assert.equal(com - sem, FINAL_NA_LUZ.antesDaVoz + 8 * FPS + FINAL_NA_LUZ.depoisDaVoz - FINAL_NA_LUZ.quadros, molde);
  }
});

test("o gancho do fim na luz: lido depois da frase e na tela quando o narrador chega nele", async () => {
  const { quadroDoGancho, quadrosDoFinal, textoLidoNoFinal, FINAL_NA_LUZ } = await import("./tempos.ts");
  const final = { frase: "Deus o tomou para si.", gancho: "Amanhã: o homem que viveu 969 anos." };
  assert.equal(textoLidoNoFinal(final), "Deus o tomou para si. Amanhã: o homem que viveu 969 anos.");
  assert.equal(textoLidoNoFinal({ frase: "Só a frase." }), "Só a frase.");
  assert.equal(quadroDoGancho({ frase: "Só a frase." }), 0);
  // Com a voz de 6 s: o gancho entra depois do começo e antes do fim da voz
  const comVoz = { ...final, narracao: { duracaoSeg: 6 } };
  const em = quadroDoGancho(comVoz);
  assert.ok(em > FINAL_NA_LUZ.antesDaVoz + 30 && em < FINAL_NA_LUZ.antesDaVoz + 6 * 30, `entrou em ${em}`);
  // Sem voz, a estimativa conta o gancho também (o fim fica mais longo)
  assert.ok(quadrosDoFinal(final, true) > quadrosDoFinal({ frase: final.frase }, true));
});
