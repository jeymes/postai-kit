// Imagens PNG de páginas do PDF, para conferir o ebook sem abrir um leitor de PDF.
// Usa o que a máquina tiver: pdftoppm (poppler, comum no Linux da nuvem), mutool
// (MuPDF) ou, no Mac, o PDFKit pelo swift. Sem nenhum deles, avisa e segue.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** "1,3,5-8" ou "todas" → [1,3,5,6,7,8] (dentro do total). */
export function lerPaginas(texto: string, total: number): number[] {
  if (/^(todas|tudo|all)$/i.test(texto.trim())) return Array.from({ length: total }, (_, i) => i + 1);
  const lista = new Set<number>();
  for (const parte of texto.split(",")) {
    const m = parte.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!m) continue;
    const de = Number(m[1]);
    const ate = m[2] ? Number(m[2]) : de;
    for (let n = de; n <= ate; n++) if (n >= 1 && n <= total) lista.add(n);
  }
  return [...lista].sort((a, b) => a - b);
}

const tem = (comando: string) => spawnSync(process.platform === "win32" ? "where" : "which", [comando], { stdio: "ignore" }).status === 0;

const SWIFT = `import Foundation
import PDFKit
import AppKit
let a = CommandLine.arguments
guard let doc = PDFDocument(url: URL(fileURLWithPath: a[1])) else { exit(1) }
let escala = CGFloat(Double(a[3]) ?? 2)
for item in a[4...] {
  guard let n = Int(item), let p = doc.page(at: n - 1) else { continue }
  let r = p.bounds(for: .mediaBox)
  let w = Int(r.width * escala), h = Int(r.height * escala)
  let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: w, pixelsHigh: h, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
  let ctx = NSGraphicsContext(bitmapImageRep: rep)!
  ctx.cgContext.setFillColor(NSColor.white.cgColor)
  ctx.cgContext.fill(CGRect(x: 0, y: 0, width: w, height: h))
  ctx.cgContext.scaleBy(x: escala, y: escala)
  p.draw(with: .mediaBox, to: ctx.cgContext)
  try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: "\\(a[2])/pagina-\\(String(format: "%02d", n)).png"))
}
`;

/** Gera pasta/pagina-NN.png de cada página pedida. Devolve os arquivos, ou null se não houver ferramenta. */
export function gerarPrevias(pdf: string, pasta: string, paginas: number[], dpi = 150): string[] | null {
  mkdirSync(pasta, { recursive: true });
  const saida = (n: number) => join(pasta, `pagina-${String(n).padStart(2, "0")}.png`);
  if (tem("pdftoppm")) {
    for (const n of paginas) {
      const base = join(pasta, `tmp-${n}`);
      spawnSync("pdftoppm", ["-png", "-r", String(dpi), "-f", String(n), "-l", String(n), "-singlefile", pdf, base], { stdio: "ignore" });
      if (existsSync(`${base}.png`)) renameSync(`${base}.png`, saida(n));
    }
  } else if (tem("mutool")) {
    for (const n of paginas) spawnSync("mutool", ["draw", "-r", String(dpi), "-o", saida(n), pdf, String(n)], { stdio: "ignore" });
  } else if (process.platform === "darwin" && tem("swift")) {
    const temp = mkdtempSync(join(tmpdir(), "postai-previa-"));
    const script = join(temp, "previa.swift");
    writeFileSync(script, SWIFT);
    spawnSync("swift", [script, pdf, pasta, String(dpi / 72), ...paginas.map(String)], { stdio: "ignore" });
    rmSync(temp, { recursive: true, force: true });
  } else return null;
  const feitas = paginas.map(saida).filter((f) => existsSync(f));
  return feitas.length ? feitas : null;
}

/** Remove as prévias antigas (de uma versão anterior do ebook). */
export function limparPrevias(pasta: string) {
  if (!existsSync(pasta)) return;
  for (const f of readdirSync(pasta)) if (/^pagina-\d+\.png$/.test(f)) rmSync(join(pasta, f));
}
