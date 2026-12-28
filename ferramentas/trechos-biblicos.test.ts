import assert from "node:assert/strict";
import { test } from "node:test";
import { linhasDoRegistro, repeticoesDoTrecho, trechosDoTexto } from "./trechos-biblicos.ts";

// Linhas de verdade do registro do canal da Bíblia (dezembro de 2026)
const REGISTRO = `| Data | Formato | Título | Tema | Cenários |
| --- | --- | --- | --- | --- |
| 2026-12-10 | Série | 1 noite. 1 céu cheio de estrelas. 1 promessa. | Parte 14 (Gênesis 15:1–6): Deus fala com Abrão em visão, mostra as estrelas e promete uma descendência. | - |
| 2026-12-11 | Série | 10 anos sem filho. 1 serva fugiu. Deus a viu. | Parte 15 (Gênesis 16:1–16): Sarai dá Agar a Abrão, Agar foge para o deserto; ela chama Deus de "O Deus que me vê" | aldeia, deserto |
| 2026-12-12 | Dica | 1 serva fugitiva deu 1 nome a Deus | Dica, Gênesis 16:13: Agar chama o Senhor de "Tu és o Deus que me vê". convidado: Agar | - |
| 2026-12-13 | Dica | 318 homens nascidos em casa. Abrão armou todos. | Dica, Gn 14:14: Abrão arma os 318 criados nascidos em sua casa. | - |
| 2026-12-25 | Dica | Ló demorou. Os anjos o levaram pela mão | Dica, Gênesis 19:15–16: ao amanhecer os anjos apressam Ló. | - |
| 2026-12-26 | Dica | 3 presentes dados. Depois, outro caminho. | Dica, Mateus 2:12: avisados em sonho, os magos regressam por outro caminho. | - |
| 2026-12-27 | Série | Ló avisou 2 genros. Acharam que era brincadeira | Parte 22 (Gênesis 19:12–14): os dois homens mandam Ló tirar a família da cidade. | - |
| 2026-12-02 | Série | 8 pessoas. 1 arca. 40 dias de chuva. | Noé inteiro (Gênesis 5:28–9:17): Lameque dá o nome de Noé. | mar |
`;
const registro = linhasDoRegistro(REGISTRO);

test("lê as referências nos jeitos que o registro escreve", () => {
  const t = (s: string) => trechosDoTexto(s).map(({ livro, de, ate }) => [livro, de, ate]);
  assert.deepEqual(t("Gênesis 16:13"), [["Gênesis", 16013, 16013]]);
  assert.deepEqual(t("Dica, Gn 14:14: Abrão"), [["Gênesis", 14014, 14014]]);
  assert.deepEqual(t("Parte 21 (Gn 19:1-11, sem o v. 8)"), [["Gênesis", 19001, 19011]]);
  assert.deepEqual(t("Noé inteiro (Gênesis 5:28–9:17)"), [["Gênesis", 5028, 9017]]);
  assert.deepEqual(t("Parte 9 (Gênesis 10–11:9)"), [["Gênesis", 10001, 11009]]);
  assert.deepEqual(t("História bíblica: Mateus 2. Cenas"), [["Mateus", 2001, 2999]]);
  assert.deepEqual(t("Jó 1:21 e João 3:16"), [["Jó", 1021, 1021], ["João", 3016, 3016]]);
  assert.deepEqual(t("1 Samuel 17:4"), [["1 Samuel", 17004, 17004]]);
  assert.deepEqual(t("o dia 2026-12-12 e 318 homens"), []);
  assert.deepEqual(t("ex. 2 vezes, at 3 horas"), []);
});

test("dica repetindo outra dica é grave (Agar 16:13 e os magos 2:12)", () => {
  const agar = repeticoesDoTrecho(trechosDoTexto("Gênesis 16:13"), true, registro);
  assert.ok(agar.some((r) => r.grave && r.texto.includes("1 serva fugitiva")));
  const magos = repeticoesDoTrecho(trechosDoTexto("Mateus 2:11–12"), true, registro);
  assert.ok(magos.some((r) => r.grave && r.texto.includes("3 presentes dados")));
});

test("dica dentro de um trecho longo da série é aviso, com o tema para a revisora", () => {
  const estrelas = repeticoesDoTrecho(trechosDoTexto("Gênesis 15:5"), true, registro);
  assert.equal(estrelas.length, 1);
  assert.equal(estrelas[0].grave, false);
  assert.match(estrelas[0].texto, /mostra as estrelas/);
});

test("série que volta a um trecho de outra série é grave; a que segue de onde parou passa", () => {
  const repetida = repeticoesDoTrecho(trechosDoTexto("Gênesis 19:12–20"), false, registro);
  assert.ok(repetida.some((r) => r.grave && r.texto.includes("Ló avisou 2 genros")));
  // A Parte 23 (19:17–22) não cruza a série; cruzar a dica 19:15–16 não conta (a série conta tudo)
  assert.deepEqual(repeticoesDoTrecho(trechosDoTexto("Gênesis 19:17–22"), false, registro), []);
  assert.deepEqual(repeticoesDoTrecho(trechosDoTexto("Gênesis 19:15–22"), false, registro), []);
});

test("trecho novo não acusa nada", () => {
  assert.deepEqual(repeticoesDoTrecho(trechosDoTexto("Gênesis 20:1–7"), true, registro), []);
  assert.deepEqual(repeticoesDoTrecho(trechosDoTexto("Êxodo 3:2"), true, registro), []);
});
