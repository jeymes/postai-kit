// Silhueta: os planos de cada cena (09/12/2026). A retenção de todos os canais
// mostrou 13 a 22% do público saindo aos 4-7 s, logo depois do gancho, com a
// tela parada. Agora a câmera corta dentro da cena: nos primeiros 10 s do vídeo
// um plano novo a cada ~1,8 s, depois a cada ~3 s. Alterna aberto (a paisagem),
// perto (a pessoa recortada no céu, da cabeça aos joelhos) e médio (corpo
// inteiro, grande). Sem pessoa na cena, alterna aberto e o horizonte de perto.
// Sem React: o molde e o teste usam a mesma conta.

import type { PlanoDaSilhueta } from "./Paisagem";

/** Quadros por plano nos primeiros 10 s do vídeo e depois */
export const RITMO_DOS_PLANOS = { comeco: 54, depois: 90, ateQuadro: 300, minimo: 36 } as const;

export type PlanoNaCena = { de: number; ate: number; tipo: PlanoDaSilhueta };

const COM_PESSOA: PlanoDaSilhueta[] = ["aberto", "perto", "medio"];
const SEM_PESSOA: PlanoDaSilhueta[] = ["aberto", "medio"];

/**
 * Os planos de uma cena, em quadros desde o começo dela. `inicioNoVideo` é o
 * quadro em que a cena começa no vídeo (decide o ritmo). A 1ª cena (o gancho)
 * abre no médio: a pessoa grande sob o título.
 */
export function planosDaCena(cena: { indice: number; inicioNoVideo: number; duracao: number; temPessoa: boolean; fixo?: PlanoDaSilhueta }): PlanoNaCena[] {
  const { indice, inicioNoVideo, duracao, temPessoa } = cena;
  // O plano fixo da cena (09/12/2026, "plano" no roteiro): um só, sem cortes
  if (cena.fixo) return [{ de: 0, ate: Number.POSITIVE_INFINITY, tipo: cena.fixo }];
  const ordem = temPessoa ? COM_PESSOA : SEM_PESSOA;
  const primeiro = temPessoa ? (indice === 0 ? 2 : (indice * 2) % 3) : indice % 2;
  const cortes: number[] = [0];
  let agora = 0;
  for (;;) {
    const passo = inicioNoVideo + agora < RITMO_DOS_PLANOS.ateQuadro ? RITMO_DOS_PLANOS.comeco : RITMO_DOS_PLANOS.depois;
    const proximo = agora + passo;
    // O último plano tem pelo menos o mínimo (senão o corte fica um piscar)
    if (proximo > duracao - RITMO_DOS_PLANOS.minimo) break;
    cortes.push(proximo);
    agora = proximo;
  }
  return cortes.map((de, k) => ({
    de,
    ate: cortes[k + 1] ?? Number.POSITIVE_INFINITY,
    tipo: ordem[(primeiro + k) % ordem.length],
  }));
}

/** O plano no quadro `t` da cena e quanto dele já passou (0 a 1) */
export function planoNoQuadro(planos: PlanoNaCena[], t: number, duracao: number) {
  const atual = [...planos].reverse().find((p) => t >= p.de) ?? planos[0];
  const fim = Number.isFinite(atual.ate) ? atual.ate : duracao;
  return { tipo: atual.tipo, p: Math.min(1, Math.max(0, (t - atual.de) / Math.max(1, fim - atual.de))) };
}
