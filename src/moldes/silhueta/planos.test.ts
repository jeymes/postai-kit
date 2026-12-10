import assert from "node:assert/strict";
import { test } from "node:test";
import { planoNoQuadro, planosDaCena, RITMO_DOS_PLANOS } from "./planos.ts";

test("no gancho os planos trocam a cada ~1,8 s e a 1ª cena abre no médio", () => {
  const planos = planosDaCena({ indice: 0, inicioNoVideo: 0, duracao: 150, temPessoa: true });
  assert.deepEqual(
    planos.map((p) => p.de),
    [0, 54, 108],
  );
  assert.deepEqual(
    planos.map((p) => p.tipo),
    ["medio", "aberto", "perto"],
  );
});

test("depois dos 10 s o ritmo cai para ~3 s", () => {
  const planos = planosDaCena({ indice: 4, inicioNoVideo: 400, duracao: 200, temPessoa: true });
  assert.deepEqual(
    planos.map((p) => p.de),
    [0, 90],
  );
});

test("o último plano nunca é um piscar", () => {
  for (let duracao = 40; duracao < 400; duracao += 7) {
    const planos = planosDaCena({ indice: 1, inicioNoVideo: 0, duracao, temPessoa: true });
    const ultimo = planos[planos.length - 1];
    assert.ok(duracao - ultimo.de >= RITMO_DOS_PLANOS.minimo || planos.length === 1, `duração ${duracao}`);
  }
});

test("sem pessoa alterna o aberto e o horizonte de perto; dois planos seguidos nunca iguais", () => {
  const sem = planosDaCena({ indice: 1, inicioNoVideo: 0, duracao: 200, temPessoa: false });
  assert.ok(sem.every((p) => p.tipo === "aberto" || p.tipo === "medio"));
  for (const temPessoa of [true, false]) {
    for (let indice = 0; indice < 6; indice++) {
      const planos = planosDaCena({ indice, inicioNoVideo: 0, duracao: 300, temPessoa });
      for (let k = 1; k < planos.length; k++) assert.notEqual(planos[k].tipo, planos[k - 1].tipo);
    }
  }
});

test("planoNoQuadro acha o plano e o progresso", () => {
  const planos = planosDaCena({ indice: 0, inicioNoVideo: 0, duracao: 150, temPessoa: true });
  assert.deepEqual(planoNoQuadro(planos, 0, 150), { tipo: "medio", p: 0 });
  assert.equal(planoNoQuadro(planos, 60, 150).tipo, "aberto");
  assert.equal(planoNoQuadro(planos, 500, 150).p, 1);
});

test("o plano fixo da cena (09/12/2026): um plano só, sem cortes", () => {
  assert.deepEqual(planosDaCena({ indice: 0, inicioNoVideo: 0, duracao: 300, temPessoa: true, fixo: "medio" }), [{ de: 0, ate: Number.POSITIVE_INFINITY, tipo: "medio" }]);
});
