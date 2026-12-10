import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { chaoNo, COMPOSICOES } from "./composicoes.ts";
import {
  avisosDoElemento,
  caixaDaForma,
  defDoElemento,
  eDoKit,
  elementoDaSilhuetaSchema,
  FATOR_DA_CAMADA,
  mapaDosElementos,
  medidasDoElemento,
  movimentoDaParte2d,
  posicoesDosElementos,
  type ElementoDaSilhueta,
  type ElementoPosto,
} from "./elementos.ts";
import { silhuetaSchema } from "./schema.ts";

const PASTA = "objetos-prontos/silhueta";
const ler = (id: string): ElementoDaSilhueta => elementoDaSilhuetaSchema.parse(JSON.parse(readFileSync(`${PASTA}/${id}.json`, "utf8")));
const camelo = () => ler("camelo");

test("os elementos prontos do kit passam no formato, sem avisos e com o id do arquivo", () => {
  const arquivos = readdirSync(PASTA).filter((a) => a.endsWith(".json"));
  assert.ok(arquivos.length >= 2);
  for (const arquivo of arquivos) {
    const bruto = JSON.parse(readFileSync(`${PASTA}/${arquivo}`, "utf8"));
    assert.equal(bruto.especie, "silhueta", arquivo);
    const el = elementoDaSilhuetaSchema.parse(bruto);
    assert.equal(`${el.id}.json`, arquivo);
    assert.ok(!eDoKit(el.id), `${arquivo}: id de um elemento do kit`);
    assert.deepEqual(avisosDoElemento(el), [], arquivo);
  }
});

test("o formato recusa path relativo, arco, expoente, código e coordenada fora da área", () => {
  const com = (forma: unknown) => elementoDaSilhuetaSchema.safeParse({ ...camelo(), formas: [forma] }).success;
  assert.ok(com({ forma: "path", d: "M0 0 L10 -10 Z" }));
  assert.ok(!com({ forma: "path", d: "M0 0 l10 10" }), "minúsculo");
  assert.ok(!com({ forma: "path", d: "M0 0 A5 5 0 0 1 10 0" }), "arco");
  assert.ok(!com({ forma: "path", d: "M0 0 L1e3 0" }), "expoente");
  assert.ok(!com({ forma: "path", d: "<script>" }));
  assert.ok(!com({ forma: "path", d: "M0 0 url(x)" }));
  assert.ok(!com({ forma: "poligono", pontos: [[0, 0], [900, 0], [0, -10]] }), "x fora");
  assert.ok(!com({ forma: "poligono", pontos: [[0, 0], [10, 0], [0, -1700]] }), "y fora");
  assert.ok(!com({ forma: "path", d: "M0 0 L0 -2000" }), "y fora dentro do d");
  assert.ok(!com({ forma: "circulo", c: [0, -10], r: 5, tom: "vermelho" }), "tom");
  assert.ok(!com({ forma: "circulo", c: [0, -10], r: 5, parte: "asa" }), "parte que não existe");
});

test("o formato recusa id ruim, formas e pontos demais", () => {
  const ok = (mais: object) => elementoDaSilhuetaSchema.safeParse({ ...camelo(), ...mais }).success;
  assert.ok(!ok({ id: "Camelo" }));
  assert.ok(!ok({ id: "camelo--novo" }));
  const circulo = { forma: "circulo", c: [0, -10], r: 5 };
  assert.ok(!ok({ formas: Array.from({ length: 41 }, () => circulo), partes: {} }));
  const muitos = { forma: "linha", grossura: 3, pontos: Array.from({ length: 60 }, (_, i) => [i, -i]) };
  assert.ok(!ok({ formas: Array.from({ length: 11 }, () => muitos), partes: {} }), "mais de 600 pontos");
});

test("as medidas: o camelo no chão com uns 1,5 pessoa de altura, a torre alta, o C com os pontos de controle", () => {
  const m = medidasDoElemento(camelo());
  assert.ok(Math.abs(m.base) <= 1, `base ${m.base}`);
  assert.ok(m.altura >= 120 && m.altura <= 160, `altura ${m.altura}`);
  assert.ok(medidasDoElemento(ler("torre-de-radio")).altura > 1200);
  const c = caixaDaForma({ forma: "path", d: "M0 0 C0 -100 50 -100 50 0 Z" });
  assert.equal(c.y0, -100);
  const h = caixaDaForma({ forma: "path", d: "M0 0 H40 V-30 Z" });
  assert.deepEqual([h.x1, h.y0], [40, -30]);
  // O traço conta a metade da grossura
  assert.equal(caixaDaForma({ forma: "linha", grossura: 8, pontos: [[0, -4], [0, -50]] }).y1, 0);
});

test("os avisos: flutuando, enterrado, bicho parado, detalhe por dentro, traço fino no longe", () => {
  const el = camelo();
  const mover = (dy: number): ElementoDaSilhueta =>
    elementoDaSilhuetaSchema.parse({ ...el, formas: el.formas.map((f) => ({ ...f, ...("pontos" in f ? { pontos: f.pontos.map(([x, y]) => [x, y + dy]) } : {}), ...("c" in f ? { c: [f.c[0], f.c[1] + dy] } : {}) })) });
  assert.ok(avisosDoElemento(mover(-30)).some((a) => a.startsWith("flutuando")));
  assert.ok(avisosDoElemento(mover(20)).some((a) => a.startsWith("enterrado")));
  const semPartes = el.formas.map((f) => Object.fromEntries(Object.entries(f).filter(([k]) => k !== "parte"))) as ElementoDaSilhueta["formas"];
  assert.ok(avisosDoElemento({ ...el, partes: undefined, formas: semPartes }).some((a) => a.startsWith("bicho")));
  assert.ok(avisosDoElemento({ ...el, formas: [...el.formas, { forma: "circulo", c: [-10, -100], r: 6 }] }).some((a) => a.startsWith("detalhe por dentro")));
  // O olho de tom "ceu" (vazado) aparece: sem aviso
  assert.ok(!avisosDoElemento({ ...el, formas: [...el.formas, { forma: "circulo", c: [-10, -100], r: 6, tom: "ceu" }] }).some((a) => a.startsWith("detalhe")));
  assert.ok(avisosDoElemento({ ...el, camada: "longe" }).some((a) => a.includes("no longe some")));
});

test("o movimento das partes: por quadro, o pisca apaga, a perna só anda andando, a cabeça só desce", () => {
  const parte = { pivo: [0, 0] as [number, number], mov: "balanca" as const, forca: 0.3 };
  assert.deepEqual(movimentoDaParte2d(parte, 37, 0), movimentoDaParte2d(parte, 37, 0));
  const pisca = Array.from({ length: 121 }, (_, t) => movimentoDaParte2d({ pivo: [0, 0], mov: "pisca", vel: 0.5 }, t, 0).opacidade);
  assert.ok(pisca.every((o) => o >= 0.15 && o <= 1));
  assert.ok(Math.min(...pisca) < 0.3 && Math.max(...pisca) > 0.9);
  assert.equal(movimentoDaParte2d({ pivo: [0, 0], mov: "anda", forca: 0.3 }, 13, 0).giro, 0);
  const a = movimentoDaParte2d({ pivo: [0, 0], mov: "anda", forca: 0.3 }, 13, 1).giro;
  const b = movimentoDaParte2d({ pivo: [0, 0], mov: "anda", forca: 0.3, fase: 0.5 }, 13, 1).giro;
  assert.ok(Math.abs(a) > 1 && Math.abs(a + b) < 1e-9, "as duas pernas vão ao contrário");
  // Na tela (y para baixo) o giro positivo leva a cabeça (em +x) para baixo
  for (let t = 0; t < 200; t += 7) assert.ok(movimentoDaParte2d({ pivo: [0, 0], mov: "pasta", forca: 0.2 }, t, 0).giro >= 0);
});

test("onde fica: o perto na frente de onde a pessoa olha, o meio menor, o andar segue o chão, a frente na beira", () => {
  const proprios = mapaDosElementos([camelo()]);
  const def = defDoElemento("camelo", proprios);
  assert.ok(def);
  const perto: ElementoPosto = { def, camada: "perto" };
  // Deserto das dunas: a pessoa em 420 olhando para a direita
  const comp = COMPOSICOES.deserto[0];
  const [q] = posicoesDosElementos(comp, [perto], true, 0);
  assert.ok(q.meio > comp.pessoa.x + 100, `x ${q.meio}`);
  // Embaixo do pé está o chão (o mais baixo sob o elemento, nunca flutuando)
  assert.ok(q.y >= chaoNo(comp.chao.pessoa!, q.meio));
  // Olhando para a esquerda (o mar com a pessoa na pedra), do outro lado
  const [e] = posicoesDosElementos(COMPOSICOES.monte[0], [perto], true, 0);
  assert.ok(e.meio < COMPOSICOES.monte[0].pessoa.x);
  // No meio: 0,42 do perto (na escala de referência)
  const [m] = posicoesDosElementos(comp, [{ def, camada: "meio" }], true, 0);
  assert.ok(Math.abs(m.px / (q.px * (0.9 / comp.pessoa.escala)) - FATOR_DA_CAMADA.meio) < 1e-9);
  // Andando 100 px: o x anda 100 e o y acompanha o chão
  const [a0] = posicoesDosElementos(comp, [{ ...perto, x: 300, anda: [100, 0] }], true, 0);
  const [a1] = posicoesDosElementos(comp, [{ ...perto, x: 300, anda: [100, 0] }], true, 1);
  assert.equal(a1.meio - a0.meio, 100);
  assert.notEqual(a1.y, a0.y);
  // Na frente sem x: nas beiras
  const [f0, f1] = posicoesDosElementos(comp, [{ def, camada: "frente" }, { def, camada: "frente" }], true, 0);
  assert.deepEqual([f0.meio, f1.meio], [90, 990]);
  // Sem pessoa, o 1º do perto fica no lugar dela
  const [s] = posicoesDosElementos(comp, [perto], false, 0);
  assert.equal(s.meio, comp.pessoa.x);
  // Sobe: acima do chão
  const [alto] = posicoesDosElementos(comp, [{ ...perto, x: 300, sobe: 200 }], true, 0);
  const [baixo] = posicoesDosElementos(comp, [{ ...perto, x: 300 }], true, 0);
  assert.ok(Math.abs(baixo.y - alto.y - 200 * baixo.px) < 1e-9);
});

test("os elementos do kit existem sem criar; o criado quebrado fica de fora do molde", () => {
  assert.ok(defDoElemento("palmeira", new Map()));
  assert.equal(defDoElemento("camelo", new Map()), null);
  assert.equal(mapaDosElementos([{ id: "quebrado", nome: "x" }, camelo()]).size, 1);
  assert.equal(defDoElemento("constructor", new Map()), null);
});

test("os roteiros de antes saem iguais: o schema não põe os campos novos", () => {
  const exemplo = JSON.parse(readFileSync("conteudo/exemplo-silhueta.json", "utf8"));
  delete exemplo.molde;
  const lido = silhuetaSchema.parse(exemplo);
  assert.ok(!("elementosProprios" in lido));
  for (const cena of lido.cenas) for (const campo of ["elementos", "foco", "plano"]) assert.ok(!(campo in cena), campo);
});
