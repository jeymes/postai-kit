// Testes da linha de créditos das imagens: node --test ferramentas/creditos-das-imagens.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { arquivosDaPeca, comCreditos, fontesDosArquivos, linhaDeCreditos } from "./creditos-das-imagens.ts";

const CREDITOS = [
  "# Fotos de domínio público (fotos/teste)",
  "",
  "| Arquivo | Fonte | Original | Id |",
  "| --- | --- | --- | --- |",
  "| rei.jpg | wikimedia | https://commons.wikimedia.org/wiki/File:Rei.jpg | 1 |",
  "| quadro.jpg | met | https://www.metmuseum.org/art/1 | 2 |",
  "| deserto.jpg | pixabay | https://pixabay.com/photos/3 | 3 |",
  "| cena.jpg | ia |  | 4 |",
  "| velha.jpg | banco | https://commons.wikimedia.org/wiki/File:Velha.jpg | 5 |",
  "| rua.jpg | unsplash | https://unsplash.com/photos/6 | 6 | Foto de Ana Lima no Unsplash |",
  "| flor.jpg | flickr | https://flickr.com/7 | 7 |",
  "",
].join("\n");

test("a linha sai pelas fontes de verdade (sem Openverse fixo)", () => {
  const publico = mkdtempSync(join(tmpdir(), "creditos-"));
  try {
    mkdirSync(join(publico, "fotos", "teste"), { recursive: true });
    writeFileSync(join(publico, "fotos", "teste", "CREDITOS.md"), CREDITOS);
    const peca = { cenas: [{ foto: "fotos/teste/rei.jpg" }, { foto: "fotos/teste/deserto.jpg" }, { foto: "fotos/teste/cena.jpg" }, { foto: "fotos/teste/rei.jpg" }] };
    const fontes = fontesDosArquivos(arquivosDaPeca(peca), publico);
    assert.equal(fontes.length, 3);
    assert.equal(linhaDeCreditos(fontes), "Imagens: obras em domínio público (Wikimedia Commons), Pixabay e ilustrações geradas com IA.");
    // Banco do Postaí: pelo endereço do original; Unsplash: com o crédito; outra do Openverse: Openverse
    const todas = fontesDosArquivos(["quadro", "velha", "rua", "flor"].map((n) => `fotos/teste/${n}.jpg`), publico);
    assert.equal(
      linhaDeCreditos(todas, "en"),
      "Images: public domain works (The Met, Wikimedia Commons and Openverse) and Foto de Ana Lima no Unsplash.",
    );
    // Sem CREDITOS.md (foto de fora): não inventa
    assert.equal(linhaDeCreditos(fontesDosArquivos(["fotos/outra/x.jpg"], publico)), null);
  } finally {
    rmSync(publico, { recursive: true, force: true });
  }
});

test("troca a linha Imagens da legenda, ou põe no fim", () => {
  const linha = "Imagens: Pixabay.";
  assert.equal(comCreditos("Sobre o vídeo.\n\nImagens: obras em domínio público (Wikimedia Commons e Openverse).", linha), "Sobre o vídeo.\n\nImagens: Pixabay.");
  assert.equal(comCreditos("Sobre o vídeo.", linha), "Sobre o vídeo.\n\nImagens: Pixabay.");
  assert.equal(comCreditos("Sobre o vídeo.", null), "Sobre o vídeo.");
});
