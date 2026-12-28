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
};

// Mais de 3 minutos é vídeo longo (o do Canal dark); até 3, curto (Shorts)
const LIMITE_DO_CURTO = 180;

export function resumirDesempenho(
  videos: VideoDaRetencao[],
  formato: "longo" | "curto",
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
    `# O que já deu certo neste canal (os últimos vídeos ${formato === "longo" ? "longos" : "curtos"} do YouTube, do melhor para o pior)`,
    "",
    "Comparação do canal com ele mesmo, pelas views e pela retenção (os números ficam fora, regra do dono).",
    "",
    ...(mediana < 10
      ? [
          "ATENÇÃO: quase todos estes vídeos estão sendo pouco mostrados pelo YouTube. Não repita o jeito de agora: mude o tipo de história, o ângulo e a promessa do título, dentro do tema do canal.",
          "",
        ]
      : []),
    ...linhas,
    "",
    "Como usar: ache o que os FOI BEM têm em comum (o tipo de história, o ângulo, a promessa e a pergunta do título, o personagem pouco contado ou famoso) e o que os FOI FRACO têm em comum. As 5 ideias novas seguem o jeito dos que foram bem e fogem do jeito dos fracos. Nunca repita o tema de um vídeo que já saiu.",
    "",
  ].join("\n");
}
