// Monta o HTML do ebook inteiro a partir do Markdown já lido e da marca: capa,
// folha de rosto, créditos, sumário, seções, aberturas dos capítulos, despedida e
// quarta capa. Cada "parte" é uma <section class="parte" data-parte="N">, e é por
// ela que o ebook.mts conta as páginas para pôr os números no sumário.
import QRCode from "qrcode";
import { pathToFileURL } from "node:url";
import { montarCss, type PaginaDeCapitulo } from "./estilo.ts";
import { ASPAS, BRILHO, ICONES } from "./icones.ts";
import { emLinha, escapar, type Bloco, type Documento, type Secao } from "./markdown.ts";
import { rgba, type Paleta } from "./paleta.ts";

export type Marca = {
  canal: string;
  cores: string[];
  logo?: string;
  capa?: string;
  imagens?: string[];
  youtube?: string;
};

const NUMEROS = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "catorze", "quinze"];
const dois = (n: number) => String(n).padStart(2, "0");
const url = (caminho: string) => pathToFileURL(caminho).href;
const semTags = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");

/** Corta um título longo na palavra, para caber no cabeçalho da página. */
export function tituloCurto(titulo: string, max = 44): string {
  const limpo = titulo.replace(/\s*\(.*?\)\s*/g, " ").replace(/\s+/g, " ").trim();
  const base = limpo.length <= max ? limpo : limpo.split(":")[0].trim();
  if (base.length <= max) return base;
  const corte = base.slice(0, max).replace(/\s+\S*$/, "");
  return `${corte}…`;
}

/** Desenho abstrato nas cores da marca, para quando não houver imagem. */
function arte(p: Paleta, semente: number, proporcao = 1.4): string {
  const w = 600;
  const h = Math.round(w * proporcao);
  const r = (n: number) => {
    const x = Math.sin(semente * 97.13 + n * 13.7) * 43758.5453;
    return x - Math.floor(x);
  };
  const id = `a${semente}`;
  const cx = 160 + r(1) * 280;
  const cy = h * (0.3 + r(2) * 0.3);
  const aneis = Array.from({ length: 7 }, (_, i) => `<circle cx="${cx}" cy="${cy}" r="${60 + i * 46}" fill="none" stroke="#fff" stroke-opacity="${0.16 - i * 0.018}" stroke-width="1.2"/>`).join("");
  return `<svg class="arte" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <linearGradient id="${id}f" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.tinta2}"/><stop offset="1" stop-color="${p.tinta}"/></linearGradient>
    <radialGradient id="${id}a"><stop offset="0" stop-color="${p.principal.cor}" stop-opacity=".95"/><stop offset="1" stop-color="${p.principal.cor}" stop-opacity="0"/></radialGradient>
    <radialGradient id="${id}b"><stop offset="0" stop-color="${p.extra.cor}" stop-opacity=".8"/><stop offset="1" stop-color="${p.extra.cor}" stop-opacity="0"/></radialGradient>
    <radialGradient id="${id}c"><stop offset="0" stop-color="${p.destaque.cor}" stop-opacity=".9"/><stop offset="1" stop-color="${p.destaque.cor}" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#${id}f)"/>
  <circle cx="${cx}" cy="${cy}" r="${260 + r(3) * 60}" fill="url(#${id}a)"/>
  <circle cx="${w - cx * 0.6}" cy="${cy + 170 + r(4) * 80}" r="${200 + r(5) * 60}" fill="url(#${id}b)"/>
  <circle cx="${cx + 40}" cy="${cy - 40}" r="${70 + r(6) * 30}" fill="url(#${id}c)"/>
  ${aneis}
  <circle cx="${cx}" cy="${cy}" r="9" fill="${p.destaque.cor}"/>
</svg>`;
}

function imagemOuArte(caminho: string | undefined, p: Paleta, semente: number, proporcao = 1.4): string {
  return caminho ? `<img class="foto" src="${escapar(url(caminho))}" alt="">` : arte(p, semente, proporcao);
}

function logo(marca: Marca): string {
  return marca.logo ? `<span class="logo"><img src="${escapar(url(marca.logo))}" alt=""></span>` : "";
}

// ---------- Blocos ----------

type Contexto = { capitulo: number; h2: number; primeiroParagrafo: boolean; resolverImagem: (src: string) => string };

function blocosHtml(blocos: Bloco[], ctx: Contexto): string {
  return blocos.map((b) => blocoHtml(b, ctx)).join("\n");
}

const ROTULOS_DAS_CAIXAS: Record<string, string> = {
  pratica: "Na prática",
  dica: "Dica",
  erro: "Erro comum",
  exercicio: "Exercício",
  resumo: "Em resumo",
  nota: "Nota",
};

function blocoHtml(b: Bloco, ctx: Contexto): string {
  switch (b.t) {
    case "p": {
      const classe = ctx.primeiroParagrafo ? ' class="abre"' : "";
      ctx.primeiroParagrafo = false;
      return `<p${classe}>${b.html}</p>`;
    }
    case "h2": {
      ctx.h2 += 1;
      const num = ctx.capitulo > 0 ? `<span class="num">${ctx.capitulo}.${ctx.h2}</span>` : "";
      return `<h2>${num}${b.html}</h2>`;
    }
    case "h3":
      return `<h3>${b.html}</h3>`;
    case "ul":
      return `<ul>${b.itens.map((i) => `<li>${i}</li>`).join("")}</ul>`;
    case "ol":
      return `<ol style="--inicio: ${b.inicio - 1}">${b.itens.map((i) => `<li>${i}</li>`).join("")}</ol>`;
    case "check":
      return `<ul class="check">${b.itens.map((i) => `<li${i.feito ? ' class="feito"' : ""}>${i.html}</li>`).join("")}</ul>`;
    case "quote":
      return `<blockquote class="simples">${b.html}</blockquote>`;
    case "hr":
      return `<div class="enfeite" aria-hidden="true"><i></i><i></i><i></i></div>`;
    case "quebra":
      return `<div class="quebra"></div>`;
    case "img":
      return `<figure class="foto"><img src="${escapar(url(ctx.resolverImagem(b.src)))}" alt="">${b.legenda ? `<figcaption>${b.legenda}</figcaption>` : ""}</figure>`;
    case "tabela": {
      const al = (k: number) => (b.alinhar[k] && b.alinhar[k] !== "esq" ? ` class="${b.alinhar[k]}"` : "");
      return `<div class="tabela medir"><table><thead><tr>${b.cabecalho.map((c, k) => `<th${al(k)}>${c}</th>`).join("")}</tr></thead><tbody>${b.linhas
        .map((l) => `<tr>${l.map((c, k) => `<td${al(k)}>${c}</td>`).join("")}</tr>`)
        .join("")}</tbody></table></div>`;
    }
    case "teste":
      return testeHtml(b, ctx);
    case "plano":
      return planoHtml(b, ctx);
    case "caixa":
      return caixaHtml(b, ctx);
  }
}

function caixaHtml(b: Extract<Bloco, { t: "caixa" }>, ctx: Contexto): string {
  const dentro = (blocos: Bloco[]) => blocosHtml(blocos, { ...ctx, primeiroParagrafo: false });
  if (b.tipo === "citacao") {
    const autor = b.opcoes.autor ?? b.opcoes.fonte ?? (b.titulo ? semTags(b.titulo) : "");
    return `<figure class="citacao"><div class="aspas">${ASPAS}</div><blockquote>${dentro(b.blocos)}</blockquote>${autor ? `<figcaption class="rotulo">${emLinha(autor)}</figcaption>` : ""}</figure>`;
  }
  if (b.tipo === "numero") {
    const valor = b.opcoes.valor ?? b.titulo;
    return `<div class="numero"><div class="numero-valor">${valor}</div><div class="numero-txt">${b.opcoes.rotulo ? `<div class="rotulo">${emLinha(b.opcoes.rotulo)}</div>` : ""}${dentro(b.blocos)}</div></div>`;
  }
  if (b.tipo === "passos") {
    const passos: string[] = [];
    const outros: Bloco[] = [];
    for (const bloco of b.blocos) {
      if (bloco.t === "ol" || bloco.t === "ul") passos.push(...bloco.itens);
      else outros.push(bloco);
    }
    return `<div class="passos">${b.titulo ? `<div class="passos-titulo rotulo">${b.titulo}</div>` : ""}${dentro(outros)}${passos
      .map((html, k) => `<div class="passo"><span class="passo-n">${k + 1}</span><div>${html}</div></div>`)
      .join("")}</div>`;
  }
  const rotulo = b.opcoes.rotulo ? emLinha(b.opcoes.rotulo) : ROTULOS_DAS_CAIXAS[b.tipo];
  const icone = ICONES[b.tipo as keyof typeof ICONES] ?? ICONES.nota;
  const linhas = b.tipo === "exercicio" ? Math.max(0, Math.min(20, Number(b.opcoes.linhas ?? 4))) : 0;
  return `<div class="caixa ${b.tipo} medir"><div class="caixa-topo"><span class="ic">${icone}</span><div><div class="rotulo">${rotulo}</div>${
    b.titulo ? `<h4>${b.titulo}</h4>` : ""
  }</div></div>${dentro(b.blocos)}${linhas ? `<div class="linhas">${"<i></i>".repeat(linhas)}</div>` : ""}</div>`;
}

function testeHtml(b: Extract<Bloco, { t: "teste" }>, ctx: Contexto): string {
  const max = b.perguntas.length * Math.max(...b.escala.map((e) => e.pontos));
  const cabecalho = `<tr><th>Afirmação</th>${b.escala.map((e) => `<th>${escapar(e.rotulo)}<small>${e.pontos}</small></th>`).join("")}</tr>`;
  const linhas = b.perguntas
    .map((q, k) => `<tr><td><span class="q">${dois(k + 1)}</span>${q}</td>${b.escala.map(() => '<td class="marca"><i></i></td>').join("")}</tr>`)
    .join("");
  const resultados = b.resultados
    .map((r) => `<div class="resultado"><span class="faixa">${r.de}–${r.ate} pts</span><div>${r.html}</div></div>`)
    .join("");
  // Título, instrução e perguntas ficam juntos na mesma página; a soma e os resultados podem ir para a seguinte
  return `<div class="teste medir"><div class="teste-junto"><div class="teste-topo"><span class="ic">${ICONES.teste}</span><div><div class="rotulo">Teste rápido</div><h4>${b.titulo}</h4></div></div>
  <div class="teste-corpo">${blocosHtml(b.texto, { ...ctx, primeiroParagrafo: false })}
  <table><thead>${cabecalho}</thead><tbody>${linhas}</tbody></table></div></div>
  <div class="teste-corpo teste-fim">
  <div class="teste-soma"><span class="rotulo">Seus pontos (de 0 a ${max})</span><span class="caixinha"></span></div>
  ${resultados ? `<div class="teste-res">${resultados}</div>` : ""}</div></div>`;
}

function planoHtml(b: Extract<Bloco, { t: "plano" }>, ctx: Contexto): string {
  const grupos = b.grupos
    .map(
      (g) =>
        `<div class="plano-grupo medir">${g.titulo ? `<div class="plano-semana rotulo">${g.titulo}</div>` : ""}${g.dias
          .map((d) => `<div class="dia"><span class="dia-n"><small>Dia</small>${dois(d.n)}</span><span>${d.html}</span><span class="caixinha"></span></div>`)
          .join("")}</div>`,
    )
    .join("");
  return `<div class="plano"><div class="plano-topo"><span class="ic">${ICONES.plano}</span><div><div class="rotulo">Seu plano</div><h4>${b.titulo}</h4></div></div>
  ${blocosHtml(b.texto, { ...ctx, primeiroParagrafo: false })}${grupos}</div>`;
}

// ---------- Partes ----------

type Parte = { id: string; html: string; noSumario?: { numero: string; titulo: string; promessa: string } };

function capaHtml(doc: Documento, marca: Marca, p: Paleta): string {
  const m = doc.meta;
  return `<section class="parte folha capa">
  ${marca.capa ? `<img class="capa-img" src="${escapar(url(marca.capa))}" alt="">` : `<div class="capa-img">${arte(p, 7, 1.42)}</div>`}
  <div class="capa-veu"></div>
  <div class="capa-moldura"></div>
  <header class="capa-topo">${logo(marca)}<span class="marca">${escapar(marca.canal)}</span><span class="ano">${escapar(m.rotulo_da_capa ?? "Ebook")} · ${escapar(m.ano ?? String(new Date().getFullYear()))}</span></header>
  <div class="capa-baixo">
    ${m.selo ? `<span class="selo">${emLinha(m.selo)}</span>` : ""}
    <h1 class="capa-titulo">${emLinha(m.titulo ?? "")}</h1>
    ${m.subtitulo ? `<p class="capa-sub">${emLinha(m.subtitulo)}</p>` : ""}
    <div class="capa-linha">por ${escapar(m.autor ?? marca.canal)}</div>
  </div>
</section>`;
}

function rostoHtml(doc: Documento, marca: Marca): string {
  const m = doc.meta;
  return `<section class="parte folha rosto">
  <div class="brilho">${BRILHO}</div>
  ${m.selo ? `<span class="selo">${emLinha(m.selo)}</span>` : ""}
  <h1 class="rosto-titulo">${emLinha(m.titulo ?? "")}</h1>
  <div class="rosto-fio"></div>
  ${m.subtitulo ? `<p class="rosto-sub">${emLinha(m.subtitulo)}</p>` : ""}
  <div class="rosto-pe">${logo(marca)}<span class="rotulo">${escapar(m.autor ?? marca.canal)}</span><span class="ano">${escapar(m.ano ?? "")}</span></div>
</section>`;
}

function creditosHtml(doc: Documento, marca: Marca): string {
  const m = doc.meta;
  const ano = m.ano ?? String(new Date().getFullYear());
  const autor = m.autor ?? marca.canal;
  const aviso =
    m.aviso ?? "Este material tem caráter educativo e não substitui o acompanhamento de um profissional. Se algo estiver afetando muito a sua vida, procure ajuda especializada.";
  return `<section class="parte folha creditos">
  ${m.epigrafe ? `<div class="epigrafe"><div class="aspas">${ASPAS}</div><p>${emLinha(m.epigrafe)}</p>${m.epigrafe_autor ? `<div class="quem rotulo">${emLinha(m.epigrafe_autor)}</div>` : ""}</div>` : ""}
  <div class="creditos-texto">
    <p class="titulo">${emLinha(m.titulo ?? "")}</p>
    <p>© ${escapar(ano)} <strong>${escapar(autor)}</strong>. Todos os direitos reservados.</p>
    <p>Este ebook é para uso pessoal de quem o adquiriu. Nenhuma parte dele pode ser copiada, revendida ou distribuída sem autorização.</p>
    <p>${emLinha(aviso)}</p>
    <p>${escapar(m.edicao ?? "1ª edição")}${marca.youtube ? ` · ${escapar(marca.youtube.replace(/^https?:\/\/(www\.)?/, ""))}` : ""}</p>
    <p>Tipografia: Fraunces, Source Serif 4 e Manrope.</p>
  </div>
</section>`;
}

function sumarioHtml(partes: Parte[]): string {
  const itens = partes
    .filter((pt) => pt.noSumario)
    .map((pt) => {
      const s = pt.noSumario!;
      const numero = /^\d+$/.test(s.numero) ? `<span class="n">${s.numero}</span>` : `<span class="n sem" title="${escapar(s.numero)}">${BRILHO}</span>`;
      return `<li><a href="#${pt.id}">${numero}<span class="t">${s.titulo}${s.promessa ? `<small>${s.promessa}</small>` : ""}</span><span class="pg" data-pagina-de="${pt.id}"></span></a></li>`;
    })
    .join("");
  return `<section class="parte sumario medir-sumario"><div class="sumario-topo"><div class="rotulo">Neste ebook</div><h2>Sumário</h2></div><ol>${itens}</ol></section>`;
}

function aberturaHtml(s: Secao, n: number, indice: number, imagem: string | undefined, p: Paleta): string {
  const variante = ["va", "vb", "vc"][indice % 3];
  const numero = s.tipo === "bonus" ? BRILHO : dois(n);
  const rotulo = s.tipo === "bonus" ? s.rotulo || "Bônus" : `Capítulo ${NUMEROS[n] ?? n}`;
  const topicos = s.blocos.filter((b): b is Extract<Bloco, { t: "h2" }> => b.t === "h2").slice(0, 6);
  const lista =
    topicos.length >= 2
      ? `<div class="ab-lista"><span class="rotulo">Neste capítulo</span>${topicos
          .map((t, k) => `<span>${s.tipo === "bonus" ? "" : `<b>${n}.${k + 1}</b>`}${escapar(tituloCurto(t.texto, 40))}</span>`)
          .join("")}</div>`
      : "";
  return `<div class="folha abertura ${variante}">
  ${variante === "vb" ? '<div class="anel"></div>' : ""}
  <div class="ab-foto">${imagemOuArte(imagem, p, n + 11, variante === "va" ? 0.8 : 1.4)}</div>
  <div class="ab-num">${numero}</div>
  <div class="ab-texto"><div class="ab-rotulo rotulo">${escapar(rotulo)}</div><h1 class="ab-titulo">${emLinha(s.titulo)}</h1>${s.promessa ? `<p class="ab-promessa">${s.promessa}</p>` : ""}</div>
  ${lista}
</div>`;
}

function despedidaHtml(doc: Documento, marca: Marca, qr: string): string {
  const m = doc.meta;
  const texto =
    m.despedida ??
    "Ler foi o primeiro passo. O que muda a sua vida é voltar a estas páginas nos dias difíceis, marcar as caixinhas e recomeçar quando falhar. Você não precisa de perfeição: precisa de constância.";
  return `<section class="parte folha despedida">
  <div class="brilho">${BRILHO}</div>
  <h2>${emLinha(m.titulo_da_despedida ?? "Obrigado por chegar *até aqui*.")}</h2>
  <p>${emLinha(texto)}</p>
  ${
    marca.youtube
      ? `<div class="cartao-canal"><div class="qr">${qr}</div><div><div class="rotulo">${ICONES.play} Continue no canal</div><strong>${escapar(marca.canal)}</strong><span class="url">${escapar(
          marca.youtube.replace(/^https?:\/\/(www\.)?/, ""),
        )}</span></div></div>`
      : ""
  }
</section>`;
}

function quartaHtml(doc: Documento, marca: Marca, p: Paleta, qr: string): string {
  const m = doc.meta;
  const capitulos = doc.secoes.filter((s) => s.tipo === "capitulo").length;
  const todos = doc.secoes.flatMap((s) => s.blocos);
  const contar = (f: (b: Bloco) => boolean): number =>
    todos.reduce((soma, b) => soma + (f(b) ? 1 : 0) + (b.t === "caixa" ? b.blocos.filter(f).length : 0), 0);
  const exercicios = contar((b) => b.t === "caixa" && b.tipo === "exercicio") + contar((b) => b.t === "teste");
  const dias = todos.filter((b) => b.t === "plano").reduce((soma, b) => soma + (b.t === "plano" ? b.grupos.reduce((x, g) => x + g.dias.length, 0) : 0), 0);
  const itens = [
    [String(capitulos), capitulos === 1 ? "capítulo" : "capítulos"],
    exercicios ? [String(exercicios), exercicios === 1 ? "exercício" : "exercícios"] : null,
    dias ? [String(dias), "dias de plano"] : null,
  ].filter(Boolean) as string[][];
  const caps = doc.secoes
    .filter((s) => s.tipo === "capitulo")
    .slice(0, 7)
    .map((s, k) => `<span><b>${dois(k + 1)}</b>${escapar(tituloCurto(semTags(emLinha(s.titulo)), 52))}</span>`);
  const decor = `<svg class="fundo" viewBox="0 0 148 210" preserveAspectRatio="none" aria-hidden="true">
    <defs><radialGradient id="qa"><stop offset="0" stop-color="${p.principal.cor}" stop-opacity=".55"/><stop offset="1" stop-color="${p.principal.cor}" stop-opacity="0"/></radialGradient>
    <radialGradient id="qb"><stop offset="0" stop-color="${p.extra.cor}" stop-opacity=".35"/><stop offset="1" stop-color="${p.extra.cor}" stop-opacity="0"/></radialGradient></defs>
    <circle cx="138" cy="18" r="78" fill="url(#qa)"/><circle cx="4" cy="196" r="60" fill="url(#qb)"/>
    <circle cx="138" cy="18" r="44" fill="none" stroke="${rgba("#FFFFFF", 0.1)}" stroke-width=".3"/><circle cx="138" cy="18" r="62" fill="none" stroke="${rgba("#FFFFFF", 0.07)}" stroke-width=".3"/></svg>`;
  return `<section class="parte folha quarta">${decor}
  <div class="quarta-dentro">
    <span class="selo">${escapar(m.rotulo_da_quarta ?? "Sobre este ebook")}</span>
    <p class="quarta-frase">${emLinha(m.promessa ?? m.subtitulo ?? "")}</p>
    ${itens.length ? `<ul class="quarta-itens">${itens.map(([n, t]) => `<li><b>${n}</b><span>${t}</span></li>`).join("")}</ul>` : ""}
    ${caps.length ? `<div class="quarta-caps"><span class="rotulo">Você vai aprender</span>${caps.join("")}</div>` : ""}
    <div class="quarta-pe">${logo(marca)}<span class="marca">${escapar(marca.canal)}<small>${escapar(marca.youtube ? "Assista no YouTube" : m.titulo ? semTags(emLinha(m.titulo)) : "")}</small></span>${
      marca.youtube ? `<span class="qr">${qr}</span>` : ""
    }</div>
  </div>
</section>`;
}

export async function montarHtml(doc: Documento, marca: Marca, p: Paleta, resolverImagem: (src: string) => string): Promise<string> {
  const qr = marca.youtube
    ? await QRCode.toString(marca.youtube, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: p.tinta, light: "#FFFFFF00" } })
    : "";
  const partes: Parte[] = [];
  const paginas: PaginaDeCapitulo[] = [];
  let numeroDoCapitulo = 0;
  let indiceDeAbertura = 0;
  doc.secoes.forEach((s, k) => {
    const id = `secao-${k + 1}`;
    const temAbertura = s.tipo === "capitulo" || s.tipo === "bonus";
    if (s.tipo === "capitulo") numeroDoCapitulo += 1;
    const n = s.tipo === "capitulo" ? numeroDoCapitulo : 0;
    const ctx: Contexto = { capitulo: n, h2: 0, primeiroParagrafo: true, resolverImagem };
    const corpo = blocosHtml(s.blocos, ctx);
    if (temAbertura) {
      const imagem = s.imagem ? resolverImagem(s.imagem) : marca.imagens?.[indiceDeAbertura];
      const nomeDaPagina = `cap${k + 1}`;
      paginas.push({
        nome: nomeDaPagina,
        numero: s.tipo === "bonus" ? s.rotulo || "Bônus" : `Capítulo ${dois(n)}`,
        titulo: tituloCurto(semTags(emLinha(s.titulo))),
        aba: indiceDeAbertura,
      });
      partes.push({
        id,
        html: `<section class="parte capitulo" id="${id}">${aberturaHtml(s, n, indiceDeAbertura, imagem, p)}<div class="corpo" style="page: ${nomeDaPagina}">${corpo}</div></section>`,
        noSumario: { numero: s.tipo === "bonus" ? s.rotulo || "Bônus" : dois(n), titulo: emLinha(s.titulo), promessa: s.promessa },
      });
      indiceDeAbertura += 1;
    } else {
      partes.push({
        id,
        html: `<section class="parte colorida" id="${id}"><header class="colorida-topo"><div class="rotulo">${escapar(s.rotulo)}</div><h1>${emLinha(s.titulo)}</h1>${
          s.promessa ? `<p class="promessa">${s.promessa}</p>` : ""
        }</header><div class="corpo">${corpo}</div></section>`,
        noSumario: { numero: s.rotulo || "—", titulo: emLinha(s.titulo), promessa: s.promessa },
      });
    }
  });

  const livro = semTags(emLinha(doc.meta.titulo ?? ""));
  const todas = [
    capaHtml(doc, marca, p),
    rostoHtml(doc, marca),
    creditosHtml(doc, marca),
    sumarioHtml(partes),
    ...partes.map((pt) => pt.html),
    doc.meta.despedida !== "nao" ? despedidaHtml(doc, marca, qr) : "",
    quartaHtml(doc, marca, p, qr),
  ].filter(Boolean);
  const corpo = todas.map((html, k) => html.replace(/^<section class="parte/, `<section data-parte="${k}" class="parte`)).join("\n");

  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>${escapar(livro)}</title>
<meta name="author" content="${escapar(doc.meta.autor ?? marca.canal)}">
<style>${montarCss(p, livro, paginas)}</style>
<style>body[data-so] .parte:not(.so) { display: none !important; }</style>
</head><body>
${corpo}
</body></html>`;
}
