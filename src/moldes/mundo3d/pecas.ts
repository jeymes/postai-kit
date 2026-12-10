// Objetos feitos de peças (09/12/2026): o formato que a equipe usa para criar,
// durante o vídeo, o bicho, o objeto ou a construção que o kit não tem (camelo,
// arca, torre, harpa...). Sem código: só peças simples (caixa, esfera,
// cilindro, cone...) com posição, tamanho, giro e cor, e as partes que se mexem
// (a cabeça que pasta, as pernas que andam, a chama que tremula). O Mundo3D
// desenha qualquer objeto escrito assim (ObjetoDePecas3D.tsx), e o que uma conta
// cria fica na biblioteca do Postaí para as próximas.
// Sem React: o molde, o conferir, o npm run objeto e o servidor usam a mesma regra.

import { z } from "zod";

export const FORMAS = ["caixa", "esfera", "cilindro", "cone", "capsula", "pedra", "facetada", "piramide", "anel"] as const;
export const MOVIMENTOS_DA_PARTE = ["balanca", "pasta", "anda", "gira", "flutua", "tremula", "pisca", "respira"] as const;
export const CATEGORIAS_DE_OBJETO = ["animal", "objeto", "construcao", "veiculo", "planta", "criatura"] as const;

export const LIMITES_DO_OBJETO = { pecas: 120, partes: 12, tamanho: 40, id: 40 } as const;

const tres = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);
const cor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "cor em #RRGGBB");

export const pecaSchema = z.object({
  forma: z.enum(FORMAS).describe(
    "caixa, esfera, cilindro, cone, capsula (cilindro de pontas redondas), pedra (facetada irregular), facetada (bola de faces, estilo low-poly), piramide (4 lados) ou anel",
  ),
  pos: tres.describe("Centro da peça em metros: [x (direita), y (alto), z (para a câmera)]; o chão é y = 0"),
  tam: tres.describe("Largura, altura e profundidade em metros (a esfera usa a maior; o cilindro e o cone usam largura e altura)"),
  rot: tres.optional().describe("Giro em graus em x, y e z"),
  cor,
  brilho: z.boolean().optional().describe("A peça brilha (fogo, lâmpada, ouro, olho de criatura): não escurece na sombra"),
  parte: z.string().regex(/^[a-z0-9-]{1,24}$/).optional().describe("O nome da parte que se mexe junto (as peças da cabeça com parte: \"cabeca\")"),
});

export const parteSchema = z.object({
  pivo: tres.describe("O ponto em que a parte gira (o pescoço da cabeça, o quadril da perna)"),
  mov: z.enum(MOVIMENTOS_DA_PARTE).describe(
    "balanca (vai e volta devagar: rabo, galho, bandeira), pasta (a cabeça desce e sobe), anda (perna: vai e volta rápido, use fase 0,5 na perna do outro lado), gira (roda sem parar: roda de carro, moinho), flutua (sobe e desce: barco, pomba, anjo), tremula (chama, tocha), pisca (acende e apaga: estrela, brasa) ou respira (aumenta e diminui de leve)",
  ),
  eixo: z.enum(["x", "y", "z"]).default("z"),
  forca: z.number().min(0).max(1.5).default(0.3).describe("Quanto mexe (0,3 = um tanto; em graus vira uns 17°; no flutua, metros)"),
  vel: z.number().min(0.1).max(4).default(1).describe("Quão rápido (1 = normal)"),
  fase: z.number().min(0).max(1).default(0).describe("Atraso (0 a 1) para duas pernas não andarem juntas"),
});

// Criatura que atua (09/12/2026): o dragão, o robô, o leão que fala. O objeto ganha
// "ator", que diz qual parte é a cabeça, a boca, os olhos, as pernas, as asas e os
// braços; um personagem do roteiro com "criatura": "<id>" vira esse objeto, e o kit
// (mundo3d/criatura.ts) faz ele andar, olhar para quem fala, mexer a boca na fala,
// piscar e reagir (pular, rugir, tremer, cair...). Usado como objeto comum
// (objetos[].tipo), mexe como antes. Convenções: a frente olha para +x, os pés em
// y = 0 e a direita em +z.
const nomeDaParte = z.string().regex(/^[a-z0-9-]{1,24}$/);
export const LIMITES_DO_ATOR = { pernas: 8, asas: 4, bracos: 4, naCabeca: 4 } as const;
export const atorSchema = z.object({
  cabeca: nomeDaParte.optional().describe("A parte da cabeça, com o pivô no pescoço: vira para olhar quem fala e acena nas palavras fortes"),
  boca: nomeDaParte.optional().describe("A mandíbula (pivô na dobradiça, atrás) ou a luz da boca: abre e fecha com a fala. Vai junto com a cabeça"),
  bocaJeito: z.enum(["abre", "acende"]).optional().describe('"abre" (padrão): a mandíbula desce; "acende": a peça cresce e brilha (robô, fantasma)'),
  bocaAbre: z.number().min(5).max(45).optional().describe("Graus da boca toda aberta (padrão 26)"),
  olhos: nomeDaParte.optional().describe("Os dois olhos numa parte só (pivô entre eles): piscam. Vão junto com a cabeça"),
  naCabeca: z.array(nomeDaParte).max(LIMITES_DO_ATOR.naCabeca).optional().describe("Outras partes presas na cabeça (antena, orelhas): vão junto quando ela vira"),
  pernas: z
    .array(nomeDaParte)
    .max(LIMITES_DO_ATOR.pernas)
    .optional()
    .describe("As pernas, pivô no quadril, na ordem frente-direita, frente-esquerda, trás-esquerda, trás-direita (duas pernas: direita, esquerda): alternam ao andar"),
  asas: z.array(nomeDaParte).max(LIMITES_DO_ATOR.asas).optional().describe("As asas, pivô na raiz: batem devagar parada e forte ao andar, pular e rugir"),
  bracos: z.array(nomeDaParte).max(LIMITES_DO_ATOR.bracos).optional().describe("Os braços pendurados, pivô no ombro (o primeiro aponta e acena)"),
  rosto: tres.optional().describe("O ponto que a câmera mira; sem isso, o meio dos olhos e da boca"),
});
export type AtorDoObjeto = z.infer<typeof atorSchema>;

/** Os nomes de parte que o ator usa, com o papel de cada um */
export function papeisDoAtor(ator: AtorDoObjeto): Array<[string, string]> {
  const um = (papel: string, nome?: string): Array<[string, string]> => (nome ? [[papel, nome]] : []);
  const varios = (papel: string, nomes?: string[]): Array<[string, string]> => (nomes ?? []).map((n) => [papel, n]);
  return [...um("cabeca", ator.cabeca), ...um("boca", ator.boca), ...um("olhos", ator.olhos), ...varios("naCabeca", ator.naCabeca), ...varios("pernas", ator.pernas), ...varios("asas", ator.asas), ...varios("bracos", ator.bracos)];
}

export const objetoDePecasSchema = z
  .object({
    id: z
      .string()
      .regex(/^(?!.*--)[a-z0-9][a-z0-9-]{1,39}$/, 'id em minúsculas, sem acento, com hífen simples (ex.: "camelo", "arca-de-noe")'),
    nome: z.string().trim().min(1).max(40),
    categoria: z.enum(CATEGORIAS_DE_OBJETO),
    pecas: z.array(pecaSchema).min(1).max(LIMITES_DO_OBJETO.pecas),
    partes: z.record(z.string().regex(/^[a-z0-9-]{1,24}$/), parteSchema).optional(),
    naMao: z.boolean().optional().describe("Cabe na mão de alguém (até uns 60 cm): pode ir com naMao no roteiro"),
    descricao: z.string().max(200).optional().describe("O que é, para achar na biblioteca (ex.: \"camelo de uma corcova, de carga\")"),
    etiquetas: z.array(z.string().min(1).max(30)).max(12).optional().describe("Até 12 palavras para achar depois, em português e inglês (ex.: [\"camel\", \"dromedário\"])"),
    // Sem isso no formato, o zod tira o campo ao ler (o npm run objetos e o conferir apagariam o ator)
    ator: atorSchema.optional().describe("Criatura que atua (personagem): qual parte é a cabeça, a boca, os olhos, as pernas, as asas e os braços"),
  })
  .superRefine((o, ctx) => {
    const partes = Object.keys(o.partes ?? {});
    if (partes.length > LIMITES_DO_OBJETO.partes) ctx.addIssue({ code: "custom", message: `até ${LIMITES_DO_OBJETO.partes} partes que se mexem` });
    o.pecas.forEach((p, i) => {
      if (p.parte && !partes.includes(p.parte)) ctx.addIssue({ code: "custom", path: ["pecas", i, "parte"], message: `a parte "${p.parte}" não está em partes` });
      if (p.tam.some((t) => t <= 0 || t > LIMITES_DO_OBJETO.tamanho)) ctx.addIssue({ code: "custom", path: ["pecas", i, "tam"], message: `cada medida entre 0 e ${LIMITES_DO_OBJETO.tamanho} m` });
      if (p.pos.some((t) => Math.abs(t) > LIMITES_DO_OBJETO.tamanho)) ctx.addIssue({ code: "custom", path: ["pecas", i, "pos"], message: `posição até ${LIMITES_DO_OBJETO.tamanho} m do centro` });
    });
    if (o.ator) {
      const vistos = new Map<string, string>();
      for (const [papel, nome] of papeisDoAtor(o.ator)) {
        if (!partes.includes(nome)) ctx.addIssue({ code: "custom", path: ["ator", papel], message: `a parte "${nome}" (${papel}) não está em partes` });
        const antes = vistos.get(nome);
        if (antes) ctx.addIssue({ code: "custom", path: ["ator", papel], message: `a parte "${nome}" está em dois papéis (${antes} e ${papel})` });
        vistos.set(nome, papel);
      }
      if (!o.ator.cabeca && (o.ator.boca || o.ator.olhos || o.ator.naCabeca?.length))
        ctx.addIssue({ code: "custom", path: ["ator", "cabeca"], message: "boca, olhos e naCabeca vão presos na cabeça: diga qual parte é a cabeça" });
      if (o.naMao) ctx.addIssue({ code: "custom", path: ["naMao"], message: "a criatura não vai na mão (tire naMao ou o ator)" });
    }
  });

export type ObjetoDePecas = z.infer<typeof objetoDePecasSchema>;
export type PecaDoObjeto = z.infer<typeof pecaSchema>;
export type ParteDoObjeto = z.infer<typeof parteSchema>;

/** A caixa que o objeto ocupa (para a sombra no chão, a ficha e o aviso de objeto voando ou enterrado) */
export function medidasDoObjeto(o: Pick<ObjetoDePecas, "pecas">) {
  let [x0, y0, z0, x1, y1, z1] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const p of o.pecas) {
    const [w, h, d] = p.tam;
    // Girada, a peça pode ocupar até a diagonal: conta a maior medida nos três eixos
    const r = p.rot && p.rot.some((g) => g % 360 !== 0) ? Math.hypot(w, h, d) / 2 : 0;
    const [mx, my, mz] = r ? [r, r, r] : [w / 2, h / 2, d / 2];
    x0 = Math.min(x0, p.pos[0] - mx);
    x1 = Math.max(x1, p.pos[0] + mx);
    y0 = Math.min(y0, p.pos[1] - my);
    y1 = Math.max(y1, p.pos[1] + my);
    z0 = Math.min(z0, p.pos[2] - mz);
    z1 = Math.max(z1, p.pos[2] + mz);
  }
  return { largura: x1 - x0, altura: y1 - y0, fundo: z1 - z0, chao: y0, alto: y1, centro: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2] as [number, number, number] };
}

/** O que está estranho no objeto (não impede de usar; a modeladora corrige) */
export function avisosDoObjeto(o: ObjetoDePecas): string[] {
  const m = medidasDoObjeto(o);
  const avisos: string[] = [];
  if (m.chao > 0.15) avisos.push(`o objeto está flutuando (o ponto mais baixo fica a ${m.chao.toFixed(2)} m do chão; ponha os pés ou a base em y = 0)`);
  if (m.chao < -0.3) avisos.push(`metade do objeto está enterrada (o ponto mais baixo fica a ${m.chao.toFixed(2)} m)`);
  if (o.naMao && Math.max(m.largura, m.altura, m.fundo) > 0.9) avisos.push("naMao, mas o objeto passa de 90 cm: fica grande demais na mão");
  if (o.categoria === "animal" && !o.partes) avisos.push("animal sem nenhuma parte que se mexe: dê ao menos a cabeça (pasta) ou o rabo (balanca)");
  const usadas = new Set(o.pecas.map((p) => p.parte).filter(Boolean));
  for (const nome of Object.keys(o.partes ?? {})) if (!usadas.has(nome)) avisos.push(`a parte "${nome}" não tem nenhuma peça`);
  if (o.ator) avisos.push(...avisosDoAtor(o));
  return avisos;
}

/** O que está estranho na criatura que atua (a modeladora corrige; não impede de usar) */
function avisosDoAtor(o: ObjetoDePecas): string[] {
  const ator = o.ator;
  if (!ator) return [];
  const avisos: string[] = [];
  const pecasDa = (nome: string) => o.pecas.filter((p) => p.parte === nome);
  const caixaDa = (nome: string) => (pecasDa(nome).length ? medidasDoObjeto({ pecas: pecasDa(nome) }) : null);
  if (!ator.cabeca) avisos.push("ator sem cabeça: não olha para quem fala nem acena");
  if (!ator.boca) avisos.push("ator sem boca: não mexe a boca quando fala");
  const cabeca = ator.cabeca ? caixaDa(ator.cabeca) : null;
  const pivoDaBoca = ator.boca ? o.partes?.[ator.boca]?.pivo : undefined;
  if (cabeca && pivoDaBoca) {
    const [x, y, z] = pivoDaBoca;
    const folga = 0.12;
    const [cx, cy, cz] = cabeca.centro;
    const dentro = Math.abs(x - cx) <= cabeca.largura / 2 + folga && Math.abs(y - cy) <= cabeca.altura / 2 + folga && Math.abs(z - cz) <= cabeca.fundo / 2 + folga;
    if (!dentro) avisos.push("o pivô da boca fica fora da cabeça (a boca gira solta no ar): ponha o pivô na dobradiça, atrás da boca");
  }
  for (const nome of ator.pernas ?? []) {
    const c = caixaDa(nome);
    if (c && c.chao > 0.15) avisos.push(`a perna "${nome}" não chega ao chão (o pé mais baixo fica a ${c.chao.toFixed(2)} m)`);
  }
  for (const nome of ator.asas ?? []) {
    const c = caixaDa(nome);
    if (c && c.chao < 0.4) avisos.push(`a asa "${nome}" fica a menos de 0,4 m do chão (encosta ao bater): suba a raiz da asa`);
  }
  return avisos;
}

/** O giro ou o deslocamento de uma parte no quadro (puro: o teste e o render usam o mesmo) */
export function movimentoDaParte(p: ParteDoObjeto, frame: number) {
  const t = frame / 30;
  const f = (p.forca ?? 0.3);
  const v = p.vel ?? 1;
  const fase = (p.fase ?? 0) * Math.PI * 2;
  switch (p.mov) {
    case "balanca":
      return { giro: Math.sin(t * 1.6 * v + fase) * f, sobe: 0, escala: 1, luz: 1 };
    case "pasta":
      // Desce devagar, fica um pouco e sobe (só para baixo)
      return { giro: -Math.max(0, Math.sin(t * 0.7 * v + fase)) * f * 1.4, sobe: 0, escala: 1, luz: 1 };
    case "anda":
      return { giro: Math.sin(t * 6 * v + fase) * f, sobe: 0, escala: 1, luz: 1 };
    case "gira":
      return { giro: t * 2 * v * (f / 0.3) + fase, sobe: 0, escala: 1, luz: 1 };
    case "flutua":
      return { giro: 0, sobe: Math.sin(t * 1.3 * v + fase) * f * 0.3, escala: 1, luz: 1 };
    case "tremula":
      return { giro: Math.sin(t * 9 * v + fase) * f * 0.25, sobe: 0, escala: 1 + Math.sin(t * 13 * v + fase) * 0.08 * (f / 0.3), luz: 1 };
    case "pisca":
      return { giro: 0, sobe: 0, escala: 1, luz: 0.55 + 0.45 * Math.max(0, Math.sin(t * 3 * v + fase)) };
    case "respira":
      return { giro: 0, sobe: 0, escala: 1 + Math.sin(t * 1.2 * v + fase) * 0.03 * (f / 0.3), luz: 1 };
  }
}
