// As expressões que todo desenho de personagem sabe fazer (Boneco, Palito, Liso e os
// bonecos do Mundo 3D), e as palavras de emoção que a roteirista escreve e que o
// desenho não tem com esse nome. Sem React: a conferência (Node) usa também.

import { z } from "zod";

export const EXPRESSOES = ["neutra", "feliz", "radiante", "preocupada", "surpresa", "brava", "sem-graca", "medo", "aliviada"] as const;
export type Expressao = (typeof EXPRESSOES)[number];

/**
 * A palavra de emoção → a expressão do desenho que mais se parece. Em 09/12/2026 um
 * "triste" parou o render de um Mundo 3D, e a própria roteirista dizia "expressão
 * triste". O masculino também vale ("preocupado").
 */
const PARECIDAS: Record<string, Expressao> = {
  neutro: "neutra", seria: "neutra", serio: "neutra", calma: "neutra", calmo: "neutra", pensativa: "neutra", pensativo: "neutra",
  alegre: "feliz", contente: "feliz", sorrindo: "feliz", sorridente: "feliz", animada: "feliz", animado: "feliz",
  euforica: "radiante", euforico: "radiante", empolgada: "radiante", empolgado: "radiante", maravilhada: "radiante", maravilhado: "radiante",
  encantada: "radiante", encantado: "radiante",
  triste: "preocupada", tristeza: "preocupada", chorando: "preocupada", preocupado: "preocupada", ansiosa: "preocupada", ansioso: "preocupada",
  aflita: "preocupada", aflito: "preocupada", angustiada: "preocupada", angustiado: "preocupada", abatida: "preocupada", abatido: "preocupada",
  desanimada: "preocupada", desanimado: "preocupada", arrependida: "preocupada", arrependido: "preocupada", tensa: "preocupada", tenso: "preocupada",
  surpreso: "surpresa", espantada: "surpresa", espantado: "surpresa", chocada: "surpresa", chocado: "surpresa", admirada: "surpresa", admirado: "surpresa",
  bravo: "brava", irritada: "brava", irritado: "brava", zangada: "brava", zangado: "brava", raiva: "brava", "com-raiva": "brava",
  furiosa: "brava", furioso: "brava", indignada: "brava", indignado: "brava", revoltada: "brava", revoltado: "brava",
  envergonhada: "sem-graca", envergonhado: "sem-graca", timida: "sem-graca", timido: "sem-graca", constrangida: "sem-graca", constrangido: "sem-graca",
  culpada: "sem-graca", culpado: "sem-graca", "sem-jeito": "sem-graca",
  assustada: "medo", assustado: "medo", "com-medo": "medo", apavorada: "medo", apavorado: "medo", aterrorizada: "medo", aterrorizado: "medo",
  medrosa: "medo", medroso: "medo",
  aliviado: "aliviada", serena: "aliviada", sereno: "aliviada", tranquila: "aliviada", tranquilo: "aliviada", "em-paz": "aliviada",
};

const chave = (valor: string) =>
  valor
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-");

/** A expressão do roteiro como o desenho conhece ("Triste" → "preocupada"); undefined se não há parecida */
export function expressaoDoRoteiro(valor: string): Expressao | undefined {
  const k = chave(valor);
  return (EXPRESSOES as readonly string[]).includes(k) ? (k as Expressao) : PARECIDAS[k];
}

/** O campo expressao dos moldes: aceita as parecidas e entrega a do desenho */
export const expressaoSchema = z.preprocess((v) => (typeof v === "string" ? (expressaoDoRoteiro(v) ?? v) : v), z.enum(EXPRESSOES));
