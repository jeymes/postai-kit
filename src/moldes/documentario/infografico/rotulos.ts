// Infográfico: a letra dos rótulos dos gráficos (escala, barras, comparação), para caberem na
// vaga deles sem bater na linha da fonte nem nos vizinhos. Antes a letra era fixa e um rótulo
// de 40 letras quebrava em 3 linhas: passava da linha da fonte (cenas 25 e 51, crítica de
// 07/12/2026). Sem React (o render e os testes usam).
// Testes: node --test src/moldes/documentario/infografico/rotulos.test.ts

/**
 * A largura média de uma letra da Inter (a do infográfico), em fração do tamanho, por cima
 * para sobrar folga: medida nos renders de 08/12/2026, 0,48 a 0,49 no peso 500 e 0,52 no 700
 */
export const LETRA_MEDIA = 0.53;

/**
 * Em quantas linhas o texto quebra na largura, com a letra dada (nas palavras, como o
 * navegador). Uma palavra mais larga que a linha não quebra: vaza para o lado (Infinity).
 */
export function linhasDoRotulo(texto: string, largura: number, letra: number, porLetra = LETRA_MEDIA): number {
  const cabe = Math.floor(largura / (letra * porLetra));
  let linhas = 0;
  let atual = 0;
  for (const palavra of texto.trim().split(/\s+/).filter(Boolean)) {
    if (palavra.length > cabe) return Infinity;
    if (linhas === 0 || atual + 1 + palavra.length > cabe) {
      linhas++;
      atual = palavra.length;
    } else atual += 1 + palavra.length;
  }
  return Math.max(1, linhas);
}

export interface OpcoesDaLetra {
  /** A letra de sempre (a maior) e a menor aceitável */
  maior: number;
  menor: number;
  /** A altura livre para o rótulo (px) e a altura da linha (fração da letra) */
  altura: number;
  entreLinhas: number;
  /** Quantas linhas, no máximo, antes de aceitar mais com a letra menor (padrão: 2) */
  linhas?: number;
  porLetra?: number;
}

/**
 * A maior letra (de `maior` para baixo) em que todos os rótulos cabem, cada um na sua largura,
 * em até `linhas` linhas e sem passar da `altura`. Se nem com a `menor` couberem nessas
 * linhas, aceita mais linhas (a altura continua valendo). Se nada couber, a `menor`.
 * A letra é a mesma para todos: o gráfico fica igual de um lado e do outro.
 */
export function letraDosRotulos(rotulos: ReadonlyArray<{ texto: string; largura: number }>, o: OpcoesDaLetra): number {
  const cabe = (letra: number, maxLinhas: number) =>
    rotulos.every(({ texto, largura }) => {
      const n = linhasDoRotulo(texto, largura, letra, o.porLetra);
      return n <= maxLinhas && n * letra * o.entreLinhas <= o.altura;
    });
  for (const maxLinhas of [o.linhas ?? 2, Infinity]) for (let letra = Math.floor(o.maior); letra >= o.menor; letra--) if (cabe(letra, maxLinhas)) return letra;
  return o.menor;
}

/** Onde a linha da fonte começa (Infografico.tsx): os rótulos acabam antes dela, com folga */
export const TOPO_DA_FONTE = 826;
export const ANTES_DA_FONTE = TOPO_DA_FONTE - 8;
