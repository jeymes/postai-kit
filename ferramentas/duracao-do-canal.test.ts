// Testes do alvo de duração do vídeo longo: node --test ferramentas/duracao-do-canal.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { avisoDeDuracao, corteDaDuracao } from "./duracao-do-canal.ts";

test("Vídeo longo: até 120% passa, até 130% avisa, acima de 130% diz quanto cortar", () => {
  const base = { segundosDeFala: 560, palavras: 1500, cenas: 60, minutos: 8 };
  assert.equal(avisoDeDuracao(570, 560, 8), null);
  assert.ok(avisoDeDuracao(600, 560, 8));
  assert.equal(corteDaDuracao({ ...base, segundosDoVideo: 620 }), null);
  // 137% dos 8 min (o vídeo de 07/12/2026): corta até uns 115%
  const corte = corteDaDuracao({ ...base, segundosDoVideo: 658 });
  assert.ok(corte);
  assert.match(corte, /137% dos 8 min/);
  const segundos = Number(/corte uns (\d+) s/.exec(corte)?.[1]);
  assert.equal(segundos, Math.round(658 - 480 * 1.15));
  // As palavras no ritmo desta voz (1500 palavras em 560 s) e as cenas pela duração média
  assert.equal(Number(/umas (\d+) palavras/.exec(corte)?.[1]), Math.round(segundos / (560 / 1500) / 10) * 10);
  assert.equal(Number(/umas (\d+) cenas/.exec(corte)?.[1]), Math.ceil(segundos / (658 / 60)));
});
