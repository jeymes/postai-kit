// Ebook em PDF (A5) com desenho de editora: quem escreve só cuida do texto em
// Markdown; capa, aberturas, sumário com páginas, caixas, teste e plano saem
// prontos nas cores da marca. Explicação completa em ferramentas/ebook/README.md.
//
// Uso:
//   npm run ebook -- --conteudo ebook.md --marca marca.json --saida ebook.pdf
//   opções: --previas 1,3,8-10 (ou todas)   PNG das páginas em <saida>-previas/
//           --folha                          todas as páginas numa imagem só (<saida>-folha.png)
//           --capa                           a capa em PNG grande, para a página de venda (<saida>-capa.png)
//           --produto                        imagem quadrada 1200x1200 (JPG) do produto na loja (<saida>-produto.jpg)
//           --html                           guarda o HTML usado (<saida>.html), para depurar
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { lerDocumento } from "./ebook/markdown.ts";
import { montarHtml, type Marca } from "./ebook/montar.ts";
import { contarPaginas, Navegador } from "./ebook/navegador.ts";
import { derivarPaleta, rgba } from "./ebook/paleta.ts";
import { gerarPrevias, lerPaginas, limparPrevias } from "./ebook/previas.ts";

const USO = "Uso: npm run ebook -- --conteudo ebook.md --marca marca.json [--saida ebook.pdf] [--previas 1,3,5-8|todas] [--folha] [--capa] [--produto] [--html]";

function argumento(nome: string): string | undefined {
  const i = process.argv.indexOf(`--${nome}`);
  if (i === -1) return undefined;
  const valor = process.argv[i + 1];
  return valor && !valor.startsWith("--") ? valor : "";
}
const tem = (nome: string) => process.argv.includes(`--${nome}`);

const arquivoDoConteudo = argumento("conteudo");
const arquivoDaMarca = argumento("marca");
if (!arquivoDoConteudo || !arquivoDaMarca) {
  console.error(USO);
  process.exit(1);
}
for (const f of [arquivoDoConteudo, arquivoDaMarca]) {
  if (!existsSync(f)) {
    console.error(`Não achei o arquivo ${f}.\n${USO}`);
    process.exit(1);
  }
}
const saida = resolve(argumento("saida") || join(dirname(arquivoDoConteudo), "ebook.pdf"));
const base = saida.replace(/\.pdf$/i, "");
mkdirSync(dirname(saida), { recursive: true });

// ---------- Marca ----------
const avisos: string[] = [];
const pastaDaMarca = dirname(resolve(arquivoDaMarca));
const pastaDoConteudo = dirname(resolve(arquivoDoConteudo));
let bruta: Record<string, unknown>;
try {
  bruta = JSON.parse(readFileSync(arquivoDaMarca, "utf8")) as Record<string, unknown>;
} catch (erro) {
  console.error(`O ${arquivoDaMarca} não é um JSON válido: ${(erro as Error).message}`);
  process.exit(1);
}
function caminho(valor: unknown, pasta: string, papel: string): string | undefined {
  if (typeof valor !== "string" || !valor.trim()) return undefined;
  const c = isAbsolute(valor) ? valor : resolve(pasta, valor);
  if (!existsSync(c) || !statSync(c).isFile()) {
    avisos.push(`Imagem não encontrada (${papel}): ${valor}. No lugar entra um desenho nas cores da marca.`);
    return undefined;
  }
  return c;
}
const coresBrutas = Array.isArray(bruta.cores) ? bruta.cores : bruta.cores && typeof bruta.cores === "object" ? Object.values(bruta.cores) : [];
const cores = coresBrutas.filter((c): c is string => typeof c === "string" && /^#?[0-9a-f]{6}$/i.test(c.trim())).map((c) => (c.startsWith("#") ? c : `#${c}`));
if (cores.length < 2) {
  console.error('A marca precisa de pelo menos 2 cores em "cores" (ex.: ["#1E1B4B", "#7C5CFF", "#FBBF24"]).');
  process.exit(1);
}
const listaDeImagens = (bruta.imagens ?? bruta.imagensDosCapitulos ?? bruta.capitulos ?? []) as unknown[];
const marca: Marca = {
  canal: String(bruta.canal ?? bruta.nome ?? "Seu canal"),
  cores,
  logo: caminho(bruta.logo, pastaDaMarca, "logo"),
  capa: caminho(bruta.capa, pastaDaMarca, "capa"),
  imagens: Array.isArray(listaDeImagens) ? listaDeImagens.map((v, k) => caminho(v, pastaDaMarca, `capítulo ${k + 1}`) ?? "") .map((v) => v || undefined) as string[] : [],
  youtube: typeof bruta.youtube === "string" && bruta.youtube.trim() ? bruta.youtube.trim() : undefined,
};
if (!marca.capa) avisos.push('Sem "capa" na marca: a capa sai com um desenho abstrato. Uma imagem vertical bonita (IA) faz muita diferença.');

// ---------- Conteúdo ----------
const doc = lerDocumento(readFileSync(arquivoDoConteudo, "utf8"));
avisos.push(...doc.avisos);
const imagensNoTexto = (src: string) => {
  const c = isAbsolute(src) ? src : resolve(pastaDoConteudo, src);
  if (!existsSync(c)) avisos.push(`Imagem do texto não encontrada: ${src}`);
  return c;
};
if ((doc.meta.titulo ?? "").replace(/[*_]/g, "").length > 42) avisos.push("Título longo para a capa (mais de 42 letras): prefira um título curto e ponha o resto no subtítulo.");

const paleta = derivarPaleta(marca.cores);
const html = await montarHtml(doc, marca, paleta, imagensNoTexto);
const pastaTemp = mkdtempSync(join(tmpdir(), "postai-ebook-html-"));
const arquivoHtml = tem("html") ? `${base}.html` : join(pastaTemp, "ebook.html");
writeFileSync(arquivoHtml, html);

// ---------- PDF ----------
const navegador = await Navegador.abrir();
try {
  await navegador.abrirPagina(pathToFileURL(arquivoHtml).href);
  await navegador.enviar("Emulation.setEmulatedMedia", { media: "print" });

  // Caixa ou tabela maior que ~60% da página pode quebrar (senão vira um buraco)
  await navegador.avaliar(`(() => {
    const pagina = (210 - 45) * 96 / 25.4;
    for (const el of document.querySelectorAll(".medir")) {
      const limite = el.classList.contains("teste") || el.classList.contains("plano-grupo") ? 0.95 : el.classList.contains("tabela") ? 0.4 : 0.6;
      if (el.getBoundingClientRect().height > pagina * limite) el.classList.add("quebra-ok");
    }
    // Sumário numa página só, se der: primeiro mais justo, depois sem as frases
    const sumario = document.querySelector(".medir-sumario");
    if (sumario && sumario.getBoundingClientRect().height > pagina) sumario.classList.add("compacto");
    if (sumario && sumario.getBoundingClientRect().height > pagina) sumario.classList.add("sem-promessa");
    return true;
  })()`);

  // Conta as páginas de cada parte (imprimindo uma de cada vez) para o sumário
  const partes = await navegador.avaliar<number>("document.querySelectorAll('.parte').length");
  const paginasDaParte: number[] = [];
  for (let k = 0; k < partes; k++) {
    await navegador.avaliar(`(() => {
      document.body.dataset.so = "1";
      document.querySelectorAll(".parte").forEach((el) => el.classList.toggle("so", el.dataset.parte === "${k}"));
      return true;
    })()`);
    paginasDaParte.push(contarPaginas(await navegador.pdf()));
  }
  const inicio: number[] = [];
  paginasDaParte.reduce((soma, n, k) => ((inicio[k] = soma + 1), soma + n), 0);
  await navegador.avaliar(`(() => {
    delete document.body.dataset.so;
    document.querySelectorAll(".parte").forEach((el) => el.classList.remove("so"));
    const inicio = ${JSON.stringify(inicio)};
    document.querySelectorAll("[data-pagina-de]").forEach((el) => {
      const parte = document.getElementById(el.dataset.paginaDe);
      if (parte) el.textContent = inicio[Number(parte.dataset.parte)];
    });
    return true;
  })()`);

  const pdf = await navegador.pdf();
  writeFileSync(saida, pdf);
  const total = contarPaginas(pdf);
  const somadas = paginasDaParte.reduce((a, b) => a + b, 0);
  if (total !== somadas) avisos.push(`O sumário pode estar com páginas erradas (somei ${somadas}, o PDF tem ${total}).`);

  // Partes com cara de problema: capítulo com só 1 página de texto, folha de página cheia que vazou
  const nomes = await navegador.avaliar<string[]>(
    "Array.from(document.querySelectorAll('.parte')).map((el) => el.classList.contains('folha') ? 'folha' : (el.querySelector('h1')?.textContent || el.className))",
  );
  nomes.forEach((nome, k) => {
    if (nome === "folha" && paginasDaParte[k] > 1) avisos.push(`Uma página inteira (parte ${k + 1}) passou de 1 página: texto demais nela (título ou subtítulo longo?).`);
  });

  console.log(`✓ ${saida} (${total} páginas, A5)`);
  if (tem("html")) console.log(`  HTML: ${arquivoHtml}`);

  // ---------- Capa em PNG (e a imagem do produto, que usa a capa) ----------
  if (tem("capa") || tem("produto")) {
    await navegador.enviar("Emulation.setEmulatedMedia", { media: "screen" });
    await navegador.avaliar(`(() => {
      document.body.dataset.so = "1";
      document.querySelectorAll(".parte").forEach((el) => el.classList.toggle("so", el.dataset.parte === "0"));
      return true;
    })()`);
    const largura = (148 * 96) / 25.4;
    const altura = (210 * 96) / 25.4;
    await navegador.enviar("Emulation.setDeviceMetricsOverride", { width: Math.ceil(largura), height: Math.ceil(altura), deviceScaleFactor: 2.6, mobile: false });
    await new Promise((r) => setTimeout(r, 300));
    const foto = (await navegador.enviar("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: largura, height: altura, scale: 1 } })) as { data: string };
    const arquivoDaCapa = tem("capa") ? `${base}-capa.png` : join(pastaTemp, "capa.png");
    writeFileSync(arquivoDaCapa, Buffer.from(foto.data, "base64"));
    if (tem("capa")) console.log(`  Capa: ${arquivoDaCapa}`);

    if (tem("produto")) {
      // O livro em pé, com sombra, sobre um fundo nas cores da marca (sem texto: o nome vai na loja)
      const fundo = paleta.tinta;
      const luz = paleta.principal.cor;
      const produtoHtml = `<!doctype html><html><body style="margin:0;width:1200px;height:1200px;overflow:hidden;background:radial-gradient(circle at 50% 38%, ${rgba(luz, 0.55)} 0%, ${rgba(luz, 0.18)} 38%, ${fundo} 72%), ${fundo};display:flex;align-items:center;justify-content:center">
<div style="position:absolute;left:50%;bottom:120px;width:620px;height:60px;transform:translateX(-50%);background:radial-gradient(ellipse at center, rgba(0,0,0,.55), rgba(0,0,0,0) 70%);filter:blur(6px)"></div>
<div style="position:relative;perspective:1800px">
<div style="position:relative;width:640px;height:${Math.round((640 * 210) / 148)}px;transform:rotateY(-14deg) rotateX(2deg);transform-origin:left center;box-shadow:30px 40px 70px rgba(0,0,0,.5), 6px 8px 18px rgba(0,0,0,.35);border-radius:2px 6px 6px 2px;overflow:hidden">
<img src="${pathToFileURL(arquivoDaCapa).href}" style="width:100%;height:100%;display:block">
<div style="position:absolute;inset:0;background:linear-gradient(90deg, rgba(0,0,0,.35) 0%, rgba(255,255,255,.18) 1.6%, rgba(0,0,0,.12) 3.2%, rgba(0,0,0,0) 6%, rgba(255,255,255,.06) 60%, rgba(0,0,0,.08) 100%)"></div>
</div></div></body></html>`;
      const arquivoProduto = join(pastaTemp, "produto.html");
      writeFileSync(arquivoProduto, produtoHtml);
      await navegador.enviar("Emulation.setDeviceMetricsOverride", { width: 1200, height: 1200, deviceScaleFactor: 1, mobile: false });
      await navegador.abrirPagina(pathToFileURL(arquivoProduto).href);
      const imagem = (await navegador.enviar("Page.captureScreenshot", { format: "jpeg", quality: 90, clip: { x: 0, y: 0, width: 1200, height: 1200, scale: 1 } })) as { data: string };
      writeFileSync(`${base}-produto.jpg`, Buffer.from(imagem.data, "base64"));
      console.log(`  Produto (1200x1200): ${base}-produto.jpg`);
    }
  }

  // ---------- Prévias ----------
  const pedidas = argumento("previas");
  if (pedidas !== undefined || tem("folha")) {
    const paginas = lerPaginas(pedidas || "todas", total);
    const pasta = `${base}-previas`;
    limparPrevias(pasta);
    const feitas = gerarPrevias(saida, pasta, paginas, tem("folha") && !pedidas ? 90 : 150);
    if (!feitas) {
      avisos.push("Não gerei as prévias: falta pdftoppm (apt-get install poppler-utils) ou mutool. O PDF está pronto mesmo assim.");
    } else {
      console.log(`  Prévias: ${pasta}/ (${feitas.length} páginas)`);
      if (tem("folha")) {
        const colunas = 6;
        const folhaHtml = `<!doctype html><html><body style="margin:0;background:#8a8a8f;display:grid;grid-template-columns:repeat(${colunas},300px);gap:14px;padding:14px;width:${colunas * 314 + 14}px;font:12px sans-serif;color:#fff">${feitas
          .map((f) => `<div><img src="${pathToFileURL(f).href}" style="width:300px;display:block;box-shadow:0 2px 8px rgba(0,0,0,.25)"><div style="text-align:center;padding-top:4px">${basename(f).replace(/\D+/g, "")}</div></div>`)
          .join("")}</body></html>`;
        const arquivoFolha = join(pastaTemp, "folha.html");
        writeFileSync(arquivoFolha, folhaHtml);
        await navegador.enviar("Emulation.setEmulatedMedia", { media: "screen" });
        await navegador.enviar("Emulation.setDeviceMetricsOverride", { width: colunas * 314 + 14, height: 800, deviceScaleFactor: 1, mobile: false });
        await navegador.abrirPagina(pathToFileURL(arquivoFolha).href);
        const altura = await navegador.avaliar<number>("document.documentElement.scrollHeight");
        const foto = (await navegador.enviar("Page.captureScreenshot", {
          format: "png",
          captureBeyondViewport: true,
          clip: { x: 0, y: 0, width: colunas * 314 + 14, height: altura, scale: 1 },
        })) as { data: string };
        writeFileSync(`${base}-folha.png`, Buffer.from(foto.data, "base64"));
        console.log(`  Folha com todas as páginas: ${base}-folha.png`);
      }
    }
  }
} finally {
  await navegador.fechar();
  rmSync(pastaTemp, { recursive: true, force: true });
}

if (avisos.length) {
  console.log(`\nAvisos (${avisos.length}):`);
  for (const a of avisos) console.log(`  - ${a}`);
}
