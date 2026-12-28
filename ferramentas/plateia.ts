// A plateia do canal (28/12/2026): pessoas simuladas, em grupos separados (cada
// grupo é uma chamada da agente plateia-do-canal), votam em 2 ou 3 versões de
// título e começo do vídeo de hoje. Aqui só se soma: a melhor versão vira o
// vídeo. Tudo fica no Postaí; nada vai para as redes.

export type Versao = { versao: string; titulo: string; comeco?: string };
export type Voto = {
  clicaria?: boolean;
  ficaria?: boolean;
  curtiria?: boolean;
  comentario?: string;
};
export type Pessoa = {
  pessoa?: string;
  grupo?: string;
  votos?: Record<string, Voto>;
};

export type Resultado = {
  versoes: Array<
    Versao & {
      nota: number;
      cliques: number;
      ficaria: number;
      curtiria: number;
    }
  >;
  vencedora: Versao & { nota: number };
  pessoas: number;
  comentarios: string[];
};

// Nota de 0 a 10: 50% clique, 35% ficaria (até a metade), 15% curtiria. Quem não
// clicou conta como não nos três (pune a versão que ninguém abre).
export function somarPlateia(
  versoes: Versao[],
  pessoas: Pessoa[],
): Resultado | null {
  const validas = pessoas.filter((p) => p.votos && typeof p.votos === "object");
  if (versoes.length === 0 || validas.length === 0) return null;
  const n = validas.length;
  const contadas = versoes.map((v) => {
    let cliques = 0;
    let ficaria = 0;
    let curtiria = 0;
    for (const p of validas) {
      const voto = p.votos?.[v.versao];
      if (!voto?.clicaria) continue;
      cliques++;
      if (voto.ficaria) ficaria++;
      if (voto.curtiria) curtiria++;
    }
    const nota =
      Math.round(
        100 * ((0.5 * cliques + 0.35 * ficaria + 0.15 * curtiria) / n),
      ) / 10;
    return { ...v, nota, cliques, ficaria, curtiria };
  });
  const vencedora = [...contadas].sort((a, b) => b.nota - a.nota)[0];
  // Comentários da vencedora, um de cada grupo primeiro (para não ser só fã)
  const vistos = new Set<string>();
  const comentarios: string[] = [];
  for (const rodada of [true, false])
    for (const p of validas) {
      const texto = p.votos?.[vencedora.versao]?.comentario?.trim();
      if (!texto || texto === "—" || comentarios.includes(texto)) continue;
      const grupo = p.grupo ?? "";
      if (rodada && vistos.has(grupo)) continue;
      vistos.add(grupo);
      comentarios.push(
        `${p.pessoa ? `${p.pessoa}: ` : ""}${texto}`.slice(0, 200),
      );
      if (comentarios.length === 4) break;
    }
  return {
    versoes: contadas,
    vencedora,
    pessoas: n,
    comentarios: comentarios.slice(0, 4),
  };
}

/** Abaixo disto, todas as versões são fracas e o tema vai para o fim da pauta (uma vez só). */
export const NOTA_MINIMA = 2.5;

// A plateia acertou? (para a estrategista): cada vídeo que a plateia julgou,
// com o que de fato aconteceu no YouTube (FOI BEM / no meio / FOI FRACO, pela
// ordem dos vídeos do mesmo formato). Sem números do YouTube.
export type PlateiaGuardada = {
  titulo: string;
  nota: number;
  em: number;
  trocou?: boolean;
};
export type VideoReal = {
  titulo: string | null;
  duracaoSeg: number | null;
  visualizacoes: number | null;
};

const normalizar = (t: string) =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export function compararPlateia(
  plateias: PlateiaGuardada[],
  videos: VideoReal[],
): string[] {
  const reais = videos.filter(
    (v): v is { titulo: string; duracaoSeg: number; visualizacoes: number } =>
      !!v.titulo &&
      typeof v.duracaoSeg === "number" &&
      typeof v.visualizacoes === "number",
  );
  const linhas: string[] = [];
  for (const p of plateias) {
    if (p.trocou) continue;
    const alvo = normalizar(p.titulo);
    const achado = reais.find((v) => {
      const t = normalizar(v.titulo);
      return (
        t === alvo ||
        t.startsWith(alvo.slice(0, 25)) ||
        alvo.startsWith(t.slice(0, 25))
      );
    });
    if (!achado) continue;
    const mesmoFormato = reais
      .filter((v) => v.duracaoSeg > 180 === achado.duracaoSeg > 180)
      .sort((a, b) => b.visualizacoes - a.visualizacoes);
    const pos = mesmoFormato.indexOf(achado);
    const terco = Math.max(1, Math.floor(mesmoFormato.length / 3));
    const real =
      pos < terco
        ? "FOI BEM"
        : pos >= mesmoFormato.length - terco
          ? "FOI FRACO"
          : "no meio";
    linhas.push(
      `- "${achado.titulo}": a plateia deu ${p.nota.toFixed(1)} de 10 → no YouTube: ${real}`,
    );
  }
  return linhas;
}
