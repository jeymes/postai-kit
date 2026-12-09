import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  concorrencia,
  dadosDaPagina,
  emAltaDoRss,
  falaDoAssunto,
  mesesDaIdade,
  numeroDeViews,
  palavrasDoAssunto,
  segundosDaDuracao,
  sugestoesDoAutocompletar,
  videosDaBusca,
  type VideoDaBusca,
} from "./temas-youtube.ts";

test("views no jeito da página em inglês", () => {
  assert.equal(numeroDeViews("30,539 views"), 30539);
  assert.equal(numeroDeViews("1.2M views"), 1_200_000);
  assert.equal(numeroDeViews("2.5K views · 1y ago"), 2500);
  assert.equal(numeroDeViews("1 view"), 1);
  assert.equal(numeroDeViews("No views"), 0);
  assert.equal(numeroDeViews("Estou aqui, 363 views, 4 hours ago - play Short"), 363);
  assert.equal(numeroDeViews("Matusalém, 2.5 million views, 1 year ago - play Short"), 2_500_000);
  assert.equal(numeroDeViews("x, 12 thousand views"), 12_000);
  assert.equal(numeroDeViews(undefined), null);
});

test("idade em meses, curta e por extenso", () => {
  assert.equal(mesesDaIdade("3y ago"), 36);
  assert.equal(mesesDaIdade("3 years ago"), 36);
  assert.equal(mesesDaIdade("Streamed 2 months ago"), 2);
  assert.equal(mesesDaIdade("2.5K views · 1y ago"), 12);
  assert.equal(mesesDaIdade("10 hours ago"), 0);
  assert.ok(Math.abs((mesesDaIdade("2w ago") ?? 0) - 0.47) < 0.01);
  assert.equal(mesesDaIdade("ontem"), null);
});

test("duração", () => {
  assert.equal(segundosDaDuracao("27:41"), 1661);
  assert.equal(segundosDaDuracao("1:02:03"), 3723);
  assert.equal(segundosDaDuracao("SHORTS"), null);
});

test("lê vídeos, shorts e o formato novo da página", () => {
  const html = `<script>var ytInitialData = ${JSON.stringify({
    contents: [
      {
        videoRenderer: {
          videoId: "a1",
          title: { runs: [{ text: "La Storia di Sansone" }] },
          ownerText: { runs: [{ text: "BibbiaToons" }] },
          viewCountText: { simpleText: "165 views" },
          publishedTimeText: { simpleText: "2y ago" },
          lengthText: { simpleText: "2:54" },
        },
      },
      { videoRenderer: { videoId: "a1", title: { runs: [{ text: "repetido" }] } } },
      {
        reelShelfRenderer: {
          items: [
            {
              shortsLockupViewModel: {
                overlayMetadata: { primaryText: { content: "Sansone e Dalila" }, secondaryText: { content: "2.5K views · 1y ago" } },
              },
            },
          ],
        },
      },
      { shortsLockupViewModel: { accessibilityText: "Matusalém viveu mesmo?, 1.2 million views, 3 months ago - play Short", overlayMetadata: {} } },
      {
        lockupViewModel: {
          contentId: "b2",
          contentType: "LOCKUP_CONTENT_TYPE_VIDEO",
          metadata: {
            lockupMetadataViewModel: {
              title: { content: "Sansone, la vera storia" },
              metadata: { contentMetadataViewModel: { metadataRows: [{ metadataParts: [{ text: { content: "12K views" } }, { text: { content: "3 months ago" } }] }] } },
            },
          },
        },
      },
    ],
  })};</script>`;
  const videos = videosDaBusca(dadosDaPagina(html));
  assert.equal(videos.length, 4);
  assert.deepEqual(videos[0], { id: "a1", titulo: "La Storia di Sansone", canal: "BibbiaToons", views: 165, idadeMeses: 24, duracaoSeg: 174, short: false });
  assert.deepEqual(videos[1], { titulo: "Sansone e Dalila", views: 2500, idadeMeses: 12, duracaoSeg: null, short: true });
  assert.deepEqual(videos[2], { titulo: "Matusalém viveu mesmo?", views: 1_200_000, idadeMeses: 3, duracaoSeg: null, short: true });
  assert.equal(videos[3].views, 12000);
  assert.equal(videos[3].idadeMeses, 3);
  assert.equal(dadosDaPagina("<html>sem dados</html>"), null);
});

test("o assunto do termo e os títulos que falam dele (plural, acento e língua)", () => {
  assert.deepEqual(palavrasDoAssunto("Por que Sansão perdeu a força?"), ["sans", "perd", "forc"]);
  assert.deepEqual(palavrasDoAssunto("caminhões abandonados"), ["caminho", "abandonad"]);
  const assunto = palavrasDoAssunto("a força de Sansão");
  assert.ok(falaDoAssunto("SANSÃO e a FORÇA que vinha de Deus", assunto));
  assert.ok(!falaDoAssunto("Davi e Golias", assunto));
  assert.ok(falaDoAssunto("Le forze di Sansone", palavrasDoAssunto("forza Sansone")));
});

const video = (titulo: string, views: number, idadeMeses: number, short = false): VideoDaBusca => ({ titulo, views, idadeMeses, duracaoSeg: short ? null : 600, short });

// Resultados de outros assuntos, como vêm na página (a leitura precisa de pelo menos 5)
const outros = [video("Receita de bolo", 5_000_000, 2), video("Futebol hoje", 80_000, 1), video("Música nova", 30_000, 3)];

test("lacuna: pouco vídeo sobre o assunto, mas o que existe é muito visto", () => {
  const c = concorrencia("caminhões abandonados na serra", [
    video("Caminhões abandonados na serra gaúcha", 900_000, 30),
    video("caminhoes abandonados serra do mar", 400_000, 20),
    ...outros,
  ]);
  assert.equal(c.disputam, 2);
  assert.equal(c.sinal, "LACUNA");
  assert.ok(c.nota >= 5, `nota ${c.nota}`);
});

test("batido: muitos vídeos recentes sobre o mesmo assunto", () => {
  const muitos = Array.from({ length: 16 }, (_, i) => video(`Davi e Golias parte ${i}`, 200_000, i < 9 ? 3 : 30));
  const c = concorrencia("Davi e Golias", muitos);
  assert.equal(c.sinal, "BATIDO");
  assert.ok(c.nota < 4, `nota ${c.nota}`);
});

test("canal de vídeo longo não conta o short novo como procura; o de shorts conta", () => {
  const videos = [video("Sansone e Dalila", 300, 140), video("Sansone e Dalila #shorts", 90_000, 0.5, true), ...outros];
  assert.equal(concorrencia("Sansone e Dalila", videos, "longo").procuraPorMes, 2);
  assert.equal(concorrencia("Sansone e Dalila", videos, "longo").sinal, "POUCA PROCURA");
  assert.equal(concorrencia("Sansone e Dalila", videos, "short").procuraPorMes, 90_000);
  assert.equal(concorrencia("Sansone e Dalila", videos, "short").sinal, "LACUNA");
});

test("short sem público não é concorrente, e um viral sozinho não puxa a procura", () => {
  const fracos = Array.from({ length: 14 }, (_, i) => video(`Matusalém ${i} #shorts`, 40, 6, true));
  const c = concorrencia("Matusalém", [...fracos, video("Matusalém viveu 969 anos", 3_000_000, 2, true), video("Matusalém", 20_000, 4, true)], "short");
  assert.equal(c.disputam, 2);
  assert.notEqual(c.sinal, "BATIDO");
  // média dos 3 mais vistos (1,5 mi e 5 mil por mês), não só o viral
  assert.equal(c.procuraPorMes, 752_500);
});

test("pergunta comprida: casa pelas palavras principais (sem LACUNA falsa)", () => {
  const c = concorrencia("por que Deus se arrependeu de ter feito o homem", [
    video("Deus se arrependeu de criar o homem?", 200_000, 5),
    video("Por que Deus se arrependeu? Gênesis 6", 150_000, 8),
    ...outros,
  ]);
  assert.equal(c.disputam, 2);
});

test("ângulo que ninguém fez num assunto que o público vê: lacuna", () => {
  const c = concorrencia("o que aconteceu com Sansão", [
    video("A história de Sansão", 600_000, 24),
    video("Sansão e Dalila", 300_000, 60),
    video("Davi e Golias", 900_000, 10),
    ...outros,
  ]);
  assert.equal(c.disputam, 0);
  assert.equal(c.vizinhos, 2);
  assert.equal(c.sinal, "LACUNA");
  assert.equal(c.procuraPorMes, 7_500);
});

test("inexplorado, pouca procura e leitura que falhou", () => {
  assert.equal(concorrencia("ferrovia do diabo em italiano", [video("Outra coisa", 10, 1), ...outros, video("Mais uma", 5, 1)]).sinal, "INEXPLORADO");
  assert.equal(concorrencia("selos raros", [video("Selos raros do Brasil", 300, 60), ...outros, video("Mais uma", 5, 1)]).sinal, "POUCA PROCURA");
  // Poucos resultados ou views sem ler: não dá sinal (antes virava POUCA PROCURA falso)
  assert.equal(concorrencia("selos raros", [video("Selos raros", 300_000, 6)]).sinal, "LEITURA FALHOU");
  const semViews = Array.from({ length: 6 }, (_, i): VideoDaBusca => ({ titulo: `Selos raros ${i}`, views: null, idadeMeses: null, duracaoSeg: null, short: true }));
  assert.equal(concorrencia("selos raros", semViews).sinal, "LEITURA FALHOU");
});

test("autocompletar e Google Trends", () => {
  assert.deepEqual(sugestoesDoAutocompletar(["storia di", ["storia di roma", "storia di venezia"], [], {}]), ["storia di roma", "storia di venezia"]);
  assert.deepEqual(sugestoesDoAutocompletar({}), []);
  const xml =
    "<rss><channel><item><title>Sanremo 2027</title><ht:approx_traffic>50000+</ht:approx_traffic><ht:news_item><ht:news_item_title><![CDATA[I big di Sanremo &amp; i giovani]]></ht:news_item_title></ht:news_item></item><item><title>Meteo</title><ht:approx_traffic>2000+</ht:approx_traffic></item></channel></rss>";
  assert.deepEqual(emAltaDoRss(xml), [
    { busca: "Sanremo 2027", trafego: "50000+", noticias: ["I big di Sanremo & i giovani"] },
    { busca: "Meteo", trafego: "2000+", noticias: [] },
  ]);
});
