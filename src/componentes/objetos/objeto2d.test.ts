import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { ilustraSchema, OBJETOS_DA_FALA } from "../ilustracao/schema.ts";
import {
  abaixoDaPega,
  ALTURA_MAX_NA_MAO,
  apoioDe,
  avisosDoObjeto2d,
  caixaNaMao,
  escalaDoObjeto2d,
  exageroAoLado,
  fatorNaMao,
  LARGURA_MAX_AO_LADO,
  mapaDosObjetos2d,
  MINIMO_NA_TELA,
  movimento2d,
  objeto2dSchema,
  objetosPedidos2d,
  vaiNaMao,
  type Objeto2D,
} from "./objeto2d.ts";

// Objetos 2D criados pela equipe (09/12/2026): o formato, as medidas e o movimento

const PASTA = "objetos-prontos/2d";
const foguete = JSON.parse(readFileSync(`${PASTA}/foguete.json`, "utf8"));
const notebook = JSON.parse(readFileSync(`${PASTA}/notebook.json`, "utf8"));
const lido = (o: unknown) => objeto2dSchema.parse(o);

test("os objetos 2D prontos do kit passam no formato, sem aviso, com o id do arquivo", () => {
  const arquivos = readdirSync(PASTA).filter((a) => a.endsWith(".json"));
  assert.ok(arquivos.length >= 2);
  for (const arquivo of arquivos) {
    const bruto = JSON.parse(readFileSync(`${PASTA}/${arquivo}`, "utf8"));
    const r = objeto2dSchema.safeParse(bruto);
    assert.ok(r.success, `${arquivo}: ${r.success ? "" : r.error.message}`);
    assert.equal(`${r.data.id}.json`, arquivo);
    assert.equal(bruto.especie, "objeto2d", arquivo);
    assert.ok(!(OBJETOS_DA_FALA as readonly string[]).includes(r.data.id), `${arquivo}: o id já é de um objeto do kit`);
    assert.deepEqual(avisosDoObjeto2d(r.data), [], arquivo);
  }
});

test("o formato recusa o que não pode", () => {
  const recusa = (o: unknown, motivo: string) => assert.ok(!objeto2dSchema.safeParse(o).success, motivo);
  const f0 = foguete.formas[4];
  recusa({ ...foguete, formas: [{ ...f0, parte: "asa" }] }, "parte que não está em partes");
  recusa({ ...foguete, formas: Array.from({ length: 61 }, () => f0) }, "61 formas");
  const sete = Object.fromEntries(Array.from({ length: 7 }, (_, i) => [`p${i}`, { pivo: [10, 10], mov: "gira" }]));
  recusa({ ...foguete, partes: sete }, "7 partes");
  recusa({ ...foguete, formas: [{ ...f0, cor: "azul" }] }, "cor azul");
  recusa({ ...foguete, id: "Foguete" }, "id com maiúscula");
  recusa({ ...foguete, id: "a--b" }, "id com --");
  recusa({ ...foguete, id: "bolo" }, "id do kit");
  recusa({ ...foguete, formas: [{ f: "caminho", d: "M0 0 L10 10 url(#x)", cor: "#FFFFFF" }] }, "url( no caminho");
  recusa({ ...foguete, formas: [{ f: "caminho", d: "M0 0 <script>", cor: "#FFFFFF" }] }, "< no caminho");
  recusa({ ...foguete, formas: [{ f: "caminho", d: `M0 0 ${"L1 1 ".repeat(260)}`, cor: "#FFFFFF" }] }, "d com mais de 1200 letras");
  recusa({ ...foguete, formas: [{ f: "circulo", cx: 240, cy: 500, r: 4, cor: "#FFFFFF" }] }, "ponto em 200% da caixa");
  recusa({ ...foguete, formas: [{ f: "caminho", d: "M0 0 L240 500 Z", cor: "#FFFFFF" }] }, "caminho fora da caixa");
  recusa({ ...foguete, caixa: [10, 10] }, "caixa pequena demais");
  recusa({ ...foguete, cm: 0 }, "cm 0");
  recusa({ ...foguete, formas: [{ f: "ret", x: 0, y: 0, w: 10, h: 10 }] }, "ret sem cor");
  recusa({ ...foguete, formas: [{ f: "ret", x: 0, y: 0, w: 10, h: 20, r: 6, cor: "#FFFFFF" }] }, "r maior que a metade do lado");
  recusa({ ...foguete, pega: [200, 10] }, "pega fora da caixa");
  recusa({ ...foguete, formas: [{ f: "caminho", d: "M0 0 L10 10", contorno: false }] }, "caminho invisível");
});

test("o formato aceita linha e faísca sem cor, sem espécie, e tira os campos a mais", () => {
  assert.ok(objeto2dSchema.safeParse({ ...foguete, formas: [...foguete.formas, { f: "linha", pontos: [[0, 0], [20, 20]] }] }).success);
  assert.ok(objeto2dSchema.safeParse({ ...foguete, formas: [{ f: "faisca", cx: 50, cy: 50, r: 10 }, foguete.formas[4]] }).success);
  const semEspecie = { ...foguete };
  delete semEspecie.especie;
  assert.ok(objeto2dSchema.safeParse(semEspecie).success);
  const r = objeto2dSchema.parse({ ...foguete, versao: 3, dono: "x" });
  assert.equal("versao" in r, false);
  assert.equal("dono" in r, false);
  assert.equal(r.especie, "objeto2d");
});

test("as medidas: escala, mão, ao lado, selo e base", () => {
  const n = lido(notebook);
  assert.ok(Math.abs(escalaDoObjeto2d(n) - (25 * (1000 / 170)) / 180) < 1e-9);
  assert.ok(Math.abs(escalaDoObjeto2d(n) - 0.817) < 0.001);
  // Um objeto de 100 cm na mão não passa de ALTURA_MAX_NA_MAO
  const alto = lido({ ...foguete, cm: 100, naMao: true });
  assert.ok(alto.caixa[1] * escalaDoObjeto2d(alto) * fatorNaMao(alto) <= ALTURA_MAX_NA_MAO + 1e-9);
  // Coisa miúda (um anel de 2 cm) cresce até ser vista
  const anel = lido({ ...foguete, cm: 2 });
  assert.ok(Math.max(...anel.caixa) * escalaDoObjeto2d(anel) * fatorNaMao(anel) >= MINIMO_NA_TELA - 1e-9);
  // Um objeto largo de 120 cm no chão cabe ao lado
  const largo = lido({ ...notebook, id: "mesa-larga", cm: 120, apoio: "chao" });
  assert.ok(largo.caixa[0] * escalaDoObjeto2d(largo) * exageroAoLado(largo) <= LARGURA_MAX_AO_LADO + 1e-9);
  // O selo contém a pega na origem
  for (const o of [lido(foguete), n]) {
    const [x, y, w, h] = caixaNaMao(o);
    assert.ok(x <= 0 && 0 <= x + w && y <= 0 && 0 <= y + h);
  }
  const f = lido(foguete);
  assert.ok(Math.abs(abaixoDaPega(f) - (250 - 205) * escalaDoObjeto2d(f)) < 1e-9);
});

test("apoio e mão pelo tamanho", () => {
  const sem = (o: Record<string, unknown>, cm: number) => {
    const resto: Record<string, unknown> = { ...o, cm };
    delete resto.apoio;
    delete resto.naMao;
    return lido(resto);
  };
  assert.equal(apoioDe(sem(foguete, 45)), "mesa");
  assert.equal(apoioDe(sem(foguete, 90)), "chao");
  assert.equal(vaiNaMao(sem(foguete, 45)), true);
  assert.equal(vaiNaMao(sem(foguete, 120)), false);
});

test("o movimento é do quadro, sem NaN e dentro dos limites", () => {
  const partes: Objeto2D["partes"] = {
    a: { pivo: [0, 0], mov: "balanca", forca: 0.5 },
    b: { pivo: [0, 0], mov: "balanca", forca: 0.5, fase: 0.5 },
    g: { pivo: [0, 0], mov: "gira" },
    p: { pivo: [0, 0], mov: "pisca" },
    f: { pivo: [0, 0], mov: "flutua", forca: 1 },
    u: { pivo: [0, 0], mov: "pulsa" },
    t: { pivo: [0, 0], mov: "tremula" },
  };
  for (let q = 0; q < 300; q += 7) {
    for (const parte of Object.values(partes ?? {})) {
      const m = movimento2d(parte, q, 200);
      assert.deepEqual(m, movimento2d(parte, q, 200));
      for (const v of Object.values(m)) assert.ok(Number.isFinite(v));
    }
    const opacidade: number = movimento2d(partes!.p, q).opacidade;
    assert.ok(opacidade >= 0.35 - 1e-9 && opacidade <= 1 + 1e-9);
    assert.ok(Math.abs(movimento2d(partes!.a, q).giro + movimento2d(partes!.b, q).giro) < 1e-9);
    assert.ok(Math.abs(movimento2d(partes!.f, q, 200).sobe) <= 1 * 0.08 * 200 + 1e-9);
  }
  assert.ok(movimento2d(partes!.g, 20).giro > movimento2d(partes!.g, 10).giro);
});

test("os avisos: sem contorno, mancha escura, grande na mão, parte sem forma, caixa vazia", () => {
  const f = lido(foguete);
  assert.match(avisosDoObjeto2d({ ...f, formas: f.formas.map((x) => ({ ...x, contorno: false })).filter((x) => x.f !== "caminho" || x.cor) }).join(), /contorno/);
  assert.match(avisosDoObjeto2d({ ...f, formas: [...f.formas, { f: "ret", x: 0, y: 0, w: 120, h: 200, cor: "#111111" }] }).join(), /quase preta/);
  assert.match(avisosDoObjeto2d({ ...f, cm: 120, naMao: true }).join(), /grande para a mão/);
  assert.match(avisosDoObjeto2d({ ...f, partes: { ...f.partes, asa: { pivo: [0, 0], mov: "balanca" } } }).join(), /não tem nenhuma forma/);
  assert.match(avisosDoObjeto2d({ ...f, formas: [{ f: "circulo", cx: 60, cy: 60, r: 20, cor: "#5B8DEF" }], partes: undefined }).join(), /menos de 40%/);
});

test("objetosPedidos2d: só os que não são do kit, sem nenhum e sem repetir", () => {
  const roteiro = {
    molde: "Conversa",
    cenas: [
      { objetos: [{ tipo: "presente" }, { tipo: "foguete" }, { tipo: "nenhum" }] },
      { objetos: [{ tipo: "foguete" }], ilustra: [{ tipo: "objeto", objeto: "notebook" }, { tipo: "icone", icone: "coracao" }, { tipo: "objeto", objeto: "bolo" }] },
    ],
  };
  assert.deepEqual(objetosPedidos2d(roteiro), ["foguete", "notebook"]);
});

test("o selo da ilustração aceita objeto do kit e id de objeto criado", () => {
  assert.ok(ilustraSchema.safeParse([{ tipo: "objeto", objeto: "bolo" }]).success);
  assert.ok(ilustraSchema.safeParse([{ tipo: "objeto", objeto: "foguete" }]).success);
  assert.ok(!ilustraSchema.safeParse([{ tipo: "objeto", objeto: "Bolo Grande" }]).success);
  // O roteiro de teste da ilustração continua passando, cena a cena
  const teste = JSON.parse(readFileSync("conteudo/teste-ilustra-2d.json", "utf8")) as { cenas: Array<{ ilustra?: unknown }> };
  for (const [i, c] of teste.cenas.entries()) assert.ok(ilustraSchema.safeParse(c.ilustra).success, `cena ${i + 1}`);
});

test("mapaDosObjetos2d ignora o inválido e o id do kit", () => {
  const mapa = mapaDosObjetos2d([foguete, { id: "quebrado" }, { ...foguete, id: "bolo" }]);
  assert.deepEqual([...mapa.keys()], ["foguete"]);
  assert.equal(mapaDosObjetos2d(undefined).size, 0);
});
