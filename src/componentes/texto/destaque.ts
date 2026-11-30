// Quais palavras do título saem na cor de destaque (sem React: o teste usa direto).
//
// 30/11/2026: a capa não coloria "1ª cidade" (o "ª" saía da comparação de um lado
// só) e o título "Não apareceu mais" saía todo branco (o Mundo3D comparava cada
// palavra com o destaque inteiro, de várias palavras). Agora os dois lados passam
// pela mesma limpeza (sem acento, sem pontuação, sem caixa; ª e º viram a e o) e o
// destaque de várias palavras é procurado em sequência no título.

/** A palavra limpa para comparar: "Não!" → "nao", "1ª" → "1a", "R$" → "r", "5.400" → "5400" */
export function limparPalavra(palavra: string): string {
  return palavra
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

/**
 * Para cada palavra do título (já separada por espaço), se ela sai em destaque.
 * O destaque é procurado inteiro e em sequência; se não estiver assim no título
 * (ex.: o roteiro mudou uma palavra), cada palavra dele com 3 letras ou mais (ou
 * com número) que aparecer no título é marcada sozinha.
 */
export function marcarDestaque(palavras: string[], destaque?: string): boolean[] {
  const marcadas = palavras.map(() => false);
  const alvo = (destaque ?? "").split(/\s+/).map(limparPalavra).filter(Boolean);
  if (!alvo.length) return marcadas;
  const limpas = palavras.map(limparPalavra);
  // As palavras do título que só têm pontuação ("—", "|") não contam na sequência
  const contam = limpas.map((p, i) => (p ? i : -1)).filter((i) => i >= 0);
  for (let k = 0; k + alvo.length <= contam.length; k++) {
    if (alvo.every((a, j) => limpas[contam[k + j]] === a)) {
      for (let i = contam[k]; i <= contam[k + alvo.length - 1]; i++) marcadas[i] = true;
      return marcadas;
    }
  }
  const soltas = new Set(alvo.filter((a) => a.length >= 3 || /\p{N}/u.test(a)));
  limpas.forEach((p, i) => {
    if (p && soltas.has(p)) marcadas[i] = true;
  });
  return marcadas;
}

/**
 * Dois textos dizem a mesma coisa (sem acento, pontuação, emoji e caixa)? 30/11/2026:
 * a chamada e o botão do fim saíam com o mesmo texto, um embaixo do outro; quando
 * são iguais, o cartão mostra só um.
 */
export function mesmoTexto(a?: string, b?: string): boolean {
  const limpo = (t?: string) => (t ?? "").split(/\s+/).map(limparPalavra).filter(Boolean).join(" ");
  const x = limpo(a);
  return x !== "" && x === limpo(b);
}
