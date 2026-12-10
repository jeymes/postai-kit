// A criatura que atua (09/12/2026): o formato do "ator", as medidas, as poses de cada
// quadro (pernas, boca, cabeça, reações) e a câmera que mira o rosto e abre pelo tamanho.
// Tudo puro: o desenho (Criatura3D.tsx) usa as mesmas contas.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  criaturasDoElenco,
  escalaDaCriatura,
  medidasDaCriatura,
  paisDasPartes,
  poseParada,
  posesDaCriatura,
  reacoesNoQuadro,
  rumoDaCriatura,
  tomboNoQuadro,
  type EstadoDaCriatura,
} from "./criatura.ts";
import { avisosDoObjeto, movimentoDaParte, objetoDePecasSchema, type ObjetoDePecas } from "./pecas.ts";
import { linhaDoTempo, planejarFilmagem } from "./plano.ts";

const ler = (id: string): ObjetoDePecas => objetoDePecasSchema.parse(JSON.parse(readFileSync(`objetos-prontos/${id}.json`, "utf8")));
const dragao = ler("dragao");
const robo = ler("robo");
const camelo = ler("camelo");
const GRAU = Math.PI / 180;

const estado = (mais: Partial<EstadoDaCriatura> = {}): EstadoDaCriatura => ({
  quadro: 40,
  semente: 3,
  andando: 0,
  correndo: false,
  distancia: 0,
  olharLado: 0,
  olharCima: 0,
  abertura: 0,
  batida: 0,
  reacoes: { fica: [], golpe: null },
  ...mais,
});

test("o ator: nomes que existem, um papel por parte, boca e olhos com cabeça, sem naMao", () => {
  assert.ok(dragao.ator && robo.ator);
  const comAtor = (ator: unknown, mais: object = {}) => objetoDePecasSchema.safeParse({ ...JSON.parse(readFileSync("objetos-prontos/dragao.json", "utf8")), ator, ...mais });
  assert.ok(comAtor({ cabeca: "cabeca", pernas: ["perna-fd"] }).success);
  assert.ok(!comAtor({ cabeca: "chifre" }).success, "parte que não existe");
  assert.ok(!comAtor({ cabeca: "cabeca", boca: "cabeca" }).success, "a mesma parte em dois papéis");
  assert.ok(!comAtor({ boca: "boca" }).success, "boca sem cabeça");
  assert.ok(!comAtor({ cabeca: "cabeca", pernas: Array(9).fill("perna-fd") }).success, "pernas demais");
  assert.ok(!comAtor({ cabeca: "cabeca" }, { naMao: true }).success, "criatura não é de mão");
  // Sem ator, o objeto de sempre (o camelo) continua igual
  assert.equal(camelo.ator, undefined);
});

test("avisa a criatura sem boca e a perna que não chega ao chão", () => {
  assert.match(avisosDoObjeto({ ...dragao, ator: { ...dragao.ator, boca: undefined } }).join(), /boca/);
  const curta = { ...dragao, pecas: dragao.pecas.map((p) => (p.parte === "perna-fd" ? { ...p, pos: [p.pos[0], p.pos[1] + 0.5, p.pos[2]] as [number, number, number] } : p)) };
  assert.match(avisosDoObjeto(curta).join(), /chão/);
});

test("as medidas: o rosto na cabeça, a escala multiplica tudo", () => {
  const m = medidasDaCriatura(dragao);
  assert.ok(m.alto > 4 && m.alto < 4.6);
  assert.ok(m.rosto[0] > 2.5 && m.rosto[1] > 3, "o rosto do dragão fica na frente e no alto");
  assert.ok(m.raio > 2 && m.raio < 3.2);
  const dobro = medidasDaCriatura(dragao, 2);
  assert.ok(Math.abs(dobro.alto - 2 * m.alto) < 1e-9 && Math.abs(dobro.raio - 2 * m.raio) < 1e-9 && Math.abs(dobro.passada - 2 * m.passada) < 1e-9);
  const r = medidasDaCriatura(robo);
  assert.ok(r.alto > 1.9 && r.alto < 2.4 && r.raio < 0.5);
});

test("o elenco: só quem tem criatura com ator vira criatura", () => {
  const mapa = criaturasDoElenco(
    [
      { id: "joao", criatura: undefined },
      { id: "fumaça", criatura: "dragao", escala: 0.5 },
      { id: "carga", criatura: "camelo" },
      { id: "sumido", criatura: "fantasma" },
    ],
    [dragao, camelo],
  );
  assert.deepEqual([...mapa.keys()], ["fumaça"]);
  assert.ok(Math.abs((mapa.get("fumaça")?.medidas.alto ?? 0) - medidasDaCriatura(dragao).alto / 2) < 1e-9);
});

test("parada, cada parte faz o movimento de sempre (o objeto sem ator sai igual)", () => {
  for (const [nome, p] of Object.entries(camelo.partes ?? {}))
    for (const quadro of [0, 17, 90]) {
      const mov = movimentoDaParte(p, quadro);
      const pose = poseParada(p, quadro);
      const eixo = { x: 0, y: 1, z: 2 }[p.eixo ?? "z"];
      assert.equal(pose.giro[eixo], mov.giro, `${nome} ${quadro}`);
      assert.equal(pose.sobe, mov.sobe);
      assert.deepEqual(pose.escala, [mov.escala, mov.escala, mov.escala]);
    }
});

test("boca, olhos e o que está na cabeça vão junto com ela", () => {
  assert.deepEqual(paisDasPartes(dragao), { boca: "cabeca", olhos: "cabeca" });
  assert.deepEqual(paisDasPartes(robo), { boca: "cabeca", olhos: "cabeca", antena: "cabeca" });
  assert.deepEqual(paisDasPartes(camelo), {});
});

test("as pernas alternam pela distância andada; parada, ficam quietas", () => {
  const m = medidasDaCriatura(dragao);
  const [a, b] = dragao.ator?.pernas ?? [];
  const parada = posesDaCriatura(dragao, m, estado());
  assert.equal(parada.partes[a].giro[2], 0);
  const andando = posesDaCriatura(dragao, m, estado({ andando: 1, distancia: m.passada / 4 }));
  assert.ok(andando.partes[a].giro[2] > 0.2);
  assert.ok(Math.abs(andando.partes[a].giro[2] + andando.partes[b].giro[2]) < 1e-9, "uma vai, a outra volta");
  assert.ok(andando.corpo.sobe < 0, "o corpo desce quando as pernas abrem");
  // O passo é pela distância, não pelo quadro: o mesmo lugar, a mesma perna
  const outroQuadro = posesDaCriatura(dragao, m, estado({ quadro: 300, andando: 1, distancia: m.passada / 4 }));
  assert.equal(outroQuadro.partes[a].giro[2], andando.partes[a].giro[2]);
});

test("a boca abre com a fala (dobradiça) ou acende (tela do robô)", () => {
  const m = medidasDaCriatura(dragao);
  const fechada = posesDaCriatura(dragao, m, estado());
  const aberta = posesDaCriatura(dragao, m, estado({ abertura: 1 }));
  assert.ok(Math.abs(fechada.partes.boca.giro[2]) < 1e-12);
  assert.ok(Math.abs(aberta.partes.boca.giro[2] + (dragao.ator?.bocaAbre ?? 26) * GRAU) < 1e-9);
  const r = medidasDaCriatura(robo);
  const tela = posesDaCriatura(robo, r, estado({ abertura: 1 }));
  assert.ok(Math.abs(tela.partes.boca.escala[1] - 2.2) < 1e-9 && tela.partes.boca.luz === 1);
  assert.ok(posesDaCriatura(robo, r, estado()).partes.boca.escala[1] < 0.5);
  // A surpresa fica de boca entreaberta
  assert.ok(posesDaCriatura(dragao, m, estado({ expressao: "surpresa" })).partes.boca.giro[2] < 0);
});

test("a cabeça olha até 45° de lado e 25° para cima", () => {
  const m = medidasDaCriatura(dragao);
  const lado = posesDaCriatura(dragao, m, estado({ olharLado: 120 })).partes.cabeca.giro[1];
  assert.ok(lado > 40 * GRAU && lado <= 48 * GRAU);
  const cima = posesDaCriatura(dragao, m, estado({ olharCima: -80 })).partes.cabeca.giro[2];
  assert.ok(cima > 20 * GRAU && cima <= 28 * GRAU);
});

test("as reações: pular sobe, girar dá a volta, cair fica caída", () => {
  const m = medidasDaCriatura(dragao);
  const pulo = reacoesNoQuadro([{ quadro: 10, nome: "pular" }], 19);
  assert.equal(pulo.golpe?.tipo, "pular");
  assert.ok(posesDaCriatura(dragao, m, estado({ reacoes: pulo })).corpo.sobe > 0.3);
  assert.equal(reacoesNoQuadro([{ quadro: 10, nome: "pular" }], 60).golpe, null, "o pulo acaba");
  const volta = posesDaCriatura(dragao, m, estado({ reacoes: reacoesNoQuadro([{ quadro: 0, nome: "girar" }], 35) }));
  assert.ok(volta.corpo.giro[1] > Math.PI * 1.9);
  const rugido = posesDaCriatura(dragao, m, estado({ reacoes: reacoesNoQuadro([{ quadro: 0, nome: "rugir" }], 15) }));
  assert.ok(rugido.partes.boca.giro[2] < -20 * GRAU && rugido.partes.cabeca.giro[2] > 15 * GRAU);
  const chaves = [
    { quadro: 0, nome: "cair" },
    { quadro: 100, nome: "levantar" },
  ];
  assert.ok(tomboNoQuadro(chaves, 60) > 0.99);
  assert.ok(tomboNoQuadro(chaves, 140) < 0.01);
  // O que a criatura não faz é ignorado (fica como está)
  assert.deepEqual(reacoesNoQuadro([{ quadro: 0, nome: "cruzar-bracos" }], 10), { fica: [], golpe: null });
});

test("o mesmo quadro dá a mesma pose; cada criatura pisca no seu tempo", () => {
  const m = medidasDaCriatura(dragao);
  const e = estado({ quadro: 77, andando: 0.6, distancia: 3.3, abertura: 0.4, batida: 0.5 });
  assert.deepEqual(posesDaCriatura(dragao, m, e), posesDaCriatura(dragao, m, e));
  const piscadas = (semente: number) => Array.from({ length: 300 }, (_, q) => posesDaCriatura(dragao, m, estado({ quadro: q, semente })).partes.olhos.escala[1] < 0.5);
  const a = piscadas(1);
  const b = piscadas(2);
  assert.ok(a.some(Boolean) && b.some(Boolean));
  assert.notDeepEqual(a, b);
});

test("parada fica de três quartos; andando, vira para onde vai", () => {
  // O boneco de frente (rumo 0) vira o objeto (frente em +x) de lado: -90° e mais três quartos
  assert.ok(Math.abs(rumoDaCriatura(0, 1) + Math.PI / 2) < 1e-9);
  assert.ok(rumoDaCriatura(0, 0) > -Math.PI / 2);
  assert.ok(rumoDaCriatura(0, 0, true) < -Math.PI / 2);
});

test("a câmera mira o rosto do dragão no close e abre para caber ele inteiro", () => {
  const cenas = [
    { fala: "No alto do reino vivia um dragão enorme.", plano: "aberto", foco: "dragao" },
    { fala: "Saia do meu castelo, cavaleiro!", plano: "close", foco: "dragao", quem: "dragao" },
    { fala: "Calma, dragão.", plano: "ombro", foco: "dragao" },
  ];
  const m = medidasDaCriatura(dragao);
  const entrada = {
    personagens: [
      { id: "cavaleiro", onde: [-3, 3] as [number, number] },
      { id: "dragao", onde: [2.5, 0.5] as [number, number] },
    ],
    objetos: [],
    ambiente: "reino",
    semente: 1,
    linha: linhaDoTempo(cenas),
    largura: 1080,
    altura: 1920,
  };
  const plano = planejarFilmagem({ ...entrada, criaturas: { dragao: m } });
  const { tomadas, palco } = plano;
  const close = tomadas.find((t) => t.cena === 1 && t.foco === "dragao");
  assert.ok(close);
  const meio = Math.round((close.inicio + close.fim) / 2);
  const mira = palco.miraDe?.("dragao", meio, close.plano);
  assert.ok(mira && mira[1] > 2.5, "mira a cabeça, lá no alto");
  assert.ok(close.escala > 2, "o close abre pela cabeça grande");
  const aberto = tomadas.find((t) => t.cena === 0);
  assert.ok(aberto && aberto.escala >= escalaDaCriatura(m, "aberto") - 1e-9);
  assert.ok(tomadas.filter((t) => t.cena === 2).every((t) => t.plano !== "ombro"), "ombro de um dragão vira médio");
  assert.ok(tomadas.every((t) => !t.tapado));
  // Sem criaturas, igual a antes (o campo vazio não muda nada)
  const semCampo = planejarFilmagem(entrada);
  const vazio = planejarFilmagem({ ...entrada, criaturas: {} });
  assert.deepEqual(JSON.parse(JSON.stringify(vazio.tomadas)), JSON.parse(JSON.stringify(semCampo.tomadas)));
});

test("quem chega perto da criatura para fora do corpo dela", () => {
  const cenas = [{ fala: "O cavaleiro foi até o dragão devagar.", plano: "aberto", foco: "cavaleiro", acoes: [{ quem: "cavaleiro", em: "foi", acao: "andar", para: "dragao" }] }];
  const m = medidasDaCriatura(dragao);
  const entrada = {
    personagens: [
      { id: "cavaleiro", onde: [-4, 3] as [number, number] },
      { id: "dragao", onde: [3, 0] as [number, number] },
    ],
    objetos: [],
    ambiente: "reino",
    semente: 1,
    linha: linhaDoTempo(cenas),
    largura: 1080,
    altura: 1920,
  };
  const fim = (p: ReturnType<typeof planejarFilmagem>) => p.ondeNoChao("cavaleiro", p.tomadas[p.tomadas.length - 1].fim);
  const [x, z] = fim(planejarFilmagem({ ...entrada, criaturas: { dragao: m } }));
  const [x0, z0] = fim(planejarFilmagem(entrada));
  const d = Math.hypot(x - 3, z);
  assert.ok(d > m.raio, `parou a ${d.toFixed(2)} m, dentro do corpo (raio ${m.raio.toFixed(2)})`);
  assert.ok(d > Math.hypot(x0 - 3, z0), "para mais longe que de um boneco");
});
