import React from "react";
import { useCurrentFrame } from "remotion";
import { movimento2d, TRACO_2D, type Forma2D, type Objeto2D } from "./objeto2d";

// O desenho de um objeto 2D criado pela equipe (09/12/2026; o formato fica em
// objeto2d.ts; este arquivo não se chama Objeto2D.tsx porque, no Mac, o nome só
// difere do objeto2d.ts em maiúsculas e o import confunde os dois). Cada forma vira um elemento de SVG do React (nada de innerHTML,
// nada de eval): o kit desenha o dado. O contorno sai sempre no atributo exato
// stroke="#2B2340", o que as camadas dos estilos procuram (giz e neon trocam a cor
// dele ao lado, o liso suaviza, o quadrinhos engrossa pelo filtro).

/** Os objetos 2D do roteiro (objetosProprios2d), pelo id: o Conversa liga em volta de tudo */
export const ObjetosProprios2dContexto = React.createContext<ReadonlyMap<string, Objeto2D>>(new Map());

/** O objeto criado com este id (null: não existe ou é do kit) */
export const useObjetoProprio2d = (id?: string | null): Objeto2D | null => {
  const mapa = React.useContext(ObjetosProprios2dContexto);
  return (id && mapa.get(id)) || null;
};

/** O brilho de 4 pontas que pisca sozinho (o mesmo da aliança, em ObjetosDeApoio.tsx; copiado para não fazer ciclo) */
const Faisca: React.FC<{ x: number; y: number; r: number; fase?: number }> = ({ x, y, r, fase = 0 }) => {
  const frame = useCurrentFrame();
  const s = 0.6 + 0.4 * Math.abs(Math.sin(frame / 9 + fase));
  return <path d={`M${x} ${y - r * s} L${x + r * 0.25 * s} ${y} L${x} ${y + r * s} L${x - r * 0.25 * s} ${y} Z M${x - r * s} ${y} L${x} ${y + r * 0.25 * s} L${x + r * s} ${y} L${x} ${y - r * 0.25 * s} Z`} fill="#FFFFFF" />;
};

const pontos = (lista: Array<[number, number]>) => lista.map(([x, y]) => `${x},${y}`).join(" ");

/** Uma forma do objeto como elemento de SVG */
const Forma: React.FC<{ forma: Forma2D; indice: number }> = ({ forma: f, indice }) => {
  // O contorno do kit (o estilo trata); a "linha" e o caminho sem cor são só traço
  const traco = {
    stroke: TRACO_2D,
    strokeWidth: f.espessura ?? 6,
    strokeLinejoin: "round" as const,
    strokeLinecap: "round" as const,
  };
  const comContorno = f.contorno !== false ? traco : {};
  const opacidade = f.opacidade !== undefined ? { fillOpacity: f.opacidade } : {};
  switch (f.f) {
    case "ret":
      return <rect x={f.x} y={f.y} width={f.w} height={f.h} rx={f.r} fill={f.cor} {...opacidade} {...comContorno} />;
    case "circulo":
      return <circle cx={f.cx} cy={f.cy} r={f.r} fill={f.cor} {...opacidade} {...comContorno} />;
    case "elipse":
      return <ellipse cx={f.cx} cy={f.cy} rx={f.rx} ry={f.ry} fill={f.cor} {...opacidade} {...comContorno} />;
    case "poligono":
      return <polygon points={pontos(f.pontos)} fill={f.cor} {...opacidade} {...comContorno} />;
    case "caminho":
      return f.cor ? (
        <path d={f.d} fill={f.cor} {...opacidade} {...comContorno} />
      ) : (
        <path d={f.d} fill="none" {...traco} strokeOpacity={f.opacidade} />
      );
    case "linha":
      // Com cor: o traço na cor (o estilo não troca); sem cor: o traço do kit (o estilo trata)
      return <polyline points={pontos(f.pontos)} fill="none" {...traco} stroke={f.cor ?? TRACO_2D} strokeOpacity={f.opacidade} />;
    case "faisca":
      return <Faisca x={f.cx} y={f.cy} r={f.r} fase={indice} />;
  }
};

/**
 * O objeto na caixa dele (0, 0 no canto de cima à esquerda). As formas vão NA ORDEM
 * (a primeira atrás); a de uma parte vai dentro do <g> da parte, com a transformação
 * do quadro: assim a ordem de pintura fica a mesma, mesmo com partes intercaladas.
 */
export const Objeto2DDesenhado: React.FC<{ objeto: Objeto2D }> = ({ objeto }) => {
  const frame = useCurrentFrame();
  const transformacoes: Record<string, { transform: string; opacity?: number }> = {};
  for (const [nome, parte] of Object.entries(objeto.partes ?? {})) {
    const m = movimento2d(parte, frame, objeto.caixa[1]);
    const [px, py] = parte.pivo;
    transformacoes[nome] = {
      transform: `translate(${px} ${py}) rotate(${m.giro}) scale(${m.escala}) translate(${-px} ${-py}) translate(0 ${-m.sobe})`,
      opacity: m.opacidade < 1 ? m.opacidade : undefined,
    };
  }
  return (
    <g>
      {objeto.formas.map((forma, i) => {
        const desenho = <Forma key={i} forma={forma} indice={i} />;
        const parte = forma.parte ? transformacoes[forma.parte] : undefined;
        return parte ? (
          <g key={i} transform={parte.transform} opacity={parte.opacity}>
            {desenho}
          </g>
        ) : (
          desenho
        );
      })}
    </g>
  );
};
