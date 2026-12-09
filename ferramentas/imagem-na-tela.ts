// Quanto tempo cada imagem fica SEGUIDA na tela no Documentario: a cena sem
// imagem continua a anterior, e a mesma foto em cenas seguidas também conta
// (09/12/2026: cidade.jpg ficou nas cenas 15 a 18 do Baruque, uns 35 s, e o
// conferir não avisava, porque só somava as cenas sem foto).

export type CenaNaTela = {
  foto?: string;
  video?: string;
  /** A cena tem imagem própria que não é foto (gráfico ou ícone do Infográfico) */
  propria?: boolean;
  quadros: number;
};

export type TrechoNaTela = { imagem: string; de: number; ate: number; segundos: number };

/**
 * Os trechos em que a mesma imagem fica na tela, cena após cena (de e ate são os
 * números das cenas, a partir de 1). A imagem própria (gráfico) vira um trecho
 * marcado com "#" e o número da cena, que não é foto e fica de fora dos avisos.
 */
export function trechosNaTela(cenas: CenaNaTela[], fps: number): TrechoNaTela[] {
  const trechos: TrechoNaTela[] = [];
  let atual: TrechoNaTela | undefined;
  cenas.forEach((cena, i) => {
    const n = i + 1;
    const imagem = cena.foto ?? cena.video ?? (cena.propria ? `#${n}` : atual?.imagem);
    // A 1ª cena sem imagem: nada na tela para contar
    if (!imagem) return;
    const segundos = cena.quadros / fps;
    if (atual && atual.imagem === imagem && atual.ate === n - 1) {
      atual.ate = n;
      atual.segundos += segundos;
    } else {
      atual = { imagem, de: n, ate: n, segundos };
      trechos.push(atual);
    }
  });
  return trechos;
}

/** Os trechos de foto (ou vídeo) que passam do limite, do mais longo para o mais curto */
export function trechosLongos(cenas: CenaNaTela[], fps: number, limiteSeg = 30): TrechoNaTela[] {
  return trechosNaTela(cenas, fps)
    .filter((t) => !t.imagem.startsWith("#") && t.segundos > limiteSeg)
    .sort((a, b) => b.segundos - a.segundos);
}
