// Transforma as 3 a 5 cores da marca nos papéis que o desenho do ebook usa:
// tinta (fundo escuro da capa e das aberturas), principal, destaque, extra e papel,
// cada um com a versão clara (fundo de caixa) e a versão para texto (que passa no
// contraste). Assim qualquer paleta funciona sem ninguém escolher cor à mão.

export type Rgb = [number, number, number];

export function hexParaRgb(hex: string): Rgb {
  const limpo = hex.trim().replace(/^#/, "");
  const cheio = limpo.length === 3 ? limpo.split("").map((c) => c + c).join("") : limpo;
  if (!/^[0-9a-fA-F]{6}$/.test(cheio)) throw new Error(`Cor inválida: "${hex}" (use #RRGGBB)`);
  return [0, 2, 4].map((i) => parseInt(cheio.slice(i, i + 2), 16)) as Rgb;
}

export function rgbParaHex([r, g, b]: Rgb): string {
  return "#" + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("").toUpperCase();
}

/** Luminância relativa (WCAG 2). */
export function luminancia(hex: string): number {
  const canal = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = hexParaRgb(hex);
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
}

export function contraste(a: string, b: string): number {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/** Mistura a cor `a` com a `b`: t = 0 é só `a`, t = 1 é só `b`. */
export function misturar(a: string, b: string, t: number): string {
  const ca = hexParaRgb(a);
  const cb = hexParaRgb(b);
  return rgbParaHex(ca.map((v, i) => v + (cb[i] - v) * t) as Rgb);
}

export function saturacao(hex: string): number {
  const [r, g, b] = hexParaRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return 0;
  return l > 0.5 ? (max - min) / (2 - max - min) : (max - min) / (max + min);
}

export function matiz(hex: string): number {
  const [r, g, b] = hexParaRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 0;
  const d = max - min;
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  return h;
}

/** Escurece (ou clareia) `cor` na direção de `rumo` até ter o contraste pedido sobre `fundo`. */
export function garantirContraste(cor: string, fundo: string, minimo: number, rumo?: string): string {
  if (contraste(cor, fundo) >= minimo) return cor;
  const alvo = rumo ?? (luminancia(fundo) > 0.4 ? "#000000" : "#FFFFFF");
  for (let t = 0.05; t <= 1; t += 0.05) {
    const tentativa = misturar(cor, alvo, t);
    if (contraste(tentativa, fundo) >= minimo) return tentativa;
  }
  return alvo;
}

/** Branco ou a tinta, o que ler melhor sobre `fundo`. */
export function textoSobre(fundo: string, escuro: string): string {
  return contraste("#FFFFFF", fundo) >= contraste(escuro, fundo) ? "#FFFFFF" : escuro;
}

export type Tom = {
  /** a cor como veio (ou derivada) */
  cor: string;
  /** para texto e ícone sobre o papel: passa no contraste 4,5 */
  texto: string;
  /** fundo suave de caixa */
  claro: string;
  /** borda e detalhes sobre o claro */
  medio: string;
  /** texto sobre a cor cheia */
  sobre: string;
};

export type Paleta = {
  /** fundo escuro da capa, das aberturas e da quarta capa */
  tinta: string;
  /** a tinta um pouco mais clara, para degradês */
  tinta2: string;
  /** texto corrido */
  texto: string;
  textoSuave: string;
  /** fundo das páginas de texto (quase branco) */
  papel: string;
  /** fundo das páginas coloridas (introdução, fim) */
  papel2: string;
  linha: string;
  principal: Tom;
  destaque: Tom;
  extra: Tom;
  /** cor clara para usar sobre a tinta (números, detalhes) */
  luzSobreTinta: string;
};

function tom(cor: string, papel: string, tinta: string): Tom {
  const texto = garantirContraste(cor, papel, 4.5, tinta);
  return {
    cor,
    texto,
    claro: misturar(papel, cor, 0.11),
    medio: misturar(papel, cor, 0.32),
    sobre: textoSobre(cor, tinta),
  };
}

/**
 * As cores na ordem em que a marca listou. A principal é a primeira cor "do meio"
 * (nem quase preta, nem quase branca); a tinta é a mais escura (ou uma sombra da
 * principal, se nenhuma for escura); o papel é uma cor quase branca da marca, se
 * houver, ou um branco com um toque da principal.
 */
export function derivarPaleta(cores: string[]): Paleta {
  if (cores.length === 0) throw new Error("A marca precisa de pelo menos 1 cor.");
  const lista = cores.map((c) => rgbParaHex(hexParaRgb(c)));
  const doMeio = lista.filter((c) => {
    const l = luminancia(c);
    return l >= 0.03 && l <= 0.8;
  });
  const principal = doMeio[0] ?? lista[0];

  const maisEscura = [...lista].sort((a, b) => luminancia(a) - luminancia(b))[0];
  // Se nem a mais escura é escura (paleta toda clara), a tinta sai da principal
  const base = luminancia(maisEscura) <= 0.2 ? maisEscura : principal;
  let tinta = base;
  // Escura o bastante para texto branco grande e para virar fundo de capa
  for (let t = 0.1; luminancia(tinta) > 0.03 && t <= 0.95; t += 0.05) tinta = misturar(base, "#05060A", t);

  const quaseBranca = lista.find((c) => luminancia(c) > 0.85);
  const papel = quaseBranca ? misturar("#FFFFFF", quaseBranca, 0.6) : misturar("#FFFFFF", principal, 0.025);
  const papel2 = misturar(papel, principal, 0.07);

  // Destaque e extra: as outras cores do meio (ou claras, como um amarelo), na ordem da marca
  const restantes = lista.filter((c) => c !== principal && c !== maisEscura && c !== quaseBranca);
  const destaque = restantes[0] ?? girarMatiz(principal, 150);
  // Sem terceira cor: um tom quente vizinho do destaque (serve para "erro comum")
  const extra = restantes[1] ?? girarMatiz(destaque, -34);

  const texto = luminancia(tinta) < 0.02 ? tinta : misturar(tinta, "#05060A", 0.4);
  const textoSuave = garantirContraste(misturar(texto, papel, 0.38), papel, 4.6, texto);
  return {
    tinta,
    tinta2: misturar(tinta, principal, 0.35),
    texto,
    textoSuave,
    papel,
    papel2,
    linha: misturar(papel, texto, 0.14),
    principal: tom(principal, papel, tinta),
    destaque: tom(destaque, papel, tinta),
    extra: tom(extra, papel, tinta),
    luzSobreTinta: garantirContraste(destaque, tinta, 4.5, "#FFFFFF"),
  };
}

function girarMatiz(hex: string, graus: number): string {
  // Converte para HSL, gira e volta
  const [r, g, b] = hexParaRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const s = saturacao(hex);
  const h = (((matiz(hex) + graus) % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r1, g1, b1] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return rgbParaHex([(r1 + m) * 255, (g1 + m) * 255, (b1 + m) * 255]);
}

/** "#7C5CFF" com transparência, para degradês no CSS. */
export function rgba(hex: string, alfa: number): string {
  const [r, g, b] = hexParaRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alfa})`;
}
