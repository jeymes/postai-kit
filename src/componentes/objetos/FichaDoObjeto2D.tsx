import React from "react";
import { AbsoluteFill } from "remotion";
import { estiloDe, type Fundo, type Modelo } from "../../estilos/registro";
import { FiltrosDosEstilos } from "../../estilos/filtros";
import { resolverCenario } from "../cenarios/Cenarios";
import { ELENCO } from "../personagens/elenco";
import { MaoDoObjetoContexto } from "../personagens/movimento";
import { fontes } from "../../nucleo/marca";
import { ApoioAoLado, DesenhoDoApoio, ObjetoNaMaoContexto } from "./ObjetosDeApoio";
import { ObjetosProprios2dContexto } from "./DesenhoDoObjeto2D";
import { apoioDe, caixaNaMao, objeto2dSchema, type Objeto2D } from "./objeto2d";

// A ficha de um objeto 2D criado pela equipe (09/12/2026), para a modeladora conferir
// antes de gravar na biblioteca: o objeto na mão de uma pessoa, ao lado dela (na
// mesinha, no chão ou no cabideiro) e no selo redondo da ilustração, em 8 estilos
// (4 por página). O npm run objeto tira as 2 páginas com um navegador só.

const PAGINAS: Record<1 | 2, Array<{ modelo: Modelo; fundo: Fundo }>> = {
  1: [
    { modelo: "chapado", fundo: "claro" },
    { modelo: "quadrinhos", fundo: "claro" },
    { modelo: "giz", fundo: "noite" },
    { modelo: "neon", fundo: "noite" },
  ],
  2: [
    { modelo: "liso", fundo: "noite" },
    { modelo: "massinha", fundo: "claro" },
    { modelo: "palito", fundo: "claro" },
    { modelo: "chapado", fundo: "noite" },
  ],
};

const ateli = resolverCenario("atelie");

/** Uma célula: o estilo inteiro em 1080 x 1920, reduzido à metade */
const Celula: React.FC<{ objeto: Objeto2D; modelo: Modelo; fundo: Fundo }> = ({ objeto, modelo, fundo }) => {
  const { def: estilo, escuro } = estiloDe({ modelo, fundo });
  const noite = fundo === "noite";
  const [x, y, w, h] = caixaNaMao(objeto);
  return (
    <div style={{ width: 540, height: 960, overflow: "hidden", position: "relative" }}>
      <div style={{ width: 1080, height: 1920, transform: "scale(0.5)", transformOrigin: "0 0", position: "absolute", background: noite ? "#0A0F26" : "#FBE7DA" }}>
        <estilo.Fundo fundo={fundo} Cenario={ateli.Cenario} cenario="atelie" />
        {/* Na mão: a direita (o celular fica fora) */}
        <ObjetoNaMaoContexto.Provider value={objeto.id}>
          <MaoDoObjetoContexto.Provider value={{ mao: "dir", escala: 1 }}>
            <estilo.Personagem
              noite={noite}
              visual={ELENCO.noiva.visual}
              momentos={[{ em: 0, pose: "explicando", expressao: "feliz" }]}
              palavras={[]}
              altura={900}
              style={{ position: "absolute", left: 40, top: 790 }}
            />
          </MaoDoObjetoContexto.Provider>
        </ObjetoNaMaoContexto.Provider>
        {/* Ao lado, de pé no chão (na mesinha, no chão ou no cabideiro) */}
        <AbsoluteFill style={{ zIndex: 2 }}>
          <estilo.Camada fundo={fundo}>
            <ApoioAoLado tipo={objeto.id} x={790} chao={1652} />
          </estilo.Camada>
        </AbsoluteFill>
        {/* O selo redondo da ilustração */}
        <div
          style={{
            position: "absolute",
            right: 50,
            top: 200,
            width: 300,
            height: 300,
            borderRadius: "50%",
            background: escuro ? "#1C2240" : "#FFFDF7",
            border: `6px solid ${escuro ? "#8EA0FF" : "#2B2340"}`,
            display: "grid",
            placeItems: "center",
            zIndex: 3,
          }}
        >
          <svg viewBox={`${x} ${y} ${w} ${h}`} width={200} height={200} style={{ overflow: "visible" }}>
            <DesenhoDoApoio tipo={objeto.id} />
          </svg>
        </div>
        <div style={{ position: "absolute", left: 50, top: 60, fontFamily: fontes.titulo, fontSize: 44 * 2, fontWeight: 900, color: escuro ? "#F4F6FF" : "#2B2340", zIndex: 3 }}>
          {estilo.nome}
          <span style={{ fontSize: 30 * 2, fontWeight: 700, opacity: 0.7 }}> · {fundo}</span>
        </div>
      </div>
    </div>
  );
};

export const FichaDoObjeto2D: React.FC<{ objeto?: unknown; pagina?: 1 | 2 }> = ({ objeto, pagina = 1 }) => {
  const lido = objeto2dSchema.safeParse(objeto);
  if (!lido.success)
    return (
      <AbsoluteFill style={{ background: "#FBE7DA", padding: 60, fontFamily: fontes.titulo, fontSize: 40, color: "#B23A3A" }}>
        Objeto 2D com problema:
        {lido.error.issues.slice(0, 10).map((p, i) => (
          <div key={i} style={{ fontSize: 30, color: "#2B2340", marginTop: 12 }}>
            {p.path.join(".") || "(objeto)"}: {p.message}
          </div>
        ))}
      </AbsoluteFill>
    );
  const o = lido.data;
  return (
    <ObjetosProprios2dContexto.Provider value={new Map([[o.id, o]])}>
      <AbsoluteFill style={{ background: "#FBE7DA", flexDirection: "row", flexWrap: "wrap" }}>
        <FiltrosDosEstilos />
        {PAGINAS[pagina === 2 ? 2 : 1].map((e) => (
          <Celula key={`${e.modelo}-${e.fundo}`} objeto={o} modelo={e.modelo} fundo={e.fundo} />
        ))}
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 14, textAlign: "center", fontFamily: fontes.titulo, fontSize: 30, fontWeight: 800, color: "#2B2340", background: "rgba(255,253,247,0.85)", padding: "6px 0" }}>
          {o.nome} ({o.id}) · {o.cm} cm · ao lado: {apoioDe(o)} · página {pagina === 2 ? 2 : 1}
        </div>
      </AbsoluteFill>
    </ObjetosProprios2dContexto.Provider>
  );
};
