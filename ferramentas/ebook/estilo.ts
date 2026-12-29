// O desenho do ebook: A5, tipografia editorial (Fraunces nos títulos, Source Serif 4
// no texto, Manrope nos rótulos), capa e aberturas sangrando até a borda, páginas
// com cabeçalho do capítulo, número da página e a aba colorida na borda.
// Tudo sai das cores da marca (paleta.ts): nenhuma cor fixa de "tema".
import { pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { vistoComoFundo } from "./icones.ts";
import { rgba, type Paleta } from "./paleta.ts";

const FONTES = join(dirname(fileURLToPath(import.meta.url)), "fontes");
const fonte = (arquivo: string) => pathToFileURL(join(FONTES, arquivo)).href;

/** Texto seguro para o content: "..." do CSS. */
export function textoCss(texto: string): string {
  return `"${texto.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, " ")}"`;
}

export type PaginaDeCapitulo = { nome: string; numero: string; titulo: string; aba: number };

export function montarCss(p: Paleta, livro: string, capitulos: PaginaDeCapitulo[]): string {
  const display = `"Fraunces", "Iowan Old Style", Georgia, serif`;
  const serif = `"Source Serif 4", "Iowan Old Style", Georgia, serif`;
  const sans = `"Manrope", "Avenir Next", "Helvetica Neue", Arial, sans-serif`;

  const rodape = `
    @bottom-left { content: ${textoCss(livro)}; font: italic 400 7.4pt ${display}; color: ${p.textoSuave}; vertical-align: top; padding-top: 7mm; }
    @bottom-right { content: counter(page); font: 700 7.6pt ${sans}; letter-spacing: .06em; color: ${p.principal.texto}; vertical-align: top; padding-top: 7mm; }`;

  const paginasDosCapitulos = capitulos
    .map(
      (c) => `
  @page ${c.nome} {
    @top-left { content: ${textoCss(c.numero)}; font: 700 6.4pt ${sans}; letter-spacing: .2em; text-transform: uppercase; color: ${p.principal.texto}; vertical-align: bottom; padding-bottom: 6.5mm; width: 30%; }
    @top-right { content: ${textoCss(c.titulo)}; font: italic 400 7.6pt ${display}; color: ${p.textoSuave}; vertical-align: bottom; padding-bottom: 6.3mm; text-align: right; width: 70%; }
    @right-top { content: ${textoCss(c.numero.replace(/\D+/g, "") || "+")}; background: ${c.aba % 2 ? p.principal.cor : p.tinta}; color: ${c.aba % 2 ? p.principal.sobre : "#FFFFFF"};
      font: 800 6.2pt ${sans}; letter-spacing: .04em; text-align: center; vertical-align: middle;
      width: 6mm; height: 15mm; margin-left: 12mm; margin-top: ${(c.aba % 8) * 17 + 4}mm; border-radius: 1.6mm 0 0 1.6mm; }
  }`,
    )
    .join("\n");

  return `
@font-face { font-family: "Fraunces"; font-style: normal; font-weight: 300 900; src: url("${fonte("fraunces-normal.woff2")}") format("woff2"); }
@font-face { font-family: "Fraunces"; font-style: italic; font-weight: 300 900; src: url("${fonte("fraunces-italic.woff2")}") format("woff2"); }
@font-face { font-family: "Source Serif 4"; font-style: normal; font-weight: 300 700; src: url("${fonte("source-serif-4-normal.woff2")}") format("woff2"); }
@font-face { font-family: "Source Serif 4"; font-style: italic; font-weight: 300 700; src: url("${fonte("source-serif-4-italic.woff2")}") format("woff2"); }
@font-face { font-family: "Manrope"; font-style: normal; font-weight: 300 800; src: url("${fonte("manrope-normal.woff2")}") format("woff2"); }

/* ---------- Páginas ---------- */
@page {
  size: 148mm 210mm;
  margin: 23mm 18mm 22mm 18mm;
  background: ${p.papel};
  ${rodape}
}
@page sangria { margin: 0; @bottom-left { content: none; } @bottom-right { content: none; } }
@page sumario { margin: 24mm 18mm 22mm 18mm; background: ${p.papel}; }
@page colorida { margin: 23mm 18mm 22mm 18mm; background: ${p.papel2}; }
${paginasDosCapitulos}

:root {
  --tinta: ${p.tinta}; --tinta2: ${p.tinta2}; --texto: ${p.texto}; --suave: ${p.textoSuave};
  --papel: ${p.papel}; --papel2: ${p.papel2}; --linha: ${p.linha};
  --pri: ${p.principal.cor}; --pri-t: ${p.principal.texto}; --pri-c: ${p.principal.claro}; --pri-m: ${p.principal.medio}; --pri-s: ${p.principal.sobre};
  --des: ${p.destaque.cor}; --des-t: ${p.destaque.texto}; --des-c: ${p.destaque.claro}; --des-m: ${p.destaque.medio}; --des-s: ${p.destaque.sobre};
  --ext: ${p.extra.cor}; --ext-t: ${p.extra.texto}; --ext-c: ${p.extra.claro}; --ext-m: ${p.extra.medio}; --ext-s: ${p.extra.sobre};
  --luz: ${p.luzSobreTinta};
  --display: ${display}; --serif: ${serif}; --sans: ${sans};
}
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font: 400 10.5pt/1.56 var(--serif); color: var(--texto); font-optical-sizing: auto; font-kerning: normal;
  font-variant-ligatures: common-ligatures; hyphens: manual; }
img { display: block; }
.parte { break-before: page; }
.parte:first-child { break-before: auto; }

/* Folhas que ocupam a página inteira (capa, abertura, rosto, quarta capa) */
.folha { page: sangria; position: relative; width: 148mm; height: 210mm; overflow: hidden; break-after: page; }

/* Elementos comuns */
.rotulo { font: 700 6.6pt/1.2 var(--sans); letter-spacing: .22em; text-transform: uppercase; }
.selo { display: inline-flex; align-items: center; gap: 2.2mm; font: 700 6.4pt/1 var(--sans); letter-spacing: .22em; text-transform: uppercase;
  padding: 2.1mm 3.4mm; border-radius: 99px; }

/* ---------- Capa ---------- */
.capa { background: var(--tinta); color: #fff; }
.capa-img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.capa-veu { position: absolute; inset: 0;
  background:
    linear-gradient(180deg, ${rgba(p.tinta, 0.62)} 0%, ${rgba(p.tinta, 0)} 24%, ${rgba(p.tinta, 0)} 40%, ${rgba(p.tinta, 0.82)} 64%, ${p.tinta} 88%),
    linear-gradient(135deg, ${rgba(p.principal.cor, 0.32)} 0%, ${rgba(p.principal.cor, 0)} 55%); }
.capa-moldura { position: absolute; inset: 7mm; border: .35pt solid rgba(255,255,255,.34); border-radius: 1mm; }
.capa-topo { position: absolute; top: 12.5mm; left: 13mm; right: 13mm; display: flex; align-items: center; gap: 2.6mm; }
.capa-topo .marca { font: 700 6.6pt/1 var(--sans); letter-spacing: .24em; text-transform: uppercase; }
.capa-topo .ano { margin-left: auto; font: 600 6.4pt/1 var(--sans); letter-spacing: .24em; text-transform: uppercase; opacity: .78; }
.logo { width: 8.5mm; height: 8.5mm; border-radius: 50%; overflow: hidden; flex: none; background: #fff; box-shadow: 0 0 0 .5mm rgba(255,255,255,.25); }
.logo img { width: 100%; height: 100%; object-fit: cover; }
.capa-baixo { position: absolute; left: 13mm; right: 13mm; bottom: 15mm; }
.capa .selo { color: var(--luz); border: .5pt solid ${rgba(p.luzSobreTinta, 0.7)}; background: ${rgba(p.tinta, 0.35)}; }
.capa-titulo { font: 300 46pt/.94 var(--display); letter-spacing: -.025em; margin: 5mm 0 0; font-variation-settings: "opsz" 144; text-wrap: balance; }
.capa-titulo em { font-style: italic; font-weight: 400; color: var(--luz); }
.capa-sub { font: 400 10.2pt/1.42 var(--serif); margin: 5mm 0 0; max-width: 104mm; color: rgba(255,255,255,.86); text-wrap: pretty; }
.capa-linha { display: flex; align-items: center; gap: 3mm; margin-top: 8mm; font: 600 6.6pt/1 var(--sans); letter-spacing: .2em; text-transform: uppercase; color: rgba(255,255,255,.75); }
.capa-linha::before { content: ""; width: 10mm; height: .6pt; background: var(--luz); }

/* ---------- Folha de rosto e créditos ---------- */
.rosto { background: linear-gradient(180deg, var(--papel) 0%, var(--papel) 45%, var(--papel2) 100%); display: flex; flex-direction: column; align-items: center; text-align: center; padding: 40mm 20mm 20mm; }
.rosto .brilho { width: 6mm; color: var(--pri); }
.rosto .selo { color: var(--pri-t); background: var(--pri-c); margin-top: 7mm; }
.rosto-titulo { font: 300 30pt/1.02 var(--display); letter-spacing: -.02em; margin: 7mm 0 0; color: var(--tinta); font-variation-settings: "opsz" 144; text-wrap: balance; }
.rosto-titulo em { font-style: italic; font-weight: 400; color: var(--pri-t); }
.rosto-fio { width: 12mm; height: .8pt; background: var(--des); margin: 8mm 0; }
.rosto-sub { font: italic 400 10.6pt/1.5 var(--serif); color: var(--suave); max-width: 92mm; text-wrap: balance; }
.rosto-pe { margin-top: auto; display: flex; flex-direction: column; align-items: center; gap: 3mm; }
.rosto-pe .logo { width: 10mm; height: 10mm; box-shadow: 0 0 0 .4pt var(--linha); }
.rosto-pe .rotulo { color: var(--texto); }
.rosto-pe .ano { font: italic 400 8pt var(--display); color: var(--suave); }

.creditos { background: var(--papel); padding: 26mm 20mm 20mm; display: flex; flex-direction: column; }
.epigrafe { margin: 22mm 4mm 0; text-align: left; }
.epigrafe .aspas { width: 9mm; color: var(--des); }
.epigrafe p { font: italic 300 15pt/1.32 var(--display); color: var(--tinta); margin: 4mm 0 0; text-wrap: balance; }
.epigrafe .quem { margin-top: 4mm; color: var(--pri-t); }
.creditos-texto { margin-top: auto; font: 400 7.3pt/1.6 var(--sans); color: var(--suave); }
.creditos-texto strong { color: var(--texto); font-weight: 700; }
.creditos-texto p { margin: 0 0 2.4mm; }
.creditos-texto .titulo { font: 400 11pt/1.2 var(--display); color: var(--tinta); margin-bottom: 4mm; }

/* ---------- Sumário ---------- */
.sumario { page: sumario; width: 112mm; }
.sumario-topo { margin: 0 0 8mm; }
.sumario-topo .rotulo { color: var(--pri-t); }
.sumario-topo h2 { font: 300 30pt/1 var(--display); letter-spacing: -.02em; color: var(--tinta); margin: 3mm 0 0; font-variation-settings: "opsz" 144; }
.sumario ol { list-style: none; margin: 0; padding: 0; }
.sumario li { break-inside: avoid; padding: 0; margin: 0; }
.sumario li::before { display: none; }
.sumario a { display: grid; grid-template-columns: 13mm 1fr 9mm; align-items: baseline; gap: 0 2mm; padding: 3mm 0 3.1mm; border-top: .5pt solid var(--linha); color: inherit; text-decoration: none; }
.sumario li:last-child a { border-bottom: .5pt solid var(--linha); }
.sumario .n { font: italic 400 15pt/1 var(--display); color: var(--pri-t); }
.sumario .n.sem { width: 3.4mm; color: var(--des); align-self: center; }
.sumario .n.sem svg { display: block; width: 100%; }
.sumario .t { font: 700 9.6pt/1.3 var(--sans); color: var(--texto); letter-spacing: -.005em; }
.sumario .t small { display: block; font: italic 400 8pt/1.38 var(--serif); color: var(--suave); margin-top: 1mm; letter-spacing: 0; }
.sumario.compacto a { padding: 2.2mm 0 2.3mm; }
.sumario.compacto .t small { font-size: 7.4pt; margin-top: .4mm; }
.sumario.compacto .sumario-topo { margin-bottom: 5mm; }
.sumario.sem-promessa .t small { display: none; }
.sumario .pg { font: 700 8pt/1 var(--sans); color: var(--texto); text-align: right; font-variant-numeric: tabular-nums; }

/* ---------- Seções coloridas (introdução, bônus sem abertura, fim) ---------- */
.colorida { page: colorida; }
.colorida-topo { padding-top: 16mm; margin-bottom: 10mm; }
.colorida-topo .rotulo { color: var(--pri-t); display: flex; align-items: center; gap: 2.5mm; }
.colorida-topo .rotulo::before { content: ""; width: 7mm; height: .7pt; background: var(--pri); }
.colorida-topo h1 { font: 300 27pt/1.04 var(--display); letter-spacing: -.02em; color: var(--tinta); margin: 4mm 0 0; font-variation-settings: "opsz" 144; text-wrap: balance; }
.colorida-topo h1 em { color: var(--pri-t); }
.colorida-topo .promessa { font: italic 400 11pt/1.45 var(--serif); color: var(--suave); margin: 4mm 0 0; }

/* ---------- Abertura dos capítulos ---------- */
.abertura { background: var(--tinta); color: #fff; }
.abertura img.foto { width: 100%; height: 100%; object-fit: cover; }
.ab-texto { position: absolute; left: 16mm; right: 16mm; }
.ab-rotulo { color: var(--luz); display: flex; align-items: center; gap: 2.6mm; }
.ab-rotulo::before { content: ""; width: 8mm; height: .7pt; background: currentColor; }
.ab-titulo { font: 400 25pt/1.06 var(--display); letter-spacing: -.018em; margin: 4mm 0 0; font-variation-settings: "opsz" 144; text-wrap: balance; }
.ab-promessa { font: 400 10.2pt/1.5 var(--serif); color: rgba(255,255,255,.8); margin: 4mm 0 0; max-width: 100mm; text-wrap: pretty; }
.ab-num { position: absolute; font: italic 300 112pt/.8 var(--display); letter-spacing: -.04em; color: var(--luz); font-variation-settings: "opsz" 144; }
.ab-num svg { width: 26mm; height: 26mm; display: block; }
.ab-lista { position: absolute; left: 16mm; right: 16mm; bottom: 14mm; padding-top: 4mm; border-top: .5pt solid rgba(255,255,255,.22);
  font: 500 7.4pt/1.35 var(--sans); color: rgba(255,255,255,.78); display: grid; grid-template-columns: 1fr 1fr; gap: 2.2mm 6mm; }
.ab-lista .rotulo { grid-column: 1 / -1; color: rgba(255,255,255,.55); font-size: 5.8pt; margin-bottom: .6mm; }
.ab-lista span b { color: var(--luz); font-weight: 700; margin-right: 1.6mm; }

/* A: foto em cima, desbotando na tinta */
.va .ab-foto { position: absolute; left: 0; right: 0; top: 0; height: 118mm; }
.va .ab-foto::after { content: ""; position: absolute; inset: 0;
  background: linear-gradient(180deg, ${rgba(p.tinta, 0.25)} 0%, ${rgba(p.tinta, 0)} 30%, ${rgba(p.tinta, 0.6)} 68%, ${p.tinta} 94%, ${p.tinta} 100%); }
.va .ab-foto { overflow: hidden; }
.va .ab-foto::after { bottom: -1mm; }
.va .ab-num { left: 13mm; top: 84mm; }
.va .ab-texto { top: 120mm; }

/* B: foto num arco, número grande ao lado */
.vb { background: linear-gradient(165deg, var(--tinta2) 0%, var(--tinta) 62%); }
.vb .ab-foto { position: absolute; right: 14mm; top: 16mm; width: 60mm; height: 88mm; border-radius: 30mm 30mm 2mm 2mm; overflow: hidden;
  box-shadow: 0 0 0 1.2mm ${rgba("#FFFFFF", 0.06)}; }
.vb .ab-num { left: 12mm; top: 20mm; font-size: 128pt; }
.vb .ab-texto { top: 114mm; }
.vb .anel { position: absolute; left: -30mm; top: 64mm; width: 92mm; height: 92mm; border-radius: 50%; border: .5pt solid rgba(255,255,255,.12); }

/* C: página na cor principal, foto num círculo saindo pela borda */
.vc { background: var(--pri); color: var(--pri-s); }
.vc .ab-foto { position: absolute; right: -22mm; top: 12mm; width: 104mm; height: 104mm; border-radius: 50%; overflow: hidden; }
.vc .ab-num { left: 12mm; top: 22mm; color: var(--pri-s); opacity: .92; }
.vc .ab-rotulo { color: var(--pri-s); }
.vc .ab-promessa { color: var(--pri-s); opacity: .85; }
.vc .ab-texto { top: 122mm; }
.vc .ab-lista { color: var(--pri-s); border-top-color: currentColor; }
.vc .ab-lista .rotulo { color: inherit; opacity: .7; }
.vc .ab-lista span b { color: inherit; }

/* Arte no lugar da foto, quando não há imagem */
.arte { width: 100%; height: 100%; display: block; }

/* ---------- Texto corrido ---------- */
.corpo { width: 112mm; }
.corpo > :first-child { margin-top: 0; }
p { margin: 0 0 2.9mm; orphans: 3; widows: 3; text-wrap: pretty; }
p.abre { font-size: 12pt; line-height: 1.5; color: var(--texto); }
p.abre::first-letter { initial-letter: 3; font-family: var(--display); font-weight: 500; color: var(--pri-t); margin-right: 2.2mm; }
strong { font-weight: 650; color: var(--tinta); }
em { font-style: italic; }
mark { background: linear-gradient(180deg, transparent 52%, ${rgba(p.destaque.cor, 0.45)} 52%, ${rgba(p.destaque.cor, 0.45)} 92%, transparent 92%); color: inherit; padding: 0 .4mm; }
a { color: var(--pri-t); text-decoration: underline; text-decoration-thickness: .5pt; text-underline-offset: .6mm; }
.lacuna { display: inline-block; width: 22mm; height: 1em; border-bottom: .6pt solid var(--pri-m); vertical-align: baseline; margin: 0 .6mm; }
code { font: 500 .88em var(--sans); background: var(--pri-c); color: var(--pri-t); padding: .2mm 1mm; border-radius: .8mm; }

h2 { break-after: avoid; break-inside: avoid; margin: 9mm 0 3.6mm; font: 400 16.5pt/1.14 var(--display); letter-spacing: -.012em; color: var(--tinta); text-wrap: balance;
  font-variation-settings: "opsz" 72; }
h2 .num { display: block; font: 700 6.4pt/1 var(--sans); letter-spacing: .22em; color: var(--pri-t); margin-bottom: 2.4mm; }
h3 { break-after: avoid; margin: 6mm 0 2mm; font: 700 9.8pt/1.3 var(--sans); color: var(--tinta); letter-spacing: -.003em; }
h2 + p, h3 + p { break-before: avoid; }

ul, ol { margin: 0 0 3.6mm; padding: 0; list-style: none; }
li { break-inside: avoid; }
ul > li { position: relative; padding-left: 5.2mm; margin-bottom: 1.6mm; }
ul > li::before { content: ""; position: absolute; left: .6mm; top: 2.15mm; width: 1.5mm; height: 1.5mm; border-radius: 50%; background: var(--pri); }
ol { counter-reset: n var(--inicio, 0); }
ol > li { counter-increment: n; position: relative; padding-left: 8mm; margin-bottom: 2.2mm; }
ol > li::before { content: counter(n); position: absolute; left: 0; top: .5mm; width: 5mm; height: 5mm; border-radius: 50%;
  background: var(--pri-c); color: var(--pri-t); font: 800 6.8pt/5mm var(--sans); text-align: center; }

ul.check > li { padding-left: 7.4mm; margin-bottom: 2.2mm; }
ul.check > li::before { left: 0; top: .7mm; width: 4mm; height: 4mm; border-radius: 1.1mm; background: transparent; border: .9pt solid var(--pri); }
ul.check > li.feito::before { background: var(--pri) ${vistoComoFundo(p.principal.sobre)} center / 3.2mm no-repeat; }
ul.check > li.feito { color: var(--suave); }

blockquote.simples { margin: 4mm 0; padding: .5mm 0 .5mm 5mm; border-left: 1.4pt solid var(--pri); font-style: italic; color: var(--texto); }

.enfeite { display: flex; justify-content: center; align-items: center; gap: 2.6mm; margin: 6mm 0; break-inside: avoid; }
.enfeite i { width: 1.4mm; height: 1.4mm; border-radius: 50%; background: var(--pri-m); }
.enfeite i:nth-child(2) { background: var(--des); width: 1.8mm; height: 1.8mm; }

figure.foto { margin: 5mm 0; break-inside: avoid; }
figure.foto img { width: 100%; max-height: 58mm; object-fit: cover; border-radius: 2.4mm; }
figure.foto figcaption { font: 500 7pt/1.4 var(--sans); color: var(--suave); margin-top: 2mm; }

.quebra { break-after: page; height: 0; }

/* ---------- Caixas ---------- */
.caixa { --c: var(--pri); --c-t: var(--pri-t); --c-c: var(--pri-c); --c-m: var(--pri-m); --c-s: var(--pri-s);
  background: var(--c-c); border-radius: 3mm; padding: 4.6mm 5mm 4.2mm; margin: 5.5mm 0; break-inside: avoid; position: relative; }
.caixa.quebra-ok { break-inside: auto; }
.caixa.dica { --c: var(--des); --c-t: var(--des-t); --c-c: var(--des-c); --c-m: var(--des-m); --c-s: var(--des-s); }
.caixa.erro { --c: var(--ext); --c-t: var(--ext-t); --c-c: var(--ext-c); --c-m: var(--ext-m); --c-s: var(--ext-s); }
.caixa.nota { --c: var(--suave); --c-t: var(--suave); --c-c: var(--papel2); --c-m: var(--linha); --c-s: #fff; }
.caixa-topo { display: flex; align-items: center; gap: 2.8mm; margin-bottom: 2.6mm; break-after: avoid; }
.caixa-topo .ic { width: 7mm; height: 7mm; border-radius: 50%; background: var(--c); color: var(--c-s); flex: none; display: flex; align-items: center; justify-content: center; }
.caixa-topo .ic svg { width: 4.2mm; height: 4.2mm; }
.caixa-topo .rotulo { color: var(--c-t); font-size: 6.2pt; }
.caixa-topo h4 { margin: 1mm 0 0; font: 700 9.6pt/1.25 var(--sans); color: var(--tinta); }
.caixa > p:last-child, .caixa > ul:last-child, .caixa > ol:last-child { margin-bottom: 0; }
.caixa p { font-size: 9.9pt; line-height: 1.52; }
.caixa ul > li::before { background: var(--c); }
.caixa ol > li::before { background: #fff; color: var(--c-t); }

.caixa.exercicio { background: #fff; border: .7pt solid var(--pri-m); box-shadow: 0 1.2mm 0 0 var(--pri-c); }
.caixa.exercicio .caixa-topo .ic { background: var(--pri-c); color: var(--pri-t); }
.linhas { margin-top: 3mm; }
.linhas i { display: block; height: 8.2mm; border-bottom: .5pt solid var(--pri-m); }

.caixa.resumo { background: var(--tinta); color: rgba(255,255,255,.88); }
.caixa.resumo .caixa-topo .ic { background: var(--luz); color: var(--tinta); }
.caixa.resumo .caixa-topo .rotulo { color: var(--luz); }
.caixa.resumo .caixa-topo h4, .caixa.resumo strong { color: #fff; }
.caixa.resumo ul > li::before { background: var(--luz); }
.caixa.resumo ol > li::before { background: rgba(255,255,255,.12); color: var(--luz); }

.citacao { margin: 8mm 4mm; break-inside: avoid; text-align: left; }
.citacao .aspas { width: 10mm; color: var(--des); }
.citacao blockquote { margin: 3mm 0 0; font: italic 300 15.5pt/1.3 var(--display); color: var(--tinta); letter-spacing: -.008em; text-wrap: balance; }
.citacao blockquote p { margin: 0 0 2mm; font: inherit; }
.citacao figcaption { margin-top: 3.4mm; color: var(--pri-t); }

.numero { display: grid; grid-template-columns: auto 1fr; gap: 0 6mm; align-items: center; margin: 7mm 0; padding: 5mm 0; break-inside: avoid;
  border-top: .5pt solid var(--linha); border-bottom: .5pt solid var(--linha); }
.numero-valor { font: 300 40pt/.9 var(--display); letter-spacing: -.03em; color: var(--pri-t); font-variation-settings: "opsz" 144; }
.numero-txt p { margin: 0; font-size: 9.9pt; }
.numero-txt .rotulo { color: var(--suave); margin-bottom: 1.6mm; font-size: 5.8pt; }

.passos { margin: 6mm 0; }
.passos-titulo { margin-bottom: 3mm; color: var(--pri-t); break-after: avoid; }
.passo { display: grid; grid-template-columns: 10mm 1fr; gap: 0 3mm; padding: 3.4mm 0; border-top: .5pt solid var(--linha); break-inside: avoid; }
.passo:last-child { border-bottom: .5pt solid var(--linha); }
.passo-n { font: italic 400 20pt/1 var(--display); color: var(--pri-t); }
.passo > div { font-size: 10pt; line-height: 1.5; padding-top: .6mm; }

/* ---------- Tabela ---------- */
.tabela { margin: 5mm 0; break-inside: avoid; border-radius: 2.6mm; overflow: hidden; border: .5pt solid var(--linha); }
.tabela.quebra-ok { break-inside: auto; }
table { width: 100%; border-collapse: collapse; font: 500 8pt/1.38 var(--sans); }
thead { display: table-header-group; }
th { background: var(--tinta); color: #fff; font: 700 6pt/1.3 var(--sans); letter-spacing: .14em; text-transform: uppercase; text-align: left; padding: 2.6mm 3mm; }
td { padding: 2.4mm 3mm; border-top: .5pt solid var(--linha); vertical-align: top; color: var(--texto); }
tr { break-inside: avoid; }
tbody tr:nth-child(even) td { background: ${rgba(p.principal.cor, 0.045)}; }
td:first-child { font-weight: 700; color: var(--tinta); }
td.centro, th.centro { text-align: center; } td.dir, th.dir { text-align: right; }

/* ---------- Teste ---------- */
.teste.quebra-ok { break-inside: auto; }
.plano-grupo.quebra-ok { break-inside: auto; }
.teste { break-inside: avoid; -webkit-box-decoration-break: clone; box-decoration-break: clone; margin: 6mm 0; border-radius: 3mm; border: .6pt solid var(--pri-m); background: #fff; overflow: hidden; }
.teste-topo { background: var(--pri-c); padding: 4mm 5mm; display: flex; align-items: center; gap: 2.8mm; break-after: avoid; }
.teste-topo .ic { width: 7mm; height: 7mm; border-radius: 50%; background: var(--pri); color: var(--pri-s); display: flex; align-items: center; justify-content: center; flex: none; }
.teste-topo .ic svg { width: 4.2mm; height: 4.2mm; }
.teste-topo .rotulo { color: var(--pri-t); font-size: 6.2pt; }
.teste-topo h4 { margin: 1mm 0 0; font: 700 9.6pt/1.25 var(--sans); color: var(--tinta); }
.teste-junto { break-inside: avoid; }
.teste-corpo { padding: 3.5mm 5mm 0; }
.teste-fim { padding: 0 5mm 4.5mm; }
.teste-corpo > p { font-size: 9.6pt; break-after: avoid; }
.teste table { font-size: 7.8pt; break-inside: avoid; }
.teste-res { break-inside: avoid; }
.teste th { background: transparent; color: var(--suave); font-size: 5.6pt; padding: 1.5mm 1mm; text-align: center; border-bottom: .5pt solid var(--linha); }
.teste th small { display: block; font-size: 6.4pt; letter-spacing: 0; color: var(--pri-t); margin-top: .5mm; }
.teste th:first-child { text-align: left; }
.teste td { border-top: .5pt solid var(--linha); padding: 2.2mm 1mm; vertical-align: middle; background: transparent !important; font-weight: 500; }
.teste td:first-child { color: var(--texto); font-weight: 500; padding-right: 3mm; }
.teste td .q { font-weight: 800; color: var(--pri-t); margin-right: 1.6mm; }
.teste td.marca { text-align: center; width: 12mm; }
.teste td.marca i { display: inline-block; width: 3.8mm; height: 3.8mm; border-radius: 50%; border: .8pt solid var(--pri-m); }
.teste-soma { display: flex; align-items: center; justify-content: space-between; margin: 3.5mm 0 0; padding: 3mm 3.5mm; border-radius: 2mm; background: var(--papel2); break-inside: avoid; }
.teste-soma .rotulo { color: var(--texto); }
.teste-soma .caixinha { width: 16mm; height: 7mm; border-radius: 1.6mm; border: .8pt solid var(--pri); background: #fff; }
.teste-res { margin-top: 3.5mm; display: grid; gap: 2.2mm; }
.resultado { display: grid; grid-template-columns: 18mm 1fr; gap: 3mm; align-items: start; break-inside: avoid; font: 400 9.2pt/1.45 var(--serif); }
.resultado .faixa { font: 800 6.6pt/1 var(--sans); letter-spacing: .06em; text-align: center; padding: 1.8mm 0; border-radius: 99px; background: var(--pri-c); color: var(--pri-t); }
.resultado:nth-child(2) .faixa { background: var(--des-c); color: var(--des-t); }
.resultado:nth-child(3) .faixa { background: var(--ext-c); color: var(--ext-t); }

/* ---------- Plano de 30 dias ---------- */
.plano { margin: 6mm 0; }
.plano-topo { display: flex; align-items: center; gap: 2.8mm; margin-bottom: 4mm; break-after: avoid; }
.plano-topo .ic { width: 7mm; height: 7mm; border-radius: 50%; background: var(--tinta); color: var(--luz); display: flex; align-items: center; justify-content: center; flex: none; }
.plano-topo .ic svg { width: 4.2mm; height: 4.2mm; }
.plano-topo .rotulo { color: var(--pri-t); font-size: 6.2pt; }
.plano-topo h4 { margin: 1mm 0 0; font: 700 9.6pt/1.25 var(--sans); color: var(--tinta); }
.plano-grupo { margin-bottom: 4.5mm; break-inside: avoid; border-radius: 3mm; overflow: hidden; background: #fff; border: .5pt solid var(--linha); }
.plano-semana { padding: 2.6mm 4mm; background: var(--pri-c); color: var(--pri-t); }
.plano-grupo:nth-child(3n+3) .plano-semana { background: var(--des-c); color: var(--des-t); }
.plano-grupo:nth-child(3n+4) .plano-semana { background: var(--ext-c); color: var(--ext-t); }
.dia { display: grid; grid-template-columns: 11mm 1fr 4.5mm; gap: 3mm; align-items: center; padding: 2.1mm 4mm; border-top: .5pt solid var(--linha); font: 400 8.9pt/1.38 var(--serif); }
.plano-semana + .dia { border-top: 0; }
.dia-n { font: 800 8pt/1 var(--sans); color: var(--tinta); font-variant-numeric: tabular-nums; }
.dia-n small { display: block; font: 700 4.8pt/1 var(--sans); letter-spacing: .2em; color: var(--suave); text-transform: uppercase; margin-bottom: .7mm; }
.dia .caixinha { width: 4mm; height: 4mm; border-radius: 1.1mm; border: .9pt solid var(--pri); }

/* ---------- Despedida e quarta capa ---------- */
.despedida { background: var(--papel2); display: flex; flex-direction: column; align-items: center; text-align: center; padding: 34mm 20mm 22mm; }
.despedida .brilho { width: 7mm; color: var(--des); }
.despedida h2 { font: 300 25pt/1.08 var(--display); color: var(--tinta); margin: 7mm 0 0; letter-spacing: -.02em; font-variation-settings: "opsz" 144; text-wrap: balance; }
.despedida h2 em { color: var(--pri-t); }
.despedida p { font: 400 10.5pt/1.55 var(--serif); color: var(--texto); max-width: 96mm; margin: 6mm 0 0; text-wrap: pretty; }
.cartao-canal { margin-top: auto; width: 100%; display: grid; grid-template-columns: 26mm 1fr; gap: 6mm; align-items: center; text-align: left;
  background: #fff; border-radius: 4mm; padding: 5mm; border: .5pt solid var(--linha); box-shadow: 0 2mm 0 0 var(--pri-c); }
.cartao-canal .qr { width: 26mm; height: 26mm; }
.cartao-canal .qr svg { width: 100%; height: 100%; display: block; }
.cartao-canal .rotulo { color: var(--pri-t); display: flex; align-items: center; gap: 1.6mm; }
.cartao-canal .rotulo svg { width: 4mm; height: 4mm; }
.cartao-canal strong { display: block; font: 400 14pt/1.15 var(--display); color: var(--tinta); margin: 2mm 0 1.4mm; }
.cartao-canal span.url { font: 600 7pt/1.3 var(--sans); color: var(--suave); word-break: break-all; }

.quarta { background: var(--tinta); color: #fff; }
.quarta .fundo { position: absolute; inset: 0; }
.quarta-dentro { position: absolute; inset: 0; padding: 22mm 18mm 16mm; display: flex; flex-direction: column; }
.quarta .selo { color: var(--luz); border: .5pt solid ${rgba(p.luzSobreTinta, 0.6)}; align-self: flex-start; }
.quarta-frase { font: italic 300 19pt/1.24 var(--display); margin: 8mm 0 0; letter-spacing: -.01em; text-wrap: balance; }
.quarta-itens { list-style: none; margin: 9mm 0 0; padding: 0; display: grid; grid-template-columns: repeat(3, 1fr); border-top: .5pt solid rgba(255,255,255,.2); border-bottom: .5pt solid rgba(255,255,255,.2); }
.quarta-itens li { padding: 4mm 0; margin: 0; }
.quarta-itens li::before { display: none; }
.quarta-itens b { display: block; font: 300 24pt/1 var(--display); color: var(--luz); }
.quarta-itens span { font: 600 6.2pt/1.3 var(--sans); letter-spacing: .14em; text-transform: uppercase; color: rgba(255,255,255,.7); }
.quarta-caps { margin: 8mm 0 0; display: grid; gap: 2.2mm; font: 500 7.6pt/1.35 var(--sans); color: rgba(255,255,255,.82); }
.quarta-caps .rotulo { color: rgba(255,255,255,.5); font-size: 5.8pt; margin-bottom: .8mm; }
.quarta-caps b { color: var(--luz); font: italic 400 9pt/1 var(--display); display: inline-block; width: 7mm; }
.quarta-pe { margin-top: auto; display: flex; align-items: center; gap: 4mm; }
.quarta-pe .logo { width: 11mm; height: 11mm; }
.quarta-pe .marca { font: 700 7pt/1.3 var(--sans); letter-spacing: .2em; text-transform: uppercase; }
.quarta-pe .marca small { display: block; font: 500 6.6pt/1.4 var(--sans); letter-spacing: .04em; text-transform: none; color: rgba(255,255,255,.65); margin-top: .8mm; }
.quarta-pe .qr { margin-left: auto; width: 21mm; height: 21mm; background: #fff; border-radius: 2.4mm; padding: 2mm; }
.quarta-pe .qr svg { width: 100%; height: 100%; display: block; }
`;
}
