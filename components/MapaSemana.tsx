'use client';

// Mapa de la semana de la vista Brief: un rectángulo por activo del brief que
// está en la cartera. El tamaño es su peso en la cartera y el color, cuánto se
// movió en la semana del brief (verde sube, rojo baja, más intenso cuanto más
// se movió), como el mapa de calor de Bolsa en iOS. Tocar un rectángulo lleva
// a la ficha del activo.
//
// Misma construcción que TreemapChart: base oscura en los dos temas y el color
// encima con opacidad, para que el texto blanco contraste siempre.
//
// Si hay celdas de la cartera argentina (rol ARGENTINA del brief, una por
// grupo), el mapa se parte en dos bloques, Internacional y Argentina, cada uno
// del ancho de su peso en la cartera y con su variación ponderada: mezclados,
// un CEDEAR y un bono en pesos se leerían como comparables. En el celular los
// bloques van uno abajo del otro. Decisión: docs/decisiones/0043-cartera-argentina-en-el-brief-por-grupo.md

import { useState } from 'react';
import { Treemap, ResponsiveContainer, Tooltip, type TooltipContentProps } from 'recharts';
import { formatPercent } from '@/lib/format';
import { logoUrlDe } from './LogoTicker';

export type BloqueMapa = 'INTERNACIONAL' | 'ARGENTINA';

export interface CeldaMapa {
  ticker: string;
  /** Lo que se escribe en la celda si no es el ticker (el nombre corto de un grupo). */
  etiqueta?: string;
  /** Internacional si falta. */
  bloque?: BloqueMapa;
  /** Un grupo no tiene logo. */
  sinLogo?: boolean;
  /** Tenencia en USD: solo define el área relativa, no se muestra. */
  peso: number;
  /** Fracción de la cartera total (0.042 = 4,2%). */
  pesoCartera: number;
  /** Variación de la semana en la moneda elegida, tanto por uno; null = sin dato. */
  variacion: number | null;
  rolLabel: string;
  nota?: string;
  /** Tickers de la cartera que la forman, si no es el mismo (un vehículo, o los bonos de un grupo). */
  componentes?: string[];
  /** true si es un grupo de la cartera argentina: los componentes son sus bonos, no un vehículo. */
  esGrupo?: boolean;
  /** Componentes sin variación: la de la celda es la del resto. */
  sinDato?: string[];
}

/** "A", "A y B", "A, B y C". */
export function listaHumana(xs: string[]): string {
  return xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`;
}

/** Variación a partir de la cual el color satura. ±5% en una semana ya es mucho. */
const SATURA = 0.05;

function colorDe(v: number | null): { fill: string; opacidad: number } {
  if (v == null) return { fill: 'var(--muted)', opacidad: 0.22 };
  const intensidad = Math.min(Math.abs(v) / SATURA, 1);
  return { fill: v >= 0 ? 'var(--up)' : 'var(--down)', opacidad: 0.2 + intensidad * 0.7 };
}

const pct = (v: number | null) => formatPercent(v == null ? null : v * 100, { decimals: 1 });

interface PropsCelda {
  x?: number; y?: number; width?: number; height?: number; depth?: number;
  ticker?: string; etiqueta?: string; sinLogo?: boolean; variacion?: number | null; rolLabel?: string;
  onElegir?: (ticker: string) => void;
  logosCaidos?: Set<string>;
  onLogoCaido?: (ticker: string) => void;
}

function Celda({ x = 0, y = 0, width = 0, height = 0, depth, ticker = '', etiqueta, sinLogo, variacion = null, rolLabel = '', onElegir, logosCaidos, onLogoCaido }: PropsCelda) {
  if (depth !== 1 || width < 4 || height < 4) return <g />;
  const texto = etiqueta || ticker;

  const { fill, opacidad } = colorDe(variacion);
  const corto = Math.min(width, height);
  const fsTicker = Math.max(10, Math.min(20, corto / 4.2, (width - 10) / (texto.length * 0.72)));
  const fsPct = Math.max(10, Math.min(15, fsTicker * 0.78));
  const entraTicker = texto.length * fsTicker * 0.72 <= width - 6 && height >= fsTicker + 8;
  const entraPct = entraTicker && height >= fsTicker + fsPct + 14;
  const logo = 26;
  const entraLogo = !sinLogo && entraPct && width >= 84 && height >= fsTicker + fsPct + logo + 30 && !logosCaidos?.has(ticker);

  // Bloque centrado: logo (si entra), ticker y variación.
  const altoBloque = (entraLogo ? logo + 8 : 0) + fsTicker + (entraPct ? fsPct + 4 : 0);
  let cursor = y + height / 2 - altoBloque / 2;
  const yLogo = cursor;
  if (entraLogo) cursor += logo + 8;
  const yTicker = cursor + fsTicker / 2;
  cursor += fsTicker + 4;
  const yPct = cursor + fsPct / 2;
  const cx = x + width / 2;
  const idClip = `mapa-logo-${ticker.replace(/[^A-Za-z0-9]/g, '')}`;

  return (
    <g
      className="mapa-celda"
      role="button"
      tabIndex={0}
      aria-label={`${texto}, ${rolLabel}: ${variacion == null ? 'sin dato' : pct(variacion)} en la semana. Ver la ficha.`}
      onClick={() => onElegir?.(ticker)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onElegir?.(ticker); }
      }}
    >
      <rect x={x + 1} y={y + 1} width={width - 2} height={height - 2} rx={7} fill="var(--mapa-base)" />
      <rect x={x + 1} y={y + 1} width={width - 2} height={height - 2} rx={7} style={{ fill }} fillOpacity={opacidad} />
      <rect className="mapa-foco" x={x + 2} y={y + 2} width={width - 4} height={height - 4} rx={6} fill="none" />
      {entraLogo && (
        <>
          <defs>
            <clipPath id={idClip}><circle cx={cx} cy={yLogo + logo / 2} r={logo / 2} /></clipPath>
          </defs>
          <circle cx={cx} cy={yLogo + logo / 2} r={logo / 2} fill="#fff" />
          <image
            href={logoUrlDe(ticker)}
            x={cx - logo / 2} y={yLogo} width={logo} height={logo}
            clipPath={`url(#${idClip})`}
            preserveAspectRatio="xMidYMid meet"
            onError={() => onLogoCaido?.(ticker)}
          />
        </>
      )}
      {entraTicker && (
        <text x={cx} y={yTicker} textAnchor="middle" dominantBaseline="central" fill="#fff" fontSize={fsTicker} fontWeight={700}>
          {texto}
        </text>
      )}
      {entraPct && (
        <text
          x={cx} y={yPct} textAnchor="middle" dominantBaseline="central"
          fill="#fff" fillOpacity={0.92} fontSize={fsPct} fontWeight={600}
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {variacion == null ? 's/d' : pct(variacion)}
        </text>
      )}
    </g>
  );
}

type PropsTooltip = Partial<TooltipContentProps<number, string>>;

function TooltipCelda({ active, payload }: PropsTooltip) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload as CeldaMapa;
  return (
    <div className="tooltip-panel">
      <p style={{ fontWeight: 600, marginBottom: 2 }}>{d.etiqueta || d.ticker} <span style={{ color: 'var(--muted)', fontWeight: 500 }}>{d.rolLabel}</span></p>
      <p className="tooltip-fila"><span>En la semana</span><strong style={{ color: d.variacion == null ? 'var(--muted)' : d.variacion >= 0 ? 'var(--up)' : 'var(--down)' }}>{pct(d.variacion)}</strong></p>
      <p className="tooltip-fila"><span>Peso en la cartera</span><strong>{formatPercent(d.pesoCartera * 100, { sign: false, decimals: 1 })}</strong></p>
      {d.componentes && d.componentes.length > 0 && (
        <p style={{ color: 'var(--muted)', marginTop: 4, maxWidth: 240 }}>
          {d.esGrupo
            ? `Incluye ${listaHumana(d.componentes)}.`
            : `Medido con ${listaHumana(d.componentes)}, el vehículo que tiene la cartera.`}
        </p>
      )}
      {d.variacion != null && d.sinDato && d.sinDato.length > 0 && (
        <p style={{ color: 'var(--muted)', marginTop: 4, maxWidth: 240 }}>Sin dato de {listaHumana(d.sinDato)}: la variación es la del resto.</p>
      )}
      {d.variacion == null && d.nota && <p style={{ color: 'var(--muted)', marginTop: 4 }}>{d.nota}</p>}
    </div>
  );
}

const NOMBRE_BLOQUE: Record<BloqueMapa, string> = { INTERNACIONAL: 'Internacional', ARGENTINA: 'Argentina' };

/** Variación de un bloque: la de sus celdas ponderada por peso, entre las que tienen dato. */
function variacionBloque(celdas: CeldaMapa[]): number | null {
  let suma = 0, pesos = 0;
  for (const c of celdas) {
    if (c.variacion == null || c.peso <= 0) continue;
    suma += c.variacion * c.peso;
    pesos += c.peso;
  }
  return pesos > 0 ? suma / pesos : null;
}

export default function MapaSemana({ celdas, onElegir, alto }: {
  celdas: CeldaMapa[];
  onElegir: (ticker: string) => void;
  alto: number;
}) {
  const [logosCaidos, setLogosCaidos] = useState<Set<string>>(() => new Set());
  const onLogoCaido = (t: string) => setLogosCaidos((prev) => (prev.has(t) ? prev : new Set(prev).add(t)));

  const bloques = (['INTERNACIONAL', 'ARGENTINA'] as const)
    .map((id) => {
      const propias = celdas.filter((c) => (c.bloque ?? 'INTERNACIONAL') === id);
      return { id, celdas: propias, peso: propias.reduce((s, c) => s + c.peso, 0), pesoCartera: propias.reduce((s, c) => s + c.pesoCartera, 0) };
    })
    .filter((b) => b.peso > 0);

  if (bloques.length <= 1) {
    return <TreemapSemana celdas={celdas} onElegir={onElegir} alto={alto} logosCaidos={logosCaidos} onLogoCaido={onLogoCaido} />;
  }

  // En columna (celular) el alto total crece un poco y se reparte por peso,
  // con un mínimo para que el bloque chico siga siendo legible.
  const total = bloques.reduce((s, b) => s + b.peso, 0);
  const altoColumna = Math.round(alto * 1.5);
  return (
    <div className="mapa-bloques">
      {bloques.map((b) => {
        const v = variacionBloque(b.celdas);
        const nombre = NOMBRE_BLOQUE[b.id];
        return (
          <section
            key={b.id}
            className="mapa-bloque"
            aria-label={`${nombre}: ${formatPercent(b.pesoCartera * 100, { sign: false, decimals: 0 })} de la cartera, ${v == null ? 'sin dato' : pct(v)} en la semana`}
            style={{
              flexGrow: b.peso / total,
              '--alto-fila': `${alto}px`,
              '--alto-columna': `${Math.max(150, Math.round(altoColumna * (b.peso / total)))}px`,
            } as React.CSSProperties}
          >
            <header className="mapa-bloque-cab">
              <span className="mapa-bloque-nombre">{nombre}</span>
              <span className="mapa-bloque-peso">{formatPercent(b.pesoCartera * 100, { sign: false, decimals: 0 })} de la cartera</span>
              <strong className="mapa-bloque-var" style={{ color: v == null ? 'var(--muted)' : v >= 0 ? 'var(--up)' : 'var(--down)' }}>
                {v == null ? 's/d' : pct(v)}
              </strong>
            </header>
            <TreemapSemana celdas={b.celdas} onElegir={onElegir} logosCaidos={logosCaidos} onLogoCaido={onLogoCaido} />
          </section>
        );
      })}
    </div>
  );
}

function TreemapSemana({ celdas, onElegir, alto, logosCaidos, onLogoCaido }: {
  celdas: CeldaMapa[];
  onElegir: (ticker: string) => void;
  /** Sin alto, lo pone el bloque por CSS. */
  alto?: number;
  logosCaidos: Set<string>;
  onLogoCaido: (ticker: string) => void;
}) {
  // recharts lee `name` y `value`: se agregan sobre la celda tal cual.
  const datos = [...celdas]
    .sort((a, b) => b.peso - a.peso)
    .map((c) => ({ ...c, name: c.ticker, value: c.peso }));

  return (
    <div className="mapa-semana" style={alto ? { height: alto } : undefined}>
      <ResponsiveContainer width="100%" height="100%">
        <Treemap
          data={datos}
          dataKey="value"
          aspectRatio={4 / 3}
          isAnimationActive={false}
          content={<Celda onElegir={onElegir} logosCaidos={logosCaidos} onLogoCaido={onLogoCaido} />}
        >
          <Tooltip content={<TooltipCelda />} />
        </Treemap>
      </ResponsiveContainer>
    </div>
  );
}

/** Barra de la escala de color, de −5% a +5%. */
export function EscalaMapa({ conSinDato }: { conSinDato: boolean }) {
  return (
    <div className="mapa-escala" aria-hidden="true">
      <span>{pct(-SATURA)}</span>
      <span className="mapa-escala-barra" />
      <span>{pct(SATURA)}</span>
      {conSinDato && (
        <span className="mapa-escala-sd"><span className="mapa-escala-muestra" />sin dato</span>
      )}
    </div>
  );
}
