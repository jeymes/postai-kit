// Ícones do ebook, desenhados aqui (traço de 1,6 numa grade de 24). Usam a cor
// do texto em volta (currentColor), então a caixa decide a cor.

const tracos = (corpo: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${corpo}</svg>`;

export const ICONES = {
  // alvo com uma seta chegando
  pratica: tracos('<circle cx="11" cy="13" r="7.5"/><circle cx="11" cy="13" r="3.6"/><circle cx="11" cy="13" r=".6" fill="currentColor"/><path d="M11 13 19.5 4.5M16.5 4.5h3v3"/>'),
  // lâmpada
  dica: tracos('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2v.5h5v-.5c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3Z"/><path d="M12 7.5a3 3 0 0 0-3 3"/>'),
  // triângulo de alerta
  erro: tracos('<path d="M10.3 3.9 2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4.5"/><circle cx="12" cy="17" r=".7" fill="currentColor"/>'),
  // lápis
  exercicio: tracos('<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17l-1 3Z"/><path d="m14.5 7.5 3 3"/>'),
  // lista com marcadores
  resumo: tracos('<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2"/>'),
  // i num círculo
  nota: tracos('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".7" fill="currentColor"/>'),
  // caminho com pontos
  passos: tracos('<circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="6" r="2.2"/><path d="M8.2 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.8"/>'),
  // prancheta com visto
  teste: tracos('<rect x="5" y="4" width="14" height="17" rx="2.2"/><path d="M9 4V3h6v1"/><path d="m8.5 13 2.3 2.3L15.5 10.5"/>'),
  // calendário
  plano: tracos('<rect x="3.5" y="5" width="17" height="15.5" rx="2.2"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="m9 15 2 2 4-4"/>'),
  // número / gráfico subindo
  numero: tracos('<path d="M4 19.5h16"/><path d="M5 15.5 10 10l3.5 3.5L20 7"/><path d="M15.5 7H20v4.5"/>'),
  // play do YouTube
  play: tracos('<rect x="2.5" y="5" width="19" height="14" rx="4"/><path d="m10 9.2 5 2.8-5 2.8Z" fill="currentColor"/>'),
} as const;

/** Aspas grandes da citação (cheias). */
export const ASPAS = `<svg viewBox="0 0 48 36" aria-hidden="true"><path fill="currentColor" d="M0 36V22.4C0 9.9 6.2 2.4 18.4 0l2.2 4.6C13.8 6.5 10.6 10.5 10.3 16.6h9.1V36H0Zm27.6 0V22.4C27.6 9.9 33.8 2.4 46 0l2 4.6c-6.8 1.9-10 5.9-10.3 12h9.1V36H27.6Z"/></svg>`;

/** Estrela de quatro pontas (bônus e enfeites). */
export const BRILHO = `<svg viewBox="0 0 40 40" aria-hidden="true"><path fill="currentColor" d="M20 0c1.3 10.6 8.4 17.9 20 20-11.6 2.1-18.7 9.4-20 20-1.3-10.6-8.4-17.9-20-20C11.6 17.9 18.7 10.6 20 0Z"/></svg>`;

/** O visto da caixa de marcar, como imagem de fundo (cor passada em hex). */
export function vistoComoFundo(cor: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="m3.5 8.4 3 3 6-6.4" fill="none" stroke="${cor}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
}
