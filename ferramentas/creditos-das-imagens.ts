// A linha de créditos das imagens no texto do post do Canal dark, montada pelas
// fontes de verdade (30/11/2026): antes a roteirista escrevia sempre "Imagens:
// obras em domínio público (Wikimedia Commons e Openverse)", mesmo num vídeo com
// imagem de IA e do Pixabay. O buscar-fotos e o buscar-videos anotam a fonte de
// cada arquivo no CREDITOS.md da pasta (| arquivo | fonte | original | id | crédito |).
// Sem nada de runtime: o renderizar usa, e o teste também.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export type Fonte = { arquivo: string; fonte: string; original: string; credito?: string };

/** Os arquivos de fotos/ e videos/ que a peça usa (as cenas e a capa) */
export function arquivosDaPeca(peca: unknown): string[] {
  const achados = new Set<string>();
  const juntar = (v: unknown) => {
    if (typeof v === "string" && /^(fotos|videos)\/.+\.[a-z0-9]{2,5}$/i.test(v)) achados.add(v);
    else if (Array.isArray(v)) v.forEach(juntar);
    else if (v && typeof v === "object") Object.values(v).forEach(juntar);
  };
  juntar(peca);
  return [...achados];
}

/** A fonte de cada arquivo usado, pelo CREDITOS.md da pasta dele (os sem anotação ficam de fora) */
export function fontesDosArquivos(arquivos: string[], publico = "public"): Fonte[] {
  const lidos = new Map<string, string[]>();
  const fontes: Fonte[] = [];
  for (const arquivo of arquivos) {
    const partes = arquivo.split("/");
    const nome = partes.pop() as string;
    const caminho = join(publico, ...partes, "CREDITOS.md");
    if (!lidos.has(caminho)) lidos.set(caminho, existsSync(caminho) ? readFileSync(caminho, "utf8").split("\n") : []);
    for (const linha of lidos.get(caminho) ?? []) {
      const colunas = linha.split("|").map((c) => c.trim());
      if (colunas[1] !== nome) continue;
      fontes.push({ arquivo, fonte: colunas[2] ?? "", original: colunas[3] ?? "", ...(colunas[5] ? { credito: colunas[5] } : {}) });
      break;
    }
  }
  return fontes;
}

type Grupo = "dominio" | "pixabay" | "unsplash" | "ia";

/** O acervo de cada fonte do buscar-fotos (a do banco do Postaí sai pelo endereço do original) */
function acervo(f: Fonte): { grupo: Grupo; nome: string } {
  const fonte = f.fonte.toLowerCase();
  if (fonte === "ia" || fonte === "banco-ia") return { grupo: "ia", nome: "IA" };
  if (fonte === "pixabay") return { grupo: "pixabay", nome: "Pixabay" };
  if (fonte === "unsplash") return { grupo: "unsplash", nome: "Unsplash" };
  const pelo = fonte === "banco" ? f.original.toLowerCase() : fonte;
  if (/wikimedia|commons/.test(pelo)) return { grupo: "dominio", nome: "Wikimedia Commons" };
  if (/artic/.test(pelo)) return { grupo: "dominio", nome: "Art Institute of Chicago" };
  if (/cleveland/.test(pelo)) return { grupo: "dominio", nome: "Cleveland Museum of Art" };
  if (/\bmet\b|metmuseum/.test(pelo)) return { grupo: "dominio", nome: "The Met" };
  if (/smithsonian|si\.edu/.test(pelo)) return { grupo: "dominio", nome: "Smithsonian" };
  if (/pixabay/.test(pelo)) return { grupo: "pixabay", nome: "Pixabay" };
  if (/unsplash/.test(pelo)) return { grupo: "unsplash", nome: "Unsplash" };
  // As outras do Openverse (Flickr, StockSnap...): CC0 ou domínio público pelo Openverse
  return { grupo: "dominio", nome: "Openverse" };
}

const TEXTOS = {
  pt: { rotulo: "Imagens", dominio: "obras em domínio público", ia: "ilustrações geradas com IA", e: "e" },
  en: { rotulo: "Images", dominio: "public domain works", ia: "AI-generated illustrations", e: "and" },
  es: { rotulo: "Imágenes", dominio: "obras de dominio público", ia: "ilustraciones generadas con IA", e: "y" },
  it: { rotulo: "Immagini", dominio: "opere di pubblico dominio", ia: "illustrazioni generate con l'IA", e: "e" },
  fr: { rotulo: "Images", dominio: "œuvres du domaine public", ia: "illustrations générées par IA", e: "et" },
  de: { rotulo: "Bilder", dominio: "gemeinfreie Werke", ia: "KI-generierte Illustrationen", e: "und" },
} as const;

const emLista = (itens: string[], e: string) => (itens.length <= 1 ? itens.join("") : `${itens.slice(0, -1).join(", ")} ${e} ${itens[itens.length - 1]}`);

/** "Imagens: obras em domínio público (Wikimedia Commons e The Met), Pixabay e ilustrações geradas com IA." (null sem fonte conhecida) */
export function linhaDeCreditos(fontes: Fonte[], idioma = "pt"): string | null {
  if (!fontes.length) return null;
  const t = TEXTOS[(idioma in TEXTOS ? idioma : "pt") as keyof typeof TEXTOS];
  const porGrupo = new Map<Grupo, Set<string>>();
  const creditosDoUnsplash = new Set<string>();
  for (const f of fontes) {
    const { grupo, nome } = acervo(f);
    porGrupo.set(grupo, (porGrupo.get(grupo) ?? new Set()).add(nome));
    if (grupo === "unsplash" && f.credito) creditosDoUnsplash.add(f.credito);
  }
  const partes: string[] = [];
  const dominio = porGrupo.get("dominio");
  if (dominio) partes.push(`${t.dominio} (${emLista([...dominio], t.e)})`);
  if (porGrupo.has("pixabay")) partes.push("Pixabay");
  // O Unsplash exige o crédito de cada foto (o buscar-fotos anota: "Foto de X no Unsplash")
  if (porGrupo.has("unsplash")) partes.push(creditosDoUnsplash.size ? emLista([...creditosDoUnsplash], t.e) : "Unsplash");
  if (porGrupo.has("ia")) partes.push(t.ia);
  return `${t.rotulo}: ${emLista(partes, t.e)}.`;
}

/** Troca a linha "Imagens: ..." da legenda pela montada (ou põe no fim, se não houver) */
export function comCreditos(legenda: string, linha: string | null): string {
  if (!linha) return legenda;
  const padrao = /^[ \t]*(Imagens|Images|Imágenes|Immagini|Bilder)\s*:.*$/im;
  return padrao.test(legenda) ? legenda.replace(padrao, linha) : `${legenda.trimEnd()}\n\n${linha}`;
}
