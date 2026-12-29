import assert from "node:assert/strict";
import { test } from "node:test";
import { emLinha, lerDocumento } from "./markdown.ts";

test("ebook: lê o cabeçalho, as seções e as opções de cada uma", () => {
  const doc = lerDocumento(`---
titulo: Mente em *Ordem*
autor: Canal
---

# Antes de começar
tipo: intro

Texto da introdução.

# Primeiro capítulo
promessa: Uma frase curta.

Parágrafo um
continua aqui.

## Seção A
`);
  assert.equal(doc.meta.titulo, "Mente em *Ordem*");
  assert.equal(doc.secoes.length, 2);
  assert.equal(doc.secoes[0].tipo, "intro");
  assert.equal(doc.secoes[1].tipo, "capitulo");
  assert.equal(doc.secoes[1].promessa, "Uma frase curta.");
  assert.deepEqual(doc.secoes[1].blocos[0], { t: "p", html: "Parágrafo um continua aqui." });
  assert.equal(doc.secoes[1].blocos[1].t, "h2");
  assert.deepEqual(doc.avisos, []);
});

test("ebook: caixas, checklist, lista numerada e tabela", () => {
  const doc = lerDocumento(`---
titulo: T
---
# Cap
promessa: p

:::exercicio Seu mapa
linhas: 6
Escreva aqui.
:::

- [ ] fazer
- [x] feito

3. três
4. quatro

| A | B |
| --- | :-: |
| 1 | 2 |
`);
  const [caixa, check, ol, tabela] = doc.secoes[0].blocos;
  assert.equal(caixa.t, "caixa");
  if (caixa.t === "caixa") {
    assert.equal(caixa.tipo, "exercicio");
    assert.equal(caixa.titulo, "Seu mapa");
    assert.equal(caixa.opcoes.linhas, "6");
    assert.equal(caixa.blocos.length, 1);
  }
  assert.deepEqual(check, { t: "check", itens: [{ feito: false, html: "fazer" }, { feito: true, html: "feito" }] });
  assert.deepEqual(ol, { t: "ol", inicio: 3, itens: ["três", "quatro"] });
  assert.equal(tabela.t, "tabela");
  if (tabela.t === "tabela") assert.deepEqual(tabela.alinhar, ["esq", "centro"]);
});

test("ebook: teste com escala e resultados, plano com semanas", () => {
  const doc = lerDocumento(`# Cap
promessa: p

:::teste Seu foco
escala: Não=0 | Sim=2
- Pergunta 1
- Pergunta 2
resultado 0-2: Bom.
resultado 3-4: Atenção.
:::

:::plano 30 dias
## Semana 1
1. Primeiro
2. Segundo
## Semana 2
8. Oitavo
:::
`);
  const [teste, plano] = doc.secoes[0].blocos;
  assert.equal(teste.t, "teste");
  if (teste.t === "teste") {
    assert.deepEqual(teste.escala, [{ rotulo: "Não", pontos: 0 }, { rotulo: "Sim", pontos: 2 }]);
    assert.equal(teste.perguntas.length, 2);
    assert.deepEqual(teste.resultados.map((r) => [r.de, r.ate]), [[0, 2], [3, 4]]);
  }
  assert.equal(plano.t, "plano");
  if (plano.t === "plano") assert.deepEqual(plano.grupos.map((g) => g.dias.map((d) => d.n)), [[1, 2], [8]]);
});

test("ebook: avisa o que falta ou está errado", () => {
  const doc = lerDocumento(`# Cap sem promessa

:::inventada
x
:::
`);
  assert.ok(doc.avisos.some((a) => a.includes("titulo")));
  assert.ok(doc.avisos.some((a) => a.includes("promessa")));
  assert.ok(doc.avisos.some((a) => a.includes(":::inventada")));
});

test("ebook: texto na linha (negrito, itálico, marca-texto, aspas, lacuna, escape)", () => {
  assert.equal(emLinha("**forte** e *leve* e ==marcado=="), "<strong>forte</strong> e <em>leve</em> e <mark>marcado</mark>");
  assert.equal(emLinha('Ele disse "oi" e d\'água'), "Ele disse \u201Coi\u201D e d\u2019água");
  assert.equal(emLinha("Depois de ___, eu vou"), 'Depois de <span class="lacuna"></span>, eu vou');
  assert.equal(emLinha("2 \\* 3 <b>"), "2 * 3 &lt;b&gt;");
  assert.equal(emLinha("[canal](https://youtube.com/@x)"), '<a href="https://youtube.com/@x">canal</a>');
});
