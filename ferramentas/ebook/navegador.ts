// Abre o Chromium sem janela e fala com ele pelo protocolo de depuração (CDP),
// sem instalar nada: o WebSocket já vem no Node. Serve para imprimir o ebook em
// PDF com o controle que o --print-to-pdf da linha de comando não dá (esperar as
// fontes e as imagens, imprimir só algumas páginas, contar as páginas de cada parte).
//
// Qual navegador: o da variável KIT_NAVEGADOR (na nuvem, o `source ferramentas/nuvem.sh`
// preenche) ou o chrome-headless-shell que o Remotion baixa em node_modules/.remotion.
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function navegadorDoRemotion(): string | null {
  const raiz = join("node_modules", ".remotion", "chrome-headless-shell");
  if (!existsSync(raiz)) return null;
  for (const plataforma of readdirSync(raiz)) {
    const pasta = join(raiz, plataforma);
    if (!statSync(pasta).isDirectory()) continue;
    for (const sub of readdirSync(pasta)) {
      for (const exe of ["chrome-headless-shell", "chrome-headless-shell.exe"]) {
        const caminho = join(pasta, sub, exe);
        if (existsSync(caminho)) return caminho;
      }
    }
  }
  return null;
}

export function acharNavegador(): string {
  const daVariavel = process.env.KIT_NAVEGADOR;
  if (daVariavel && existsSync(daVariavel)) return daVariavel;
  let achado = navegadorDoRemotion();
  if (!achado) {
    spawnSync("npx", ["remotion", "browser", "ensure"], { stdio: "inherit", shell: process.platform === "win32" });
    achado = navegadorDoRemotion();
  }
  if (!achado) throw new Error("Não achei o navegador. Rode: npx remotion browser ensure (ou, na nuvem: source ferramentas/nuvem.sh)");
  return achado;
}

type Resposta = { id?: number; method?: string; params?: Record<string, unknown>; result?: Record<string, unknown>; error?: { message: string } };

export class Navegador {
  private processo: ChildProcess;
  private perfil: string;
  private ws: WebSocket | null = null;
  private proximoId = 0;
  private pendentes = new Map<number, { ok: (r: Record<string, unknown>) => void; erro: (e: Error) => void }>();
  private ouvintes: Array<(m: Resposta) => void> = [];

  private constructor(processo: ChildProcess, perfil: string) {
    this.processo = processo;
    this.perfil = perfil;
  }

  static async abrir(): Promise<Navegador> {
    const exe = acharNavegador();
    const perfil = mkdtempSync(join(tmpdir(), "postai-ebook-"));
    const args = [
      "--remote-debugging-port=0",
      `--user-data-dir=${perfil}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--hide-scrollbars",
      "--font-render-hinting=none",
      "--allow-file-access-from-files",
    ];
    // O Chromium completo precisa do modo sem janela; o headless-shell já é assim
    if (!/headless[-_]shell/i.test(exe)) args.push("--headless=new");
    // Na nuvem o processo roda como root, e aí o Chromium só abre sem a caixa de areia
    if (typeof process.getuid === "function" && process.getuid() === 0) args.push("--no-sandbox");
    args.push("about:blank");
    const processo = spawn(exe, args, { stdio: ["ignore", "ignore", "pipe"] });
    const nav = new Navegador(processo, perfil);
    const endereco = await new Promise<string>((ok, erro) => {
      let saida = "";
      const tempo = setTimeout(() => erro(new Error(`O navegador não abriu em 30 s.\n${saida.slice(-800)}`)), 30000);
      processo.stderr?.on("data", (pedaco: Buffer) => {
        saida += pedaco.toString();
        const achado = saida.match(/DevTools listening on (ws:\/\/\S+)/);
        if (achado) {
          clearTimeout(tempo);
          ok(achado[1]);
        }
      });
      processo.on("exit", (codigo) => {
        clearTimeout(tempo);
        erro(new Error(`O navegador fechou sozinho (código ${codigo}).\n${saida.slice(-800)}`));
      });
    });
    const porta = new URL(endereco).port;
    let pagina: string | undefined;
    for (let i = 0; i < 50 && !pagina; i++) {
      try {
        const lista = (await (await fetch(`http://127.0.0.1:${porta}/json/list`)).json()) as Array<{ type: string; webSocketDebuggerUrl: string }>;
        pagina = lista.find((alvo) => alvo.type === "page")?.webSocketDebuggerUrl;
      } catch {
        // ainda abrindo
      }
      if (!pagina) await new Promise((r) => setTimeout(r, 200));
    }
    if (!pagina) throw new Error("O navegador abriu, mas sem página.");
    await nav.conectar(pagina);
    return nav;
  }

  private async conectar(endereco: string) {
    const ws = new WebSocket(endereco);
    this.ws = ws;
    await new Promise((ok, erro) => {
      ws.addEventListener("open", ok);
      ws.addEventListener("error", () => erro(new Error("Não consegui falar com o navegador.")));
    });
    ws.addEventListener("message", (evento) => {
      const msg = JSON.parse(String(evento.data)) as Resposta;
      if (msg.id !== undefined && this.pendentes.has(msg.id)) {
        const p = this.pendentes.get(msg.id)!;
        this.pendentes.delete(msg.id);
        if (msg.error) p.erro(new Error(msg.error.message));
        else p.ok(msg.result ?? {});
      } else if (msg.method) {
        for (const ouvir of this.ouvintes) ouvir(msg);
      }
    });
  }

  enviar(metodo: string, parametros: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    return new Promise((ok, erro) => {
      this.proximoId += 1;
      this.pendentes.set(this.proximoId, { ok, erro });
      this.ws!.send(JSON.stringify({ id: this.proximoId, method: metodo, params: parametros }));
    });
  }

  private esperarEvento(nome: string, limiteMs = 60000): Promise<void> {
    return new Promise((ok, erro) => {
      const tempo = setTimeout(() => erro(new Error(`O navegador demorou demais (${nome}).`)), limiteMs);
      const ouvir = (m: Resposta) => {
        if (m.method !== nome) return;
        clearTimeout(tempo);
        this.ouvintes = this.ouvintes.filter((o) => o !== ouvir);
        ok();
      };
      this.ouvintes.push(ouvir);
    });
  }

  /** Abre o arquivo e só volta quando fontes e imagens estiverem prontas. */
  async abrirPagina(url: string) {
    await this.enviar("Page.enable");
    const carregou = this.esperarEvento("Page.loadEventFired");
    await this.enviar("Page.navigate", { url });
    await carregou;
    await this.avaliar(
      "Promise.all([document.fonts.ready, ...Array.from(document.images).map((i) => i.decode().catch(() => null))]).then(() => true)",
    );
    // Uma volta a mais para o layout assentar depois das fontes
    await new Promise((r) => setTimeout(r, 300));
  }

  async avaliar<T = unknown>(expressao: string): Promise<T> {
    const r = (await this.enviar("Runtime.evaluate", { expression: expressao, awaitPromise: true, returnByValue: true })) as {
      result?: { value?: T };
      exceptionDetails?: { text?: string; exception?: { description?: string } };
    };
    if (r.exceptionDetails) throw new Error(`Erro na página: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
    return r.result?.value as T;
  }

  async pdf(paginas?: string): Promise<Buffer> {
    const r = (await this.enviar("Page.printToPDF", {
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: false,
      generateDocumentOutline: true,
      ...(paginas ? { pageRanges: paginas } : {}),
    })) as { data: string };
    return Buffer.from(r.data, "base64");
  }

  async fechar() {
    try {
      this.ws?.close();
    } catch {
      // já fechado
    }
    this.processo.kill();
    await new Promise((r) => setTimeout(r, 300));
    rmSync(this.perfil, { recursive: true, force: true });
  }
}

/** Quantas páginas tem um PDF (o Chromium escreve cada página como /Type /Page). */
export function contarPaginas(pdf: Buffer): number {
  return (pdf.toString("latin1").match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length;
}
