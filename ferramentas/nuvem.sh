# Prepara o terminal para rodar o kit numa máquina na nuvem (rotina do Claude
# Code), que sai para a internet por um proxy com certificado próprio.
# No seu computador não precisa: lá tudo funciona sem isso.
#
# Uso, antes dos outros comandos:  source ferramentas/nuvem.sh

# Certificado do proxy: o primeiro que existir
for ca in "$NODE_EXTRA_CA_CERTS" "$SSL_CERT_FILE" /root/.ccr/ca-bundle.crt /etc/ssl/certs/ca-certificates.crt; do
  if [ -n "$ca" ] && [ -f "$ca" ]; then
    export NODE_EXTRA_CA_CERTS="$ca" SSL_CERT_FILE="$ca" REQUESTS_CA_BUNDLE="$ca"
    break
  fi
done

# O Node só usa o proxy com esta variável
export NODE_USE_ENV_PROXY=1

# O Chromium da máquina já confia no certificado do proxy; o que o Remotion
# baixa não (e as fontes do Google não carregam)
if [ -z "$KIT_NAVEGADOR" ]; then
  for nav in /opt/pw-browsers/chromium "$(command -v chromium)" "$(command -v chromium-browser)" "$(command -v google-chrome)"; do
    if [ -n "$nav" ] && [ -f "$nav" ] && [ -x "$nav" ]; then
      export KIT_NAVEGADOR="$nav"
      break
    fi
  done
fi

# Só na nuvem: a máquina pede "faça commit e push" a cada pausa da rotina quando o
# git vê mudanças, e cada pedido custa uma volta com o contexto inteiro (08/12/2026:
# dezenas por execução). O que a rotina gera fica fora do git só nesta cópia
# (.git/info/exclude), sem mudar o repositório nem o kit do computador.
if [ -d /root/.ccr ] || [ -n "$CLAUDE_CODE_REMOTE" ]; then
  kit_git=$(git rev-parse --git-dir 2>/dev/null)
  if [ -n "$kit_git" ] && ! grep -qs "postai-rotina" "$kit_git/info/exclude"; then
    mkdir -p "$kit_git/info"
    printf '%s\n' "# postai-rotina: o que cada execução gera" "/conteudo/2*-*.json" "/conteudo/ajuste-*.json" \
      "/canais/*/" "/public/fotos/" "/public/marca/*" >> "$kit_git/info/exclude"
    # O npm run canal reescreve a marca com o logo do canal (o arquivo continua no kit)
    git -C "$(git rev-parse --show-toplevel)" update-index --skip-worktree marca/marca.json 2>/dev/null || true
  fi
fi

echo "Nuvem: proxy=${HTTPS_PROXY:+sim} certificado=${NODE_EXTRA_CA_CERTS:-nenhum} navegador=${KIT_NAVEGADOR:-o do Remotion}"
