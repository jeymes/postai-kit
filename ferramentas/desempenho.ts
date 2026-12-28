// O que já deu certo no canal (28/12/2026): antes de a cacadora-de-temas
// escolher os próximos temas, o kit lê os últimos vídeos do YouTube do canal
// (ver_retencao, pela YouTube Analytics API) e escreve canais/<canal>/desempenho.md
// com cada título marcado como "foi bem", "no meio" ou "foi fraco", comparando o
// canal com ele mesmo. A caçadora repete o jeito dos que foram bem e foge do jeito
// dos fracos. Sem nenhum número do YouTube no arquivo (regra do dono): só a ordem.

export type VideoDaRetencao = {
  titulo: string | null;
  duracaoSeg: number | null;
  visualizacoes: number | null;
  comparadoAParecidos?: string;
  // "35% nos 30 s iniciais" (ver_retencao)
  saiuNoGancho?: string;
  // O que estava sendo falado no gancho (vídeos feitos pela equipe)
  falaDoGancho?: string[];
};

// Mais de 3 minutos é vídeo longo (o do Canal dark); até 3, curto (Shorts)
const LIMITE_DO_CURTO = 180;

export function resumirDesempenho(
  videos: VideoDaRetencao[],
  formato: "longo" | "curto",
  rede: "YouTube" | "Instagram" = "YouTube",
): string {
  const doFormato = videos.filter(
    (
      v,
    ): v is VideoDaRetencao & {
      titulo: string;
      duracaoSeg: number;
      visualizacoes: number;
    } =>
      !!v.titulo &&
      typeof v.duracaoSeg === "number" &&
      typeof v.visualizacoes === "number" &&
      (formato === "longo"
        ? v.duracaoSeg > LIMITE_DO_CURTO
        : v.duracaoSeg <= LIMITE_DO_CURTO),
  );
  // Com menos de 3 vídeos não há comparação que preste
  if (doFormato.length < 3) return "";
  const ordem = [...doFormato].sort(
    (a, b) => b.visualizacoes - a.visualizacoes,
  );
  const terco = Math.max(1, Math.floor(ordem.length / 3));
  const mediana = ordem[Math.floor(ordem.length / 2)].visualizacoes;
  const linhas = ordem.map((v, i) => {
    // "Quase não foi mostrado": bem abaixo do resto do canal, o YouTube não entregou
    const sumiu = v.visualizacoes < Math.max(10, mediana / 5);
    const rotulo =
      i < terco && !sumiu
        ? "FOI BEM"
        : i >= ordem.length - terco || sumiu
          ? "FOI FRACO"
          : "no meio";
    const extra = [
      sumiu ? "o YouTube quase não mostrou" : "",
      v.comparadoAParecidos === "acima"
        ? "prendeu mais que vídeos parecidos"
        : "",
      v.comparadoAParecidos === "abaixo"
        ? "prendeu menos que vídeos parecidos"
        : "",
    ].filter(Boolean);
    return `- ${rotulo}: ${v.titulo}${extra.length ? ` (${extra.join("; ")})` : ""}`;
  });
  return [
    `# O que já deu certo neste canal (os últimos vídeos ${formato === "longo" ? "longos" : "curtos"} do ${rede}, do melhor para o pior)`,
    "",
    "Comparação do canal com ele mesmo, pelas views e pela retenção (os números ficam fora, regra do dono).",
    "",
    ...(mediana < 10
      ? [
          `ATENÇÃO: quase todos estes vídeos estão sendo pouco mostrados pelo ${rede}. Não repita o jeito de agora: mude o tipo de história, o ângulo e a promessa do título, dentro do tema do canal.`,
          "",
        ]
      : []),
    ...linhas,
    "",
    "Como usar: ache o que os FOI BEM têm em comum (o tipo de história, o ângulo, a promessa e a pergunta do título, o personagem pouco contado ou famoso) e o que os FOI FRACO têm em comum. As 5 ideias novas seguem o jeito dos que foram bem e fogem do jeito dos fracos. Nunca repita o tema de um vídeo que já saiu.",
    "",
  ].join("\n");
}

// O começo dos vídeos (28/12/2026): os vídeos longos perdiam de 25% a 45% do
// público nos 30 s iniciais. Todo dia, a roteirista recebe na pauta-de-hoje.md
// os começos que mais prenderam e os que mais perderam gente (a fala do gancho
// de cada um), para escrever o gancho de hoje no jeito dos que prenderam.
// Sem números do YouTube: só a ordem.
export function resumirComeco(
  videos: VideoDaRetencao[],
  formato: "longo" | "curto",
): string {
  const comFala = videos
    .map((v) => ({
      v,
      perda: Number(
        /^(\d+(?:[.,]\d+)?)%/
          .exec(v.saiuNoGancho ?? "")?.[1]
          ?.replace(",", "."),
      ),
      fala: (v.falaDoGancho ?? []).join(" ").replace(/\s+/g, " ").trim(),
    }))
    .filter(
      (x) =>
        !!x.v.titulo &&
        typeof x.v.duracaoSeg === "number" &&
        (formato === "longo"
          ? x.v.duracaoSeg > LIMITE_DO_CURTO
          : x.v.duracaoSeg <= LIMITE_DO_CURTO) &&
        Number.isFinite(x.perda) &&
        !!x.fala,
    )
    .sort((a, b) => a.perda - b.perda);
  // Com menos de 3 começos não há comparação que preste
  if (comFala.length < 3) return "";
  const quantos = comFala.length >= 6 ? 2 : 1;
  const linha = (x: (typeof comFala)[number]) =>
    `- "${x.v.titulo}": começava com "${x.fala.slice(0, 300)}"`;
  const segundos = formato === "longo" ? "30 s" : "3 s";
  return [
    `## O começo dos últimos vídeos (o que prendeu e o que perdeu gente nos ${segundos} iniciais, pelo YouTube)`,
    "",
    "PRENDERAM MAIS:",
    ...comFala.slice(0, quantos).map(linha),
    "",
    "PERDERAM MAIS GENTE:",
    ...comFala.slice(-quantos).reverse().map(linha),
    "",
    `Como usar: compare os dois grupos (promessa logo na primeira frase? pergunta? fato forte? rodeio ou apresentação antes do assunto?) e escreva o gancho de hoje no jeito dos que prenderam. Nos ${segundos} iniciais, nada de apresentar o canal nem de contexto antes do assunto.`,
    "",
  ].join("\n");
}

// Os campeões do canal (28/12/2026): os vídeos que foram bem acima do resto, de
// todos os que já saíram (ver_campeoes). A caçadora faz irmãos deles e a
// roteirista copia o jeito do começo. Sem números do YouTube no arquivo.
export type Campeao = {
  titulo: string;
  formato: "longo" | "curto";
  comeco?: string[];
};

export function resumirCampeoes(
  campeoes: Campeao[],
  formato: "longo" | "curto",
  para: "caçadora" | "roteirista",
): string {
  const doFormato = campeoes.filter((c) => c.formato === formato);
  if (doFormato.length === 0) return "";
  const linhas = doFormato.map(
    (c, i) =>
      `${i + 1}. "${c.titulo}"${c.comeco?.length ? `\n   Começava assim: "${c.comeco.join(" ").replace(/\s+/g, " ").slice(0, 400)}"` : ""}`,
  );
  return [
    `${para === "caçadora" ? "#" : "##"} Os campeões do canal (os vídeos ${formato === "longo" ? "longos" : "curtos"} que foram bem acima do resto, de todos os que já saíram, do melhor para o pior)`,
    "",
    ...linhas,
    "",
    para === "caçadora"
      ? 'Como usar: veja o tipo de assunto, a promessa do título e o jeito do começo de cada campeão. 2 das 5 ideias são irmãs de campeões diferentes: outro tema, nunca feito no canal, com o mesmo tipo de assunto e a mesma promessa. No "porque", comece com IRMÃO DE CAMPEÃO: "<título>".'
      : "Como usar: o começo de hoje segue o jeito dos campeões (a imagem, o fato que surpreende, a pergunta), com o assunto de hoje. Nunca copie as frases.",
    "",
  ].join("\n");
}
