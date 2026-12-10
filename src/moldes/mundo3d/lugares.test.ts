import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import * as THREE from "three";
import { AMBIENTES, HORAS, luzDaHora, PALETAS, type Paleta } from "./ambientes.ts";
import { OBJETOS } from "./nomes-dos-objetos.ts";
import { avisosDoLugar, espalharNoLugar, LIMITES_DO_LUGAR, lugarProprioSchema, medidaDoTipo, objetosDoLugar, paletaDoLugar, resolverLugar, type LugarProprio } from "./lugares.ts";
import { objetoDePecasSchema, type ObjetoDePecas } from "./pecas.ts";

const PASTA = "objetos-prontos/lugares";
const lugarPronto = (id: string) => lugarProprioSchema.parse(JSON.parse(readFileSync(`${PASTA}/${id}.json`, "utf8")));
const prontos = new Map<string, ObjetoDePecas>(
  readdirSync("objetos-prontos")
    .filter((a) => a.endsWith(".json"))
    .map((a) => {
      const o = objetoDePecasSchema.parse(JSON.parse(readFileSync(`objetos-prontos/${a}`, "utf8")));
      return [o.id, o];
    }),
);

test("os lugares prontos do kit passam no formato, sem aviso, com o id do arquivo e o que espalham existindo", () => {
  const arquivos = readdirSync(PASTA).filter((a) => a.endsWith(".json"));
  assert.ok(arquivos.length >= 4);
  for (const arquivo of arquivos) {
    const bruto = readFileSync(`${PASTA}/${arquivo}`, "utf8");
    const lido = lugarProprioSchema.safeParse(JSON.parse(bruto));
    assert.ok(lido.success, `${arquivo}: ${lido.success ? "" : lido.error.message}`);
    assert.equal(`${lido.data.id}.json`, arquivo);
    assert.equal(lido.data.especie, "lugar", `${arquivo}: falta "especie": "lugar" no topo`);
    assert.ok(!(AMBIENTES as readonly string[]).includes(lido.data.id));
    assert.ok(bruto.length <= LIMITES_DO_LUGAR.bytes, `${arquivo}: ${bruto.length} letras`);
    assert.deepEqual(avisosDoLugar(lido.data, prontos.keys()), [], arquivo);
    for (const id of objetosDoLugar(lido.data)) assert.ok(prontos.has(id), `${arquivo}: espalha ${id}, que não está em objetos-prontos/`);
  }
});

// A luz de antes dos lugares criados (copiada de ambientes.ts antes de 09/12/2026): os 11
// lugares do kit têm que sair exatamente iguais
function luzDeAntes(p: Paleta, hora: string) {
  if (hora === "tarde")
    return { ceuTopo: "#6E8FCB", ceuHorizonte: "#F6C08A", nevoa: "#F0C9A0", sol: "#FFC587", forcaDoSol: 2.5, direcaoDoSol: [14, 9, 10], luzDoCeu: "#C9D6F2", forcaDoCeu: 0.85, contraluz: "#FFB46B", forcaDaContraluz: 1.6 };
  if (hora === "noite")
    return { ceuTopo: "#0E1630", ceuHorizonte: "#2C3A66", nevoa: "#24315A", sol: "#A9C2FF", forcaDoSol: 0.9, direcaoDoSol: [-10, 22, 12], luzDoCeu: "#5A6FA8", forcaDoCeu: 0.55, contraluz: "#8FB0FF", forcaDaContraluz: 1.2 };
  return {
    ceuTopo: new THREE.Color(p.ceu).offsetHSL(0.01, 0.05, -0.12).getStyle(),
    ceuHorizonte: p.nevoa,
    nevoa: p.nevoa,
    sol: p.luzDoSol,
    forcaDoSol: 2.6,
    direcaoDoSol: [16, 26, 14],
    luzDoCeu: "#DDEEFF",
    forcaDoCeu: 1.0,
    contraluz: "#FFF1D6",
    forcaDaContraluz: 1.3,
  };
}

test("os 11 lugares do kit resolvem para eles mesmos, com a paleta e a luz de sempre", () => {
  for (const id of AMBIENTES) {
    const r = resolverLugar(id, []);
    assert.equal(r.base, id);
    assert.equal(r.proprio, false);
    assert.equal(r.paleta, PALETAS[id]);
    for (const h of HORAS) assert.deepEqual(luzDaHora(PALETAS[id], h), luzDeAntes(PALETAS[id], h), `${id} ${h}`);
  }
});

test("o lugar criado troca a paleta e herda o resto da base; id desconhecido vira o campo", () => {
  const planeta = lugarPronto("planeta-vermelho");
  const p = paletaDoLugar(planeta);
  const deserto = PALETAS.deserto;
  assert.equal(p.chao, "#A9492A");
  assert.notEqual(p.nevoa, deserto.nevoa);
  assert.notEqual(p.montanhas.matiz, deserto.montanhas.matiz);
  assert.equal(p.mar, deserto.mar);
  assert.equal(p.interior, deserto.interior);
  assert.equal(p.grama, null);
  assert.equal(p.plantas, "nenhuma");
  assert.equal(p.tendas, false);
  // A paleta do kit não muda (o lugar faz uma cópia)
  assert.equal(PALETAS.deserto.chao, "#E6C886");
  const r = resolverLugar("planeta-vermelho", [planeta]);
  assert.equal(r.base, "deserto");
  assert.ok(r.proprio);
  assert.equal(r.extras.objetos.length, 1);
  // A grama em cor vira o matiz (0 a 1)
  const floresta = paletaDoLugar(lugarPronto("floresta-de-pinheiros"));
  assert.ok(typeof floresta.grama === "number" && floresta.grama >= 0 && floresta.grama <= 1);
  // A luz do dia usa as cores do lugar; de noite puxa para elas (o planeta continua avermelhado)
  assert.equal(luzDaHora(p, "dia").ceuTopo, "#4A2038");
  assert.notDeepEqual(luzDaHora(p, "noite"), luzDeAntes(p, "noite"));
  // Desconhecido: o campo (o conferir acusa)
  const nada = resolverLugar("vulcao-de-gelo", [planeta]);
  assert.equal(nada.base, "campo");
  assert.equal(nada.paleta, PALETAS.campo);
  // O lugar fechado vem da base
  assert.ok(resolverLugar("estacao-espacial", [lugarPronto("estacao-espacial")]).paleta.interior);
});

test("espalhar: determinístico, fora do caminho da câmera, do palco e de quem está em cena, sem passar das peças", () => {
  const planeta = lugarPronto("planeta-vermelho");
  const objetos = new Map(planeta.objetos?.map((o) => [o.id, o]));
  const medida = (t: string) => medidaDoTipo(t, objetos);
  const livre = (x: number) => Math.abs(x) >= 3;
  const ocupados: Array<[number, number]> = [
    [7.5, 1],
    [-8, 0],
  ];
  const a = espalharNoLugar(planeta, { semente: 42, livre, ocupados, medida });
  const b = espalharNoLugar(planeta, { semente: 42, livre, ocupados, medida });
  assert.deepEqual(a, b);
  assert.ok(a.length > 10);
  assert.notDeepEqual(espalharNoLugar(planeta, { semente: 43, livre, ocupados, medida }), a);
  for (const o of a) {
    const raio = (medida(o.tipo)?.raio ?? 0) * o.escala;
    assert.ok(Math.abs(o.x) - raio >= 3 - 1e-9, `${o.tipo} no caminho da câmera (x ${o.x})`);
    assert.ok(!(Math.abs(o.x) < 4.5 && o.z > -3 && o.z < 7.5), `${o.tipo} no palco`);
    for (const [x, z] of ocupados) assert.ok(Math.hypot(o.x - x, o.z - z) >= 1.5 + raio - 1e-9, `${o.tipo} em cima de quem está em cena`);
  }
  // "perto": no máximo 4, mesmo pedindo mais
  const perto: LugarProprio = { ...planeta, espalhar: [{ tipo: "rocha-alienigena", quantos: 12, onde: "perto", escala: 0.5, giro: "livre" }] };
  assert.ok(espalharNoLugar(perto, { semente: 1, medida }).length <= LIMITES_DO_LUGAR.perto);
  assert.match(avisosDoLugar(perto).join(), /perto/);
  // Peças demais: para antes de 1.500
  const pesado = objetoDePecasSchema.parse({ ...planeta.objetos?.[0], id: "pesado", pecas: Array.from({ length: 100 }, () => planeta.objetos?.[0].pecas[0]), partes: undefined });
  const muitos: LugarProprio = { ...planeta, objetos: [pesado], espalhar: [1, 2, 3, 4].map(() => ({ tipo: "pesado", quantos: 24, onde: "longe" as const, escala: 1, giro: "livre" as const })) };
  const lista = espalharNoLugar(muitos, { semente: 5, medida: (t) => medidaDoTipo(t, new Map([["pesado", pesado]])) });
  assert.ok(lista.length * 100 <= LIMITES_DO_LUGAR.pecasEspalhadas);
  assert.match(avisosDoLugar(muitos).join(), /espalhe menos/);
  // Os fixos ficam onde o lugar mandou (e mexem: marcados como fixo)
  const estacao = lugarPronto("estacao-espacial");
  const fixos = espalharNoLugar(estacao, { semente: 1, medida: (t) => medidaDoTipo(t, new Map(estacao.objetos?.map((o) => [o.id, o]))), interior: true });
  assert.deepEqual(
    fixos.map((f) => [f.x, f.z, f.fixo]),
    [
      [-4.5, -9, true],
      [4.5, -9, true],
    ],
  );
  // Os do kit também espalham (um por um), e o tipo que não existe fica de fora
  assert.ok(medidaDoTipo("pedra-grande", new Map()));
  assert.equal(medidaDoTipo("dragao", new Map()), null);
  assert.ok((OBJETOS as readonly string[]).includes("pedra-grande"));
});

test("o formato recusa id do kit, sala fora do salão, quantos demais e cor fora do padrão", () => {
  const planeta = JSON.parse(readFileSync(`${PASTA}/planeta-vermelho.json`, "utf8"));
  assert.ok(!lugarProprioSchema.safeParse({ ...planeta, id: "deserto" }).success);
  assert.ok(!lugarProprioSchema.safeParse({ ...planeta, sala: { parede: "#C9D3DC" } }).success);
  assert.ok(!lugarProprioSchema.safeParse({ ...planeta, espalhar: [{ tipo: "pedra-grande", quantos: 30, onde: "fundo" }] }).success);
  assert.ok(!lugarProprioSchema.safeParse({ ...planeta, chao: { cor: "vermelho" } }).success);
  assert.ok(!lugarProprioSchema.safeParse({ ...planeta, base: "lua" }).success);
  assert.ok(!lugarProprioSchema.safeParse({ ...planeta, objetos: [{ ...planeta.objetos[0], id: "ovelha" }] }).success);
  assert.ok(lugarProprioSchema.safeParse({ id: "so-o-nome", nome: "Só o nome", base: "campo" }).success);
  // Avisos: pouco contraste, preto puro, névoa curta, sala sem sala
  const ruim = lugarProprioSchema.parse({ id: "ruim", nome: "Ruim", base: "salao", chao: { cor: "#000000" }, ceu: { horizonte: "#000000", nevoaLonge: 30 } });
  const avisos = avisosDoLugar(ruim).join(" | ");
  assert.match(avisos, /preto puro/);
  assert.match(avisos, /nevoaLonge/);
  assert.match(avisos, /sem "sala"/);
  const plano = lugarProprioSchema.parse({ id: "plano", nome: "Plano", base: "campo", chao: { cor: "#8FA0B0" }, ceu: { horizonte: "#8FA2B0" } });
  assert.match(avisosDoLugar(plano).join(), /mesma luz/);
});
