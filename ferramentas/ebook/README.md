# Ebook do canal (`npm run ebook`)

Gera um ebook em PDF (A5) com cara de produto pago: capa sangrando até a borda, folha de rosto,
créditos, sumário com o número das páginas, abertura colorida em cada capítulo, caixas com ícones,
teste com pontuação, plano de 30 dias, página de despedida com QR do canal e quarta capa.

Quem escreve **só cuida do texto**, num arquivo Markdown. O desenho é sempre o mesmo e se adapta
sozinho às cores da marca (qualquer paleta: o contraste do texto é conferido por conta própria).
Nunca escreva HTML nem CSS para o ebook.

## Comando

```bash
npm run ebook -- --conteudo ebook.md --marca marca.json --saida out/ebook/ebook.pdf --folha --capa --produto
```

| Opção | O que faz |
| --- | --- |
| `--conteudo` | o texto (Markdown, formato abaixo) |
| `--marca` | o JSON com nome, cores e imagens (formato abaixo) |
| `--saida` | onde salvar o PDF (padrão: `ebook.pdf` ao lado do conteúdo) |
| `--folha` | todas as páginas numa imagem só (`<saida>-folha.png`): o jeito mais rápido de conferir |
| `--previas 1,3,8-10` | PNG de páginas escolhidas em `<saida>-previas/` (`todas` = todas) |
| `--capa` | a capa em PNG grande (`<saida>-capa.png`), para a página de venda (Cakto, Kiwify) |
| `--produto` | a imagem do produto na loja: JPG quadrado 1200x1200 (`<saida>-produto.jpg`), o livro em pé sobre a cor da marca |
| `--html` | guarda o HTML usado (`<saida>.html`), só para depurar |

No fim, o comando lista **avisos** (imagem que faltou, capítulo sem promessa, caixa com nome errado,
título longo demais para a capa). Leia e corrija antes de entregar.

O navegador é o da variável `KIT_NAVEGADOR` (na nuvem: `source ferramentas/nuvem.sh` antes) ou o
que o Remotion baixa. As fontes (Fraunces, Source Serif 4 e Manrope, licença SIL OFL) vêm na pasta
`fontes/`: não precisa de internet. As prévias em PNG usam `pdftoppm` (Linux: `poppler-utils`),
`mutool` ou, no Mac, o `swift`; sem nenhum deles o PDF sai do mesmo jeito.

**Confira sempre a folha** (`--folha`) antes de entregar: capa, aberturas e páginas sem buraco.

## marca.json

```json
{
  "canal": "Cérebro em Cena",
  "cores": ["#1E1B4B", "#7C5CFF", "#FBBF24", "#F472B6"],
  "voz": "próxima, didática, frases curtas",
  "logo": "imagens/logo.png",
  "capa": "imagens/capa.png",
  "imagens": ["imagens/cap1.png", "imagens/cap2.png", "imagens/cap3.png"],
  "youtube": "https://www.youtube.com/@cerebroemcena"
}
```

- **cores**: de 2 a 5, em `#RRGGBB`, na ordem de importância. A primeira cor "do meio" (nem quase
  preta, nem quase branca) vira a principal; a mais escura vira o fundo da capa e das aberturas (se
  nenhuma for escura, sai uma sombra da principal); uma cor quase branca vira o papel; as outras viram
  destaque (números, detalhes) e extra (caixa de "erro comum").
- **capa**: imagem vertical (2:3), de preferência gerada por IA, com o assunto no meio ou no alto: a
  parte de baixo fica escura para o título. Sem capa, entra um desenho abstrato nas cores da marca.
- **imagens**: uma por abertura de capítulo, na ordem (capítulos e bônus). Deitadas ou quadradas.
  Faltando, entra o desenho abstrato.
- **logo**: quadrado; aparece redondo. **youtube**: vira link e QR code na despedida e na quarta capa.
- Os caminhos são relativos ao `marca.json`. `voz` é só referência para quem escreve.

## O texto (Markdown)

### Cabeçalho

```markdown
---
titulo: Mente em *Ordem*
subtitulo: O guia prático de 30 dias para criar hábitos que ficam.
autor: Cérebro em Cena
ano: 2027
selo: Guia prático · 30 dias
promessa: Pequenas mudanças, feitas todo dia, transformam a forma como você pensa. (vai na quarta capa)
edicao: 1ª edição, janeiro de 2027
epigrafe: Nós somos o que fazemos repetidamente.
epigrafe_autor: Will Durant
---
```

Só `titulo` é obrigatório. A palavra entre `*asteriscos*` no título sai em itálico na cor de destaque.
Título com até ~24 letras fica melhor na capa; o resto vai no subtítulo. Opcionais: `aviso` (texto
legal dos créditos), `despedida` (texto da página final; `nao` tira a página), `titulo_da_despedida`,
`rotulo_da_capa` (padrão "Ebook"), `rotulo_da_quarta`.

### Seções

Cada `# Título` começa uma seção numa página nova. Logo abaixo, linhas de opção (sem linha em branco
antes delas):

```markdown
# Hábitos: como criar o que dura
promessa: Um método simples para começar pequeno e não parar na segunda semana.
```

| Opção | Valores |
| --- | --- |
| `tipo:` | `capitulo` (padrão: abertura colorida com número), `intro` (página clara colorida, sem número: "Antes de começar"), `bonus` (abertura com estrela em vez de número), `final` (como intro, para o fim) |
| `promessa:` | a frase da abertura e do sumário (obrigatória nos capítulos) |
| `rotulo:` | o texto pequeno acima do título (padrão: "Capítulo um", "Antes de começar", "Bônus", "Para terminar") |
| `imagem:` | imagem só desta abertura (senão vem da lista da marca) |

Dentro da seção: `## Subtítulo` (numerado 2.1, 2.2… e listado na abertura do capítulo) e
`### Título menor`. O primeiro parágrafo do capítulo sai maior, com letra capitular.

### Texto comum

- `**negrito**`, `*itálico*`, `==marca-texto==`, `[link](https://...)`, aspas retas viram “curvas”.
- `___` (três ou mais sublinhados) vira uma lacuna para escrever. `\*` escreve o caractere sem efeito.
- Listas com `- item`; numeradas com `1. item` (viram passos com o número na bolinha).
- Checklist: `- [ ] item` (caixinha vazia) e `- [x] item` (marcada).
- Tabela no formato do GitHub (`| A | B |` e `| --- | :-: |`). Até 4 colunas cabem bem no A5.
- Imagem: `![legenda](caminho.png)` (relativo ao arquivo do texto).
- `> texto` é uma citação simples; `---` sozinho é um enfeite de separação; `[[quebra]]` força página nova.

### Caixas

Abrem com `:::tipo Título opcional` e fecham com `:::` sozinho na linha. Dentro vale todo o texto
comum. As linhas `chave: valor` logo depois da abertura são opções.

| Caixa | Para quê | Opções |
| --- | --- | --- |
| `:::pratica` | "Na prática": um passo concreto | |
| `:::dica` | dica curta | |
| `:::erro` | "Erro comum" | |
| `:::exercicio` | exercício com linhas para escrever | `linhas: 4` (padrão 4, 0 tira) |
| `:::resumo` | "Em resumo" no fim do capítulo (caixa escura) | |
| `:::nota` | observação neutra (ex.: aviso de saúde) | |
| `:::citacao` | citação grande | `autor: Nome` |
| `:::numero 40%` | número grande com uma frase ao lado | `rotulo: das ações do dia` |
| `:::passos Título` | lista numerada em passos grandes | |
| `:::teste Título` | teste com pontuação (abaixo) | `escala:` |
| `:::plano Título` | plano de dias com caixinhas (abaixo) | |
| pratica, dica, erro, exercicio, resumo, nota | | `rotulo:` troca o texto pequeno ("Na prática", "Dica"...) |

Teste com pontuação: cada `- frase` é uma pergunta; `resultado DE-ATE: texto` são as faixas. A
escala padrão é `Nunca=0 | Às vezes=1 | Sempre=2`.

```markdown
:::teste Como está o seu foco?
escala: Nunca=0 | Às vezes=1 | Sempre=2
Marque como cada frase descreve a sua última semana.
- Pego o celular nos primeiros 10 minutos do dia.
- Começo uma tarefa e, em minutos, estou em outra.
resultado 0-1: Foco em boa forma.
resultado 2-4: Foco em alerta. Comece pelo capítulo 4.
:::
```

Plano: `## Grupo` separa as semanas; cada dia é `N. tarefa` (ou `- tarefa`, numerado em sequência).

```markdown
:::plano Seus 30 dias
## Semana 1 · Observar
1. Anote três coisas que você faz no piloto automático.
2. Veja quanto tempo de tela teve ontem.
## Semana 2 · Começar pequeno
8. Faça o hábito minúsculo e marque no calendário.
:::
```

## Para a página fluir bem

- Capítulos de 2 a 5 páginas, com 2 a 4 `##` cada (a abertura lista até 6).
- Varie as caixas: no máximo 2 seguidas; termine cada capítulo com `:::exercicio` e/ou `:::resumo`.
- Parágrafos de 2 a 5 linhas. Tabelas e caixas não se partem; se forem enormes, partem com o
  cabeçalho repetido.
- Um teste e um plano no máximo por ebook ficam melhores que vários.

Exemplo completo: [`exemplo/ebook.md`](exemplo/ebook.md) com [`exemplo/marca.json`](exemplo/marca.json):

```bash
npm run ebook -- --conteudo ferramentas/ebook/exemplo/ebook.md --marca ferramentas/ebook/exemplo/marca.json --saida out/ebook-exemplo/ebook.pdf --folha
```
