// Fala direto com o /mcp do Postaí, com a chave em POSTAI_CHAVE: o caminho da
// rotina na nuvem, que não tem o conector instalado (POSTAI_URL troca o
// endereço; o padrão é o do Postaí). Usado pelo aprovar e pelo canal.

import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const URL_DO_POSTAI = process.env.POSTAI_URL || "https://postaiwebapp.online/mcp";

// O passe do Postaí: a cada vídeo, o Postaí manda no pedido um acesso de 12 horas
// só desta conta, e a coordenadora grava em ~/.postai-passe. Com ele, o ambiente
// da rotina não precisa de chave. Se existir, vale mais que a POSTAI_CHAVE.
const PASSE = join(homedir(), ".postai-passe");
if (existsSync(PASSE)) {
  const passe = readFileSync(PASSE, "utf8").trim();
  if (/^pta\.[A-Za-z0-9]+\.[A-Za-z0-9_-]+$/.test(passe)) process.env.POSTAI_CHAVE = passe;
}

// De qual canal é esta rotina: a Animação (padrão), o Canal dark ou os
// Carrosséis. A rotina grava "dark" ou "carrossel" no arquivo .postai-canal (ou
// POSTAI_CANAL), e todas as ferramentas dos canais passam a falar com ele.
const CANAL = (process.env.POSTAI_CANAL || (existsSync(".postai-canal") ? readFileSync(".postai-canal", "utf8") : "")).trim();
const FERRAMENTAS_DOS_CANAIS = new Set([
  "ver_canal_animado",
  "ver_episodios",
  "registrar_episodio",
  "ver_marca",
  "contar_andamento",
  "conferir_parada",
  "anotar_limite_do_kit",
  "anotar_aprendizado",
  "salvar_canal_animado",
  "ver_ajustes",
  "por_para_aprovacao",
  "ver_pauta",
  "salvar_pauta",
  "pegar_da_pauta",
  "guardar_ponto",
  "retomar_ponto",
  "ver_estrategia",
  "salvar_estrategia",
  "registrar_plateia",
  "adiar_na_pauta",
]);

export function exigirChave() {
  if (process.env.POSTAI_CHAVE) return;
  console.error("Falta o acesso ao Postaí: grave o passe que veio no pedido (printf '%s' '<passe>' > ~/.postai-passe) ou ponha a chave em POSTAI_CHAVE.");
  process.exit(1);
}

let id = 0;

/** Chama uma ferramenta do conector e devolve o texto da resposta. */
export async function ferramenta(nome: string, args: Record<string, unknown> = {}) {
  const resposta = await fetch(URL_DO_POSTAI, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      Authorization: `Bearer ${process.env.POSTAI_CHAVE}`,
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: ++id,
      method: "tools/call",
      params: { name: nome, arguments: (CANAL === "dark" || CANAL === "carrossel") && FERRAMENTAS_DOS_CANAIS.has(nome) ? { ...args, canal: CANAL } : args },
    }),
  });
  if (resposta.status === 401) throw new Error("O Postaí recusou a chave. Crie outra em Criar com o Claude > Conectar.");
  if (!resposta.ok) throw new Error(`O Postaí respondeu ${resposta.status} em ${nome}.`);
  const corpo = (await resposta.json()) as {
    result?: { content?: Array<{ text?: string }>; isError?: boolean };
    error?: { message: string };
  };
  if (corpo.error) throw new Error(`${nome}: ${corpo.error.message}`);
  const texto = corpo.result?.content?.[0]?.text ?? "";
  if (corpo.result?.isError) throw new Error(`${nome}: ${texto}`);
  return texto;
}
