import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { chaoNo, COMPOSICOES, composicaoDaCena, VARIACOES } from "./composicoes.ts";
import { CENARIOS_DA_SILHUETA, type CenarioDaSilhueta } from "./schema.ts";

test("cada cenário tem as composições de VARIACOES, com as linhas de chão em x crescente e de ponta a ponta", () => {
  for (const c of CENARIOS_DA_SILHUETA) {
    assert.equal(COMPOSICOES[c].length, VARIACOES[c], c);
    COMPOSICOES[c].forEach((comp, v) => {
      for (const [nome, linha] of Object.entries(comp.chao)) {
        if (!linha) continue;
        for (let i = 1; i < linha.length; i++) assert.ok(linha[i][0] > linha[i - 1][0], `${c} ${v} ${nome}: x crescente em ${i}`);
        assert.ok(linha[0][0] <= -200 && linha[linha.length - 1][0] >= 1290, `${c} ${v} ${nome}: cobre a tela`);
      }
    });
  }
});

test("o chão da pessoa passa a ±15 px dos pés dela (a tabela segue a Paisagem)", () => {
  for (const c of CENARIOS_DA_SILHUETA)
    COMPOSICOES[c].forEach((comp, v) => {
      const linha = comp.chao.pessoa;
      if (linha) assert.ok(Math.abs(chaoNo(linha, comp.pessoa.x) - comp.pessoa.y) <= 15, `${c} ${v}: ${chaoNo(linha, comp.pessoa.x)} x ${comp.pessoa.y}`);
    });
});

test("composicaoDaCena dá o mesmo de antes para o exemplo-silhueta", () => {
  const exemplo = JSON.parse(readFileSync("conteudo/exemplo-silhueta.json", "utf8")) as { cenas: Array<{ cenario: CenarioDaSilhueta; variacao?: number }> };
  const vistos = exemplo.cenas.map((_, i) => composicaoDaCena(exemplo.cenas, i));
  // cidade, estrada, estrada, cidade, estrada, deserto, estrada, monte, estrada
  assert.deepEqual(vistos, [
    { variacao: 0, espelhar: false },
    { variacao: 0, espelhar: false },
    { variacao: 1, espelhar: false },
    { variacao: 1, espelhar: false },
    { variacao: 2, espelhar: false },
    { variacao: 0, espelhar: false },
    { variacao: 0, espelhar: true },
    { variacao: 0, espelhar: false },
    { variacao: 1, espelhar: true },
  ]);
  // A variação pedida (1 a 3) vale e não espelha
  assert.deepEqual(composicaoDaCena([{ cenario: "mar", variacao: 3 }], 0), { variacao: 2, espelhar: false });
});

test("chaoNo acompanha a linha reta entre os pontos", () => {
  const linha: Array<[number, number]> = [
    [0, 100],
    [100, 200],
  ];
  assert.equal(chaoNo(linha, 50), 150);
  assert.equal(chaoNo(linha, 500), 200);
});
