// As páginas da legenda (sem React: o teste e a conferência usam direto).

export type Legenda = {
  texto: string;
  inicioMs: number;
  fimMs: number;
  /** Começa uma página nova aqui (a primeira palavra de cada cena): nunca junta falas de cenas diferentes */
  nova?: boolean;
  /** A frase termina nesta palavra (o ponto final sai do texto, mas a página fecha aqui) */
  fimDeFrase?: boolean;
};

type Pagina = { startMs: number; tokens: Array<{ text: string; fromMs: number; toMs: number; fimDeFrase?: boolean }> };

/**
 * Junta as palavras em páginas de uma linha só: palavras próximas no tempo (até
 * 1,1 s do começo da página), sem passar de `maxLetras` e sem misturar cenas.
 * Se a última página ficaria com uma palavra sozinha, ela passa para a anterior
 * (quando cabe) para não sobrar "painel" sozinho na tela.
 */
export function paginar(legendas: Legenda[], maxLetras: number, juntarMs = 1100): Pagina[] {
  const paginas: Pagina[] = [];
  const letras = (p: Pagina) => p.tokens.reduce((soma, t) => soma + t.text.length, 0) + Math.max(0, p.tokens.length - 1);
  for (const l of legendas) {
    const texto = l.texto.trim();
    if (!texto) continue;
    const atual = paginas[paginas.length - 1];
    const token = { text: texto, fromMs: l.inicioMs, toMs: l.fimMs, ...(l.fimDeFrase ? { fimDeFrase: true } : {}) };
    // Fim de frase (. ! ? …, ou a marca do narrar quando o ponto saiu do texto) fecha a página
    const ultimaDaPagina = atual?.tokens[atual.tokens.length - 1];
    const fimDeFrase = ultimaDaPagina ? ultimaDaPagina.fimDeFrase === true || /[.!?…]["”')]*$/.test(ultimaDaPagina.text) : false;
    if (!atual || l.nova || fimDeFrase || l.inicioMs - atual.startMs > juntarMs || letras(atual) + 1 + texto.length > maxLetras) {
      paginas.push({ startMs: l.inicioMs, tokens: [token] });
    } else {
      atual.tokens.push(token);
    }
  }
  // Nada de palavra sozinha numa página quando a anterior (da mesma fala e perto no tempo) pode dividir melhor
  for (let i = 1; i < paginas.length; i++) {
    const antes = paginas[i - 1];
    const agora = paginas[i];
    const mesmaFala = agora.startMs - antes.tokens[antes.tokens.length - 1].toMs < 400;
    const cabe = antes.tokens[antes.tokens.length - 1].text.length + 1 + agora.tokens[0].text.length <= maxLetras;
    const ultimaDeAntes = antes.tokens[antes.tokens.length - 1];
    const acabouFrase = ultimaDeAntes.fimDeFrase === true || /[.!?…]["”')]*$/.test(ultimaDeAntes.text);
    if (agora.tokens.length === 1 && antes.tokens.length >= 3 && mesmaFala && cabe && !acabouFrase) {
      const passa = antes.tokens.pop()!;
      agora.tokens.unshift(passa);
      agora.startMs = passa.fromMs;
    }
  }
  // Palavrinha (até 2 letras: o, a, e, de, um...) nunca fica pendurada no fim da
  // página: passa para a seguinte, se for a mesma fala e couber
  for (let i = 0; i < paginas.length - 1; i++) {
    const pagina = paginas[i];
    const seguinte = paginas[i + 1];
    const ultima = pagina.tokens[pagina.tokens.length - 1];
    const curta = ultima.text.replace(/[^\p{L}]/gu, "").length <= 2 && !/[.!?…,;:]$/.test(ultima.text) && !ultima.fimDeFrase;
    const mesmaFala = seguinte.startMs - ultima.toMs < 400;
    const cabe = letras(seguinte) + 1 + ultima.text.length <= maxLetras;
    if (curta && pagina.tokens.length >= 2 && mesmaFala && cabe) {
      pagina.tokens.pop();
      seguinte.tokens.unshift(ultima);
      seguinte.startMs = ultima.fromMs;
    }
  }
  return paginas;
}

/** Palavras que começam a menos disto uma da outra saíram "no mesmo instante" do Whisper */
const COLADA_MS = 90;
/** O mínimo que cada palavra fica marcada na legenda */
const MINIMO_MS = 160;
/** O tempo que uma palavra costuma levar na voz (curtas ~0,2 s, longas ~0,5 s), como o estimarPalavras */
const tempoTipico = (texto: string) => 110 + 55 * texto.replace(/[^\p{L}\p{N}]/gu, "").length;

/**
 * Dá tempo às palavras que o Whisper devolve coladas (30/11/2026, anotação da
 * crítica): número por extenso ("cento e noventa", "mil novecentos e oitenta")
 * volta com várias palavras no mesmo instante e uns 50 ms cada; a palavra
 * piscava e a legenda mostrava a frase de uma vez. As palavras coladas são
 * espalhadas pelo tempo que vai até a próxima palavra (nunca passa dela nem do
 * fim da fala), pelo tamanho de cada uma e com um mínimo; se não cabe, a
 * palavra de antes (que tinha tempo de sobra) divide o dela. Palavras com tempo
 * bom não mudam. Não mexe na ordem nem nos outros campos.
 */
export function espalharPalavras<T extends { texto: string; inicioMs: number; fimMs: number; nova?: boolean }>(legendas: T[], fimDaFalaMs?: number): T[] {
  const n = legendas.length;
  if (n < 2) return legendas;
  const ini = legendas.map((l) => l.inicioMs);
  const fim = legendas.map((l) => l.fimMs);
  const colada = (k: number) => !legendas[k + 1].nova && ini[k + 1] - ini[k] < COLADA_MS;
  let mudou = false;
  let i = 0;
  while (i < n) {
    let b = i;
    while (b + 1 < n && colada(b)) b++;
    if (b === i) {
      i++;
      continue;
    }
    const a = i;
    const pesos = legendas.slice(a, b + 1).map((l) => tempoTipico(l.texto));
    const somaDosPesos = pesos.reduce((x, y) => x + y, 0);
    const proxima = b + 1 < n && !legendas[b + 1].nova ? ini[b + 1] : undefined;
    const pedido = Math.max(Math.max(...fim.slice(a, b + 1)), ini[a] + somaDosPesos);
    const fimDoTrecho =
      proxima !== undefined
        ? Math.min(proxima, pedido)
        : fimDaFalaMs !== undefined
          ? Math.max(Math.max(...fim.slice(a, b + 1)), Math.min(fimDaFalaMs, pedido))
          : pedido;
    let comeco = ini[a];
    // Sem espaço para todas (a palavra seguinte vem logo): a de antes, se tinha tempo de
    // sobra, cede só o que falta (o trecho começa mais cedo, nunca antes do mínimo dela)
    if (fimDoTrecho - comeco < (b - a + 1) * MINIMO_MS && a > 0 && !legendas[a].nova) {
      comeco = Math.min(comeco, Math.max(ini[a - 1] + MINIMO_MS, fimDoTrecho - somaDosPesos));
      fim[a - 1] = Math.min(fim[a - 1], comeco);
    }
    const total = Math.max(0, fimDoTrecho - comeco);
    const quantas = b - a + 1;
    const base = Math.min(MINIMO_MS, total / quantas);
    const sobra = total - base * quantas;
    let t = comeco;
    for (let k = a; k <= b; k++) {
      const parte = base + (sobra * pesos[k - a]) / somaDosPesos;
      ini[k] = Math.round(t);
      t += parte;
      fim[k] = Math.round(t);
    }
    mudou = true;
    i = b + 1;
  }
  // Duração mínima de cada palavra, sem passar do começo da próxima
  for (let k = 0; k < n; k++) {
    const limite = k + 1 < n && !legendas[k + 1].nova ? ini[k + 1] : (fimDaFalaMs ?? Infinity);
    const minimo = Math.min(ini[k] + MINIMO_MS, Math.max(limite, fim[k]));
    if (fim[k] < minimo) {
      fim[k] = Math.round(minimo);
      mudou = true;
    }
  }
  if (!mudou) return legendas;
  return legendas.map((l, k) => ({ ...l, inicioMs: ini[k], fimMs: fim[k] }));
}
