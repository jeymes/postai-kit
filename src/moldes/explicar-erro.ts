// O erro do schema (Zod) em linhas curtas, com o campo e o valor que veio ANTES
// da lista do que vale: a Saúde do kit guarda só o fim da mensagem e, com a
// lista inteira das poses (12 valores), o campo e o valor errado ficavam de
// fora (02/12 e 05/12/2026). Usado pelo src/Root.tsx (no Remotion) e pelo
// ferramentas/validar-roteiro.mts (antes da prévia, do render e no conferir).
export type Problema = { path: PropertyKey[]; message: string; code?: string; values?: unknown[]; maximum?: unknown; origin?: string; expected?: unknown };
export type Resultado<T> = { success: true; data: T } | { success: false; error: { issues: Problema[] } };

/** O valor que veio no JSON, no caminho do problema. */
export const valorEm = (dados: unknown, caminho: PropertyKey[]) =>
  caminho.reduce<unknown>((atual, chave) => (atual && typeof atual === "object" ? (atual as Record<PropertyKey, unknown>)[chave] : undefined), dados);

const curto = (valor: unknown) => {
  const texto = JSON.stringify(valor) ?? String(valor);
  return texto.length > 60 ? `${texto.slice(0, 57)}...` : texto;
};

const TIPOS: Record<string, string> = { number: "número", string: "texto", boolean: "true ou false", array: "lista", object: "objeto { }" };

/** O problema em uma linha curta: campo, valor que veio e o que vale. */
export const explicar = (p: Problema, dados: unknown) => {
  const campo = p.path.map(String).join(".") || "(raiz)";
  const veio = valorEm(dados, p.path);
  if (p.code === "invalid_value" && Array.isArray(p.values)) return `${campo}: veio ${curto(veio)}; vale só ${p.values.map(String).join(", ")}`;
  if (p.code === "too_big" && (p.origin === "string" || p.origin === "array")) {
    const tamanho = typeof veio === "string" || Array.isArray(veio) ? veio.length : "?";
    return `${campo}: até ${String(p.maximum)} ${p.origin === "string" ? "letras" : "itens"}, veio ${tamanho} (${curto(veio)})`;
  }
  if (p.code === "invalid_type") {
    const esperado = TIPOS[String(p.expected)] ?? String(p.expected);
    return veio === undefined ? `${campo}: está faltando (tem de ser ${esperado})` : `${campo}: tem de ser ${esperado}, veio ${curto(veio)}`;
  }
  return `${campo}: ${p.message}${veio === undefined ? "" : ` (veio ${curto(veio)})`}`;
};
