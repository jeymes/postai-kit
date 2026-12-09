// Por que as opções de uma imagem não baixaram, numa linha curta para o erro do
// buscar-fotos (09/12/2026: "nenhuma opção baixou" chegava à Saúde do kit sem o
// porquê, e não dava para saber se era um acervo bloqueando, a rede ou o arquivo).

/**
 * Junta os motivos por acervo e resposta: "Não baixou https://upload.wikimedia.org/... (429)"
 * três vezes vira "upload.wikimedia.org 429 ×3". O que não tem endereço (ex.: "fetch failed")
 * entra como veio, curto.
 */
export function resumoDosMotivos(motivos: string[]): string {
  const contagem = new Map<string, number>();
  for (const motivo of motivos) {
    const site = motivo.match(/https?:\/\/([^/\s?#]+)/)?.[1];
    const resposta = motivo.match(/\((\d{3})\)\s*$/)?.[1];
    const chave = site
      ? `${site} ${resposta ?? (/página/.test(motivo) ? "mandou página" : /converteu/i.test(motivo) ? "não converteu" : "falhou")}`
      : motivo.replace(/\s+/g, " ").trim().slice(0, 60) || "sem motivo";
    contagem.set(chave, (contagem.get(chave) ?? 0) + 1);
  }
  return [...contagem].map(([chave, vezes]) => (vezes > 1 ? `${chave} ×${vezes}` : chave)).join("; ");
}
