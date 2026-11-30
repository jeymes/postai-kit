// Testes do destaque do título: node --test src/componentes/texto/destaque.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { limparPalavra, marcarDestaque, mesmoTexto } from "./destaque.ts";

const marcadas = (titulo: string, destaque?: string) => {
  const palavras = titulo.split(" ");
  const m = marcarDestaque(palavras, destaque);
  return palavras.filter((_, i) => m[i]).join(" ");
};

test("limpa acento, pontuação, caixa e o ordinal", () => {
  assert.equal(limparPalavra("Não!"), "nao");
  assert.equal(limparPalavra("1ª"), "1a");
  assert.equal(limparPalavra("2º"), "2o");
  assert.equal(limparPalavra("5.400"), "5400");
  assert.equal(limparPalavra("—"), "");
});

test("ordinal com ª e º colore", () => {
  assert.equal(marcadas("A 1ª cidade do mundo", "1ª cidade"), "1ª cidade");
  assert.equal(marcadas("O 2º dia", "2º"), "2º");
});

test("destaque de várias palavras, com caixa e pontuação diferentes", () => {
  assert.equal(marcadas("Enoque andou com Deus e não apareceu mais.", "Não apareceu mais"), "não apareceu mais.");
  assert.equal(marcadas("O HOMEM QUE NÃO MORREU?", "não morreu"), "NÃO MORREU?");
  assert.equal(marcadas("R$ 15 por dia viram R$ 5.400 no ano", "5.400"), "5.400");
});

test("sem acento no destaque ainda acha a palavra com acento", () => {
  assert.equal(marcadas("Uma oração que mudou tudo", "oracao"), "oração");
});

test("pontuação solta no meio não quebra a sequência", () => {
  assert.equal(marcadas("Ele sumiu — sem deixar rastro", "sumiu sem"), "sumiu — sem");
});

test("destaque que não está em sequência: marca as palavras fortes que estão no título", () => {
  assert.equal(marcadas("O dia em que a água virou vinho", "água e vinho"), "água vinho");
  assert.equal(marcadas("Nada a ver", "outra coisa"), "");
  assert.equal(marcadas("Sem destaque"), "");
});

test("chamada e botão com o mesmo texto (emoji, caixa e pontuação não contam)", () => {
  assert.equal(mesmoTexto("Siga o canal", "Siga o canal 👆"), true);
  assert.equal(mesmoTexto("Segue pra não cair!", "SEGUE PRA NAO CAIR 👆"), true);
  assert.equal(mesmoTexto("Siga para a próxima parte", "Siga o canal 👆"), false);
  assert.equal(mesmoTexto("", ""), false);
  assert.equal(mesmoTexto("👆", "👆"), false);
});
