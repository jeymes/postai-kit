// Testes do texto que a voz lê: node --test ferramentas/voz/texto.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { alinhar, falar } from "./texto.ts";

const iniciais = (roteiro: string, idioma = "pt") =>
  falar(roteiro, {}, idioma)
    .filter((p) => p.inicial)
    .map((p) => p.original);

test("Inicial de nome: a voz lê como está escrito, e a palavra ganha a marca", () => {
  // O nome da letra por extenso ("ésse") o Chirp soletrava: "é, acento agudo, s, s, e"
  const roteiro = "o arqueólogo A. H. Sayce leu a tábua.";
  assert.equal(falar(roteiro).map((p) => p.falado).join(" "), roteiro);
  assert.deepEqual(iniciais(roteiro), ["A.", "H."]);
  assert.deepEqual(iniciais("C. S. Lewis escreveu"), ["C.", "S."]);
  assert.deepEqual(iniciais("o livro de J.R.R. Tolkien"), ["J.R.R."]);
  assert.deepEqual(iniciais("o presidente John F. Kennedy falou"), ["F."]);
  assert.deepEqual(iniciais("C. S. Lewis wrote it", "en"), ["C.", "S."]);
  // Uma letra sozinha depois de palavra comum é fim de frase
  assert.deepEqual(iniciais("tem vitamina A. Depois, o almoço."), []);
});

test("Inicial de nome: a legenda fica com o ponto e sem fechar a página, e a conferência não acusa a letra", () => {
  const roteiro = falar("O arqueólogo A. H. Sayce leu a tábua.");
  // Como o Whisper ouviu o Chirp em 09/12/2026: "A." e depois "agá Sayce" grudados
  const ouvidas = [
    { palavra: "O", inicio: 0, fim: 0.58 },
    { palavra: "arqueólogo", inicio: 0.58, fim: 1.26 },
    { palavra: "A.", inicio: 1.26, fim: 1.42 },
    { palavra: "Gassai", inicio: 1.52, fim: 1.98 },
    { palavra: "se", inicio: 1.98, fim: 2.16 },
    { palavra: "leu", inicio: 2.16, fim: 2.46 },
    { palavra: "à", inicio: 2.46, fim: 2.54 },
    { palavra: "tábua.", inicio: 2.54, fim: 3.04 },
  ];
  const { legendas, diferencas } = alinhar(roteiro, ouvidas, 3.2);
  assert.deepEqual(
    legendas.map((l) => l.texto),
    ["O", "arqueólogo", "A.", "H.", "Sayce", "leu", "a", "tábua"],
  );
  assert.deepEqual(
    legendas.filter((l) => l.fimDeFrase).map((l) => l.texto),
    ["tábua"],
  );
  assert.ok(!diferencas.some((d) => /"(A|H)\."/.test(d) || d.includes("Gassai")), diferencas.join("; "));
});

test("Inicial de nome: o Whisper que escreve a letra pelo nome, ou em letras soltas, casa sem aviso", () => {
  const ouvir = (...palavras: string[]) => palavras.map((palavra, i) => ({ palavra, inicio: i * 0.3, fim: i * 0.3 + 0.25 }));
  assert.deepEqual(alinhar(falar("C. S. Lewis escreveu."), ouvir("cê", "esse", "Lewis", "escreveu."), 1.5).diferencas, []);
  const tolkien = alinhar(falar("O livro de J.R.R. Tolkien."), ouvir("O", "livro", "de", "J.", "R.", "R.", "Tolkien."), 2.5);
  assert.deepEqual(tolkien.diferencas, []);
  // "J.R.R." dura as três letras ouvidas
  const jrr = tolkien.legendas[3];
  assert.equal(jrr.texto, "J.R.R.");
  assert.equal(jrr.inicioMs, 900);
  assert.equal(jrr.fimMs, 1750);
});
