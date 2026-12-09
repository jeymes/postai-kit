import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { OBJETOS } from "./nomes-dos-objetos.ts";
import { avisosDoObjeto, medidasDoObjeto, movimentoDaParte, objetoDePecasSchema } from "./pecas.ts";
import { linhaDoTempo, planejarFilmagem } from "./plano.ts";

const camelo = JSON.parse(readFileSync("objetos-prontos/camelo.json", "utf8"));

test("os objetos-prontos do kit passam no formato, sem aviso, com o id do arquivo", () => {
  for (const arquivo of readdirSync("objetos-prontos").filter((a) => a.endsWith(".json"))) {
    const lido = objetoDePecasSchema.safeParse(JSON.parse(readFileSync(`objetos-prontos/${arquivo}`, "utf8")));
    assert.ok(lido.success, `${arquivo}: ${lido.success ? "" : lido.error.message}`);
    assert.equal(`${lido.data.id}.json`, arquivo);
    assert.ok(!(OBJETOS as readonly string[]).includes(lido.data.id), `${arquivo}: o id já é de um objeto do kit`);
    assert.deepEqual(avisosDoObjeto(lido.data), [], arquivo);
  }
});

test("o formato recusa parte que não existe, peça demais e cor fora do padrão", () => {
  assert.ok(!objetoDePecasSchema.safeParse({ ...camelo, pecas: [{ ...camelo.pecas[0], parte: "asa" }] }).success);
  assert.ok(!objetoDePecasSchema.safeParse({ ...camelo, pecas: Array.from({ length: 121 }, () => camelo.pecas[0]) }).success);
  assert.ok(!objetoDePecasSchema.safeParse({ ...camelo, pecas: [{ ...camelo.pecas[0], cor: "marrom" }] }).success);
  assert.ok(!objetoDePecasSchema.safeParse({ ...camelo, id: "Camelo" }).success);
});

test("avisa o objeto flutuando e o bicho parado", () => {
  const o = objetoDePecasSchema.parse(camelo);
  const voando = { ...o, pecas: o.pecas.map((p) => ({ ...p, pos: [p.pos[0], p.pos[1] + 1, p.pos[2]] as [number, number, number] })) };
  assert.match(avisosDoObjeto(voando).join(), /flutuando/);
  const parado = { ...o, partes: undefined, pecas: o.pecas.map((p) => ({ ...p, parte: undefined })) };
  assert.match(avisosDoObjeto(parado).join(), /animal sem nenhuma parte/);
  assert.ok(medidasDoObjeto(o).chao <= 0.01 && medidasDoObjeto(o).chao >= -0.01);
});

test("a cabeça que pasta só desce; pernas com meia volta de fase vão ao contrário", () => {
  for (let q = 0; q < 300; q += 7) assert.ok(movimentoDaParte({ pivo: [0, 0, 0], mov: "pasta", eixo: "z", forca: 0.3, vel: 1, fase: 0 }, q).giro <= 0);
  const a = movimentoDaParte({ pivo: [0, 0, 0], mov: "anda", eixo: "z", forca: 0.3, vel: 1, fase: 0 }, 11).giro;
  const b = movimentoDaParte({ pivo: [0, 0, 0], mov: "anda", eixo: "z", forca: 0.3, vel: 1, fase: 0.5 }, 11).giro;
  assert.ok(Math.abs(a + b) < 1e-9);
});

test("o foco num objeto mira o objeto e abre o plano pelo tamanho dele", () => {
  const cenas = [
    { fala: "Abraão viu o camelo chegando devagar pelo deserto.", plano: "aberto", foco: "camelo" },
    { fala: "Era um camelo enorme, carregado de presentes.", plano: "medio", foco: "camelo" },
    { fala: "Abraão sorriu.", plano: "close", foco: "abraao" },
  ];
  const { tomadas, meioDoGrupo } = planejarFilmagem({
    personagens: [{ id: "abraao", onde: [0, 2.6] }],
    objetos: [{ tipo: "camelo", onde: [3, 2] }],
    tamanhos: { camelo: { altura: 2.25, largura: 2.6 } },
    ambiente: "deserto",
    semente: 1,
    linha: linhaDoTempo(cenas),
    largura: 1080,
    altura: 1920,
  });
  const meio = meioDoGrupo("camelo");
  assert.ok(meio && meio[0] === 3 && meio[2] === 2 && meio[1] > 1 && meio[1] < 1.4);
  const doCamelo = tomadas.filter((t) => t.foco === "camelo");
  assert.ok(doCamelo.length >= 2);
  const aberto = doCamelo.find((t) => t.plano === "aberto");
  const medio = doCamelo.find((t) => t.plano === "medio");
  assert.ok(aberto && medio);
  // A altura que cabe na tela: o aberto mostra mais que o médio, e os dois cabem o camelo inteiro
  assert.ok(aberto.escala * 7.6 > medio.escala * 2.55);
  assert.ok(medio.escala * 2.55 >= 2.25);
  // Um objeto que não está na cena não vira foco
  assert.equal(meioDoGrupo("arca"), null);
});
