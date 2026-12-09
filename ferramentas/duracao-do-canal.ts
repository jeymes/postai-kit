// O alvo de duração do vídeo longo (Canal dark) e o aviso quando o vídeo passa
// dele. Usado pelo conferir e pela prévia (renderizar --previa), antes do render.
import { existsSync, readFileSync } from "node:fs";

/** Os minutos do canal, do canal-postai.md ("Uns N minutos de fala"), ou null sem o arquivo */
export function minutosDoCanal(outros: string[] = []): number | null {
  const md = ["canais/dark/canal-postai.md", ...outros.filter((a) => a.endsWith(".md"))].find(existsSync);
  if (!md) return null;
  const achado = /Uns (\d+) minutos/.exec(readFileSync(md, "utf8"))?.[1];
  return achado ? Number(achado) : null;
}

const minSeg = (seg: number) => `${Math.floor(seg / 60)} min ${String(Math.round(seg % 60)).padStart(2, "0")} s`;

/**
 * Aviso quando o vídeo (com os respiros entre as cenas e o cartão final) passa de
 * 120% do alvo do canal (26/11/2026: o vídeo saía uns 70 s mais longo que a soma
 * das falas, e ninguém avisava antes do render). Null quando está dentro.
 */
export function avisoDeDuracao(segundosDoVideo: number, segundosDeFala: number, minutos: number): string | null {
  const alvo = minutos * 60;
  if (segundosDoVideo <= alvo * 1.2) return null;
  return (
    `o vídeo sai com ${minSeg(segundosDoVideo)} (${Math.round((segundosDoVideo / alvo) * 100)}% dos ${minutos} min do canal; ` +
    `as falas somam ${minSeg(segundosDeFala)}, o resto são os respiros entre as cenas e o cartão final). ` +
    `Passa de 120%: corte ou junte cenas antes do render`
  );
}

/**
 * Quanto cortar quando o vídeo passa de 130% do alvo do canal (07/12/2026: com só o
 * aviso de 120%, um vídeo saiu com 137% dos 8 min): para ficar em uns 115%, em segundos,
 * em palavras (no ritmo da voz deste roteiro) e em cenas (a duração média de uma cena,
 * com o respiro). Null até 130%.
 */
export function corteDaDuracao(o: { segundosDoVideo: number; segundosDeFala: number; palavras: number; cenas: number; minutos: number }): string | null {
  const alvo = o.minutos * 60;
  if (o.segundosDoVideo <= alvo * 1.3) return null;
  const cortar = o.segundosDoVideo - alvo * 1.15;
  const porPalavra = o.segundosDeFala / Math.max(1, o.palavras);
  const porCena = o.segundosDoVideo / Math.max(1, o.cenas);
  const palavras = Math.round(cortar / porPalavra / 10) * 10;
  return (
    `o vídeo sai com ${minSeg(o.segundosDoVideo)} (${Math.round((o.segundosDoVideo / alvo) * 100)}% dos ${o.minutos} min do canal; ` +
    `as falas somam ${minSeg(o.segundosDeFala)}, mais uns 0,7 s de respiro em cada uma das ${o.cenas} cenas e o cartão final). ` +
    `Passa de 130%: corte uns ${Math.round(cortar)} s antes do render (umas ${palavras} palavras, ou umas ${Math.ceil(cortar / porCena)} cenas inteiras)`
  );
}

