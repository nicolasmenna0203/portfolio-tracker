'use client';

// Vista Brief de la pestaña Agenda: el brief de noticias y fundamentales de cada semana, el mismo
// que va en el mail del domingo, con el historial de las semanas anteriores.
// Lo guarda el job del domingo en la hoja Briefs (lib/briefsGuardados.ts);
// acá solo se lee. Decisión: docs/decisiones/0041-historial-de-briefs-en-el-sheet.md
//
// Arriba, el mapa de la semana (MapaSemana.tsx): los activos del brief que
// están en la cartera, del tamaño de su peso y del color de cuánto se movieron
// en ESA semana (la del brief elegido, no la actual) y en la moneda del toggle.
// La variación sale de /api/variacion-semanal, el mismo cálculo del mail
// (ADR 0003); el peso, del mes de tenencias de la fecha del brief. Un activo
// que la cartera tiene a través de un vehículo (un ETF spot; hoja
// TickersEspeciales, REGLA=SUBYACENTE:X) se mide con el peso y la variación de
// ese vehículo y se aclara "vía …". La cartera argentina entra por grupo (rol
// ARGENTINA: CER, tasa en pesos, soberanos USD...): se piden todas sus
// tenencias, el servidor le pone a cada una su grupo y el mapa la suma bajo
// él, en un bloque aparte (ADR 0043). Por qué en
// vivo y no guardada con el brief: docs/decisiones/0042-variacion-de-la-semana-del-brief-calculada-en-vivo.md
//
// El texto lo escribió un modelo con datos de la web: React escapa todo y los
// links ya vienen filtrados a http(s) por parsearBrief.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import type { DashboardData } from '@/types';
import type { BriefSemanal } from '@/lib/briefSemanal';
import { formatPercent, type Moneda } from '@/lib/format';
import {
  claseArgentina, esGrupoArgentina, mesDeTenencias, nombreEnBrief, posicionesDelBrief,
  ROL_ARGENTINA, variacionDePosicion, type VariacionBrief,
} from '@/lib/variacionBrief';
import { useIsMobile } from '@/lib/useIsMobile';
import { Cargando, AvisoError, Vacio } from './Estados';
import LogoTicker from './LogoTicker';
import MapaSemana, { EscalaMapa, listaHumana, type CeldaMapa } from './MapaSemana';

// Rol en el plan → etiqueta y color. El color va en el punto, nunca en el
// texto (misma regla que .chip en globals.css). Un rol desconocido se muestra
// tal cual, en gris.
const ROLES: Record<string, { label: string; color: string }> = {
  CORE:       { label: 'Núcleo',              color: 'var(--up)' },
  SATELITE:   { label: 'Satélite',            color: 'var(--warn)' },
  LEGADO:     { label: 'Satélite con salida', color: 'color-mix(in srgb, var(--warn) 55%, var(--down))' },
  CONSOLIDAR: { label: 'A consolidar',        color: 'var(--muted)' },
  RADAR:      { label: 'Radar',               color: 'color-mix(in srgb, var(--primary) 55%, var(--down))' },
  ARGENTINA:  { label: 'Argentina',           color: 'var(--primary)' },
  OTROS:      { label: 'Otros',               color: 'var(--muted)' },
};
const ORDEN_ROLES = Object.keys(ROLES);

function rolDe(rol: string) {
  return ROLES[rol] ?? { label: rol || 'Sin rol', color: 'var(--muted)' };
}

/** "2026-11-21" → "21/11/2026". */
function fechaCorta(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

/**
 * La sesión escribe "Para el plan" como "Dato: … Lectura: …" (lo pide su
 * prompt). Partido en dos, la diferencia entre lo que pasó y lo que se
 * interpreta se ve sin leer las etiquetas dentro del texto. Si no viene con
 * esa forma, va entero.
 */
function partirLectura(texto: string): { etiqueta: string | null; texto: string }[] {
  // Sin flag `s`: parsearBrief ya colapsó los saltos de línea a espacios.
  const m = texto.match(/^\s*Dato:\s*(.+?)\s*Lectura:\s*(.+)$/i);
  if (!m) return [{ etiqueta: null, texto }];
  return [{ etiqueta: 'Dato', texto: m[1] }, { etiqueta: 'Lectura', texto: m[2] }];
}

const pctSemana = (v: number | null) => formatPercent(v == null ? null : v * 100, { decimals: 1 });
const colorVariacion = (v: number | null) => (v == null ? 'var(--muted)' : v >= 0 ? 'var(--up)' : 'var(--down)');

interface InfoActivo {
  peso: number;
  variacion: number | null;
  nota?: string;
  /** Tickers de la cartera detrás del activo del brief, si no es el mismo. */
  componentes: string[];
  /** Componentes sin variación en la semana. */
  sinDato: string[];
}

interface Props {
  data: DashboardData;
  moneda: Moneda;
}

export default function BriefTab({ data, moneda }: Props) {
  const pathname = usePathname();
  const apiBase = pathname?.startsWith('/demo') ? '/api/demo' : '/api';
  const esMobile = useIsMobile();

  const [briefs, setBriefs] = useState<BriefSemanal[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [intento, setIntento] = useState(0);
  const [indice, setIndice] = useState(0); // 0 = la semana más nueva
  const [filtro, setFiltro] = useState<string>('TODOS');

  useEffect(() => {
    let vivo = true;
    setError(null);
    fetch(`${apiBase}/briefs`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j?.error ?? `HTTP ${r.status}`);
        return j.briefs as BriefSemanal[];
      })
      .then((b) => { if (vivo) { setBriefs(b); setIndice(0); } })
      .catch((e) => { if (vivo) setError(e instanceof Error ? e.message : String(e)); });
    return () => { vivo = false; };
  }, [apiBase, intento]);

  const brief = briefs?.[indice] ?? null;

  // ── Peso de cada activo, con la cartera del mes del brief ────────────────
  const cartera = useMemo(() => {
    if (!brief) return null;
    const mes = mesDeTenencias(Object.keys(data.tenenciasPorMes), brief.fecha);
    const tenencias = mes ? data.tenenciasPorMes[mes] ?? [] : [];
    const delBrief = new Set(brief.activos.map((a) => a.ticker.toUpperCase()));
    const conArgentina = brief.activos.some((a) => a.rol === ROL_ARGENTINA);
    const total = tenencias.reduce((s, t) => s + Math.max(0, t.tenencia_usd), 0);
    // Lo que se manda a calcular: el activo del brief, su vehículo y, si el
    // brief trae la parte argentina, toda la cartera argentina que entra (el
    // grupo de cada bono lo pone el servidor).
    const aPedir = tenencias.filter((t) =>
      delBrief.has(t.ticker.toUpperCase())
      || (t.subyacente != null && delBrief.has(t.subyacente.toUpperCase()))
      || (conArgentina && claseArgentina(t) != null));
    return { tenencias, delBrief, conArgentina, total, aPedir };
  }, [brief, data.tenenciasPorMes]);

  // ── Variación de la semana del brief (una consulta por semana) ───────────
  const variaciones = useRef(new Map<string, VariacionBrief>());
  const [variacion, setVariacion] = useState<{ fecha: string; v: VariacionBrief } | null>(null);
  const [errorVariacion, setErrorVariacion] = useState<string | null>(null);
  const [reintentoVariacion, setReintentoVariacion] = useState(0);
  const fecha = brief?.fecha ?? null;

  useEffect(() => {
    if (!fecha || !cartera) return;
    setErrorVariacion(null);
    if (cartera.aPedir.length === 0) { setVariacion({ fecha, v: { desde: '', hasta: fecha, variacionMep: null, activos: [] } }); return; }
    const guardada = variaciones.current.get(fecha);
    if (guardada) { setVariacion({ fecha, v: guardada }); return; }

    let vivo = true;
    fetch(`${apiBase}/variacion-semanal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hasta: fecha, tenencias: cartera.aPedir }),
    })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j?.error ?? `HTTP ${r.status}`);
        return j as VariacionBrief;
      })
      .then((v) => {
        variaciones.current.set(fecha, v);
        if (vivo) setVariacion({ fecha, v });
      })
      .catch((e) => { if (vivo) setErrorVariacion(e instanceof Error ? e.message : String(e)); });
    return () => { vivo = false; };
  }, [fecha, cartera, apiBase, reintentoVariacion]);

  const variacionVigente = variacion?.fecha === fecha ? variacion.v : null;

  /**
   * Por ticker del brief: peso, variación en la moneda elegida, nota y los
   * tickers de la cartera que lo forman. La cartera argentina recién se agrupa
   * cuando llega la variación, que trae el grupo de cada tenencia.
   */
  const porTicker = useMemo(() => {
    const out = new Map<string, InfoActivo>();
    if (!cartera) return out;
    const porVehiculo = new Map<string, { variacion: number | null; nota?: string }>();
    const grupoDe = new Map<string, string>();
    for (const a of variacionVigente?.activos ?? []) {
      if (a.grupo) grupoDe.set(a.ticker, a.grupo);
      if (porVehiculo.has(a.ticker)) continue;
      porVehiculo.set(a.ticker, { variacion: moneda === 'ARS' ? a.variacionArs : a.variacionUsd, nota: a.nota });
    }
    const anotadas = cartera.tenencias.map((t) => {
      const grupo = grupoDe.get(t.ticker.toUpperCase());
      return grupo ? { ...t, subyacente: grupo } : t;
    });
    for (const [clave, p] of posicionesDelBrief(anotadas, cartera.delBrief)) {
      const tickers = p.vehiculos.map((v) => v.ticker);
      out.set(clave, {
        peso: p.peso,
        variacion: variacionDePosicion(p, (t) => porVehiculo.get(t)?.variacion),
        nota: tickers.map((t) => porVehiculo.get(t)?.nota).find(Boolean),
        componentes: tickers.filter((t) => t !== clave),
        sinDato: variacionVigente ? tickers.filter((t) => porVehiculo.get(t)?.variacion == null) : [],
      });
    }
    return out;
  }, [variacionVigente, moneda, cartera]);

  /** Una ficha argentina no tiene peso hasta que la variación trae los grupos. */
  const pesoPendiente = (rol: string) => rol === ROL_ARGENTINA && !variacionVigente;

  const celdas: CeldaMapa[] = useMemo(() => {
    if (!brief || !cartera) return [];
    const vistos = new Set<string>();
    return brief.activos.flatMap((a) => {
      const v = porTicker.get(a.ticker.toUpperCase());
      const peso = v?.peso ?? 0;
      if (peso <= 0 || vistos.has(a.ticker)) return [];
      vistos.add(a.ticker);
      const esGrupo = esGrupoArgentina(a.ticker);
      return [{
        ticker: a.ticker,
        etiqueta: esGrupo ? nombreEnBrief(a.ticker, false) : undefined,
        bloque: a.rol === ROL_ARGENTINA ? 'ARGENTINA' as const : 'INTERNACIONAL' as const,
        sinLogo: esGrupo,
        peso,
        pesoCartera: cartera.total > 0 ? peso / cartera.total : 0,
        variacion: v?.variacion ?? null,
        nota: v?.nota,
        componentes: v?.componentes,
        esGrupo,
        sinDato: v?.sinDato,
        rolLabel: rolDe(a.rol).label,
      }];
    });
  }, [brief, cartera, porTicker]);

  const fueraDeCartera = useMemo(
    () => (brief
      ? [...new Set(brief.activos.filter((a) => !pesoPendiente(a.rol)).map((a) => a.ticker))]
          .filter((t) => !(porTicker.get(t.toUpperCase())?.peso ?? 0))
          .map((t) => nombreEnBrief(t))
      : []),
    // pesoPendiente solo depende de variacionVigente, que ya cambia porTicker.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [brief, porTicker],
  );

  // ── Roles y filtro ───────────────────────────────────────────────────────
  const roles = useMemo(() => {
    if (!brief) return [];
    const presentes = [...new Set(brief.activos.map((a) => a.rol))];
    return presentes.sort((a, b) => {
      const ia = ORDEN_ROLES.indexOf(a), ib = ORDEN_ROLES.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
  }, [brief]);

  // Al cambiar de semana, un filtro por un rol que esa semana no tiene
  // dejaría la lista vacía sin motivo aparente.
  const filtroEfectivo = filtro !== 'TODOS' && roles.includes(filtro) ? filtro : 'TODOS';
  const activos = brief?.activos.filter((a) => filtroEfectivo === 'TODOS' || a.rol === filtroEfectivo) ?? [];

  // ── Del mapa a la ficha ──────────────────────────────────────────────────
  // Si un filtro de rol la esconde, se lo saca primero; después se la centra y
  // se la marca un momento para que el ojo la encuentre.
  const fichas = useRef(new Map<string, HTMLElement>());
  const [resaltado, setResaltado] = useState<string | null>(null);
  const irAFicha = useCallback((ticker: string) => {
    setFiltro('TODOS');
    requestAnimationFrame(() => {
      const el = fichas.current.get(ticker);
      if (!el) return;
      const suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ behavior: suave ? 'smooth' : 'auto', block: 'center' });
      el.focus({ preventScroll: true });
      setResaltado(ticker);
    });
  }, []);
  useEffect(() => {
    if (!resaltado) return;
    const t = setTimeout(() => setResaltado(null), 1600);
    return () => clearTimeout(t);
  }, [resaltado]);

  if (error) {
    return (
      <AvisoError titulo="No se pudieron leer los briefs" onReintentar={() => setIntento((n) => n + 1)}>
        {error}
      </AvisoError>
    );
  }
  if (!briefs) return <Cargando etiqueta="Cargando el brief" alto={180} />;
  if (!brief) {
    return (
      <Vacio titulo="Todavía no hay briefs guardados">
        <p className="nota">El primero se guarda el domingo, cuando sale el mail semanal con el brief del sábado.</p>
      </Vacio>
    );
  }

  const enDolares = moneda !== 'ARS';
  // Con la parte argentina todavía sin agrupar, el mapa espera en vez de
  // decir que no hay nada que mostrar.
  const esperandoArgentina = !!cartera?.conArgentina && !variacionVigente && !errorVariacion && cartera.aPedir.length > 0;
  const hayMapa = celdas.length > 0 || esperandoArgentina;

  return (
    <div className="brief">
      <div className="brief-cabecera">
        <section className="card brief-resumen" aria-labelledby="brief-titulo">
          <div className="card-cabecera brief-semana">
            <h2 id="brief-titulo" className="card-titulo">
              Semana al {fechaCorta(brief.fecha)}
              {indice === 0 && <span className="dato">la más reciente</span>}
            </h2>
            {briefs.length > 1 && (
              <div className="brief-nav" role="group" aria-label="Elegir semana">
                <button
                  type="button"
                  className="g-btn chico"
                  onClick={() => setIndice((i) => Math.min(i + 1, briefs.length - 1))}
                  disabled={indice >= briefs.length - 1}
                  aria-label="Semana anterior"
                >
                  ‹ Anterior
                </button>
                <select
                  id="brief-semana"
                  className="brief-select"
                  value={indice}
                  onChange={(e) => setIndice(Number(e.target.value))}
                  aria-label="Semana"
                >
                  {briefs.map((b, i) => (
                    <option key={b.fecha} value={i}>{fechaCorta(b.fecha)}</option>
                  ))}
                </select>
                <button
                  type="button"
                  className="g-btn chico"
                  onClick={() => setIndice((i) => Math.max(i - 1, 0))}
                  disabled={indice === 0}
                  aria-label="Semana siguiente"
                >
                  Siguiente ›
                </button>
              </div>
            )}
          </div>
          {brief.resumen && <p className="brief-texto">{brief.resumen}</p>}
        </section>

        {brief.aVigilar.length > 0 && (
          <section className="card brief-vigilar" aria-labelledby="brief-vigilar-titulo">
            <h2 id="brief-vigilar-titulo" className="card-titulo">A vigilar la semana siguiente</h2>
            <ul>
              {brief.aVigilar.map((v, i) => <li key={i}>{v}</li>)}
            </ul>
          </section>
        )}
      </div>

      {/* ── Mapa de la semana ─────────────────────────────────────────────── */}
      {(hayMapa || fueraDeCartera.length > 0) && (
        <section className="card brief-mapa" aria-labelledby="brief-mapa-titulo">
          <div className="card-cabecera">
            <h2 id="brief-mapa-titulo" className="card-titulo">
              Cómo se movió la semana
              <span className="dato">en {enDolares ? 'dólares' : 'pesos'}</span>
            </h2>
            {hayMapa && variacionVigente && <EscalaMapa conSinDato={celdas.some((c) => c.variacion == null)} />}
          </div>

          {!hayMapa ? (
            <p className="nota">Ningún activo de este brief está en la cartera: no hay nada que ubicar en el mapa.</p>
          ) : errorVariacion && !variacionVigente ? (
            <AvisoError titulo="No se pudo calcular la variación de la semana" onReintentar={() => setReintentoVariacion((n) => n + 1)}>
              {errorVariacion}
            </AvisoError>
          ) : !variacionVigente ? (
            <Cargando etiqueta="Calculando la variación de la semana" alto={esMobile ? 200 : 260} />
          ) : (
            <MapaSemana celdas={celdas} onElegir={irAFicha} alto={esMobile ? 220 : 280} />
          )}

          <p className="nota brief-mapa-nota">
            El tamaño es el peso de cada activo en la cartera; el color, cuánto se movió su precio en la semana.
            {cartera?.conArgentina && <> La parte argentina va por grupo, con los bonos de cada uno; los fondos de liquidez no entran.</>}
            {!enDolares && variacionVigente?.variacionMep != null && (
              <> En pesos incluye el dólar MEP, que se movió {pctSemana(variacionVigente.variacionMep)}.</>
            )}
            {fueraDeCartera.length > 0 && (
              <> {fueraDeCartera.join(', ')} {fueraDeCartera.length === 1 ? 'no está' : 'no están'} en la cartera y no {fueraDeCartera.length === 1 ? 'aparece' : 'aparecen'}.</>
            )}
          </p>
        </section>
      )}

      {roles.length > 1 && (
        <div className="chips scroll-x" role="group" aria-label="Filtrar por rol en el plan">
          <button type="button" className="chip" aria-pressed={filtroEfectivo === 'TODOS'} onClick={() => setFiltro('TODOS')}>
            Todos <strong>{brief.activos.length}</strong>
          </button>
          {roles.map((r) => {
            const { label, color } = rolDe(r);
            return (
              <button
                key={r}
                type="button"
                className="chip"
                aria-pressed={filtroEfectivo === r}
                onClick={() => setFiltro(r)}
                style={{ '--chip-color': color } as React.CSSProperties}
              >
                <span className="chip-punto" aria-hidden="true" />
                {label} <strong>{brief.activos.filter((a) => a.rol === r).length}</strong>
              </button>
            );
          })}
        </div>
      )}

      <div className="brief-activos">
        {activos.map((a, i) => {
          const { label, color } = rolDe(a.rol);
          const v = porTicker.get(a.ticker.toUpperCase());
          const peso = v?.peso ?? 0;
          const pesoCartera = cartera && cartera.total > 0 ? peso / cartera.total : 0;
          const esGrupo = esGrupoArgentina(a.ticker);
          const componentes = v?.componentes ?? [];
          return (
            <article
              key={`${a.ticker}-${i}`}
              className="card brief-activo"
              tabIndex={-1}
              data-resaltado={resaltado === a.ticker ? '' : undefined}
              ref={(el) => { if (el) fichas.current.set(a.ticker, el); else fichas.current.delete(a.ticker); }}
              aria-labelledby={`brief-ticker-${a.ticker}-${i}`}
            >
              <header className="brief-activo-cab">
                <LogoTicker ticker={esGrupo ? nombreEnBrief(a.ticker) : a.ticker} conLogo={!esGrupo} size={36} alt="" />
                <div className="brief-activo-id">
                  <span id={`brief-ticker-${a.ticker}-${i}`} className="brief-ticker">{nombreEnBrief(a.ticker)}</span>
                  <span className="brief-rol" style={{ '--chip-color': color } as React.CSSProperties}>
                    <span className="chip-punto" aria-hidden="true" />
                    {label}
                  </span>
                </div>
                <div className="brief-activo-cifras">
                  {peso > 0 && variacionVigente && (
                    <span
                      className="brief-variacion"
                      style={{ color: colorVariacion(v?.variacion ?? null) }}
                      title={v?.variacion == null ? v?.nota : `En la semana, en ${enDolares ? 'dólares' : 'pesos'}`}
                    >
                      {pctSemana(v?.variacion ?? null)}
                    </span>
                  )}
                  <span className="brief-peso">
                    {peso > 0
                      ? `${formatPercent(pesoCartera * 100, { sign: false, decimals: 1 })} de la cartera${!esGrupo && componentes.length > 0 ? ` vía ${listaHumana(componentes)}` : ''}`
                      : pesoPendiente(a.rol) ? '' : 'No está en la cartera'}
                  </span>
                  {esGrupo && componentes.length > 0 && (
                    <span className="brief-peso">{listaHumana(componentes)}</span>
                  )}
                </div>
              </header>
              <dl className="brief-filas">
                {a.noticia && (<><dt>Qué pasó</dt><dd>{a.noticia}</dd></>)}
                {a.fundamentales && (<><dt>Números</dt><dd>{a.fundamentales}</dd></>)}
                {a.lectura && (
                  <>
                    <dt>Para el plan</dt>
                    <dd className="brief-lectura">
                      {partirLectura(a.lectura).map((p, j) => (
                        <p key={j} className="brief-lectura-parte">
                          {p.etiqueta && <span className="brief-lectura-etiqueta">{p.etiqueta}</span>}
                          {p.texto}
                        </p>
                      ))}
                    </dd>
                  </>
                )}
              </dl>
              {a.fuentes.length > 0 && (
                <p className="brief-fuentes">
                  {a.fuentes.map((f) => (
                    <a key={f.url} href={f.url} target="_blank" rel="noopener noreferrer">{f.titulo}</a>
                  ))}
                </p>
              )}
            </article>
          );
        })}
      </div>

      <p className="nota">
        Lo escribe cada sábado una sesión programada de Claude con noticias públicas, y llega también en el mail del domingo.
        En &quot;Para el plan&quot;, lo que va como &quot;Dato&quot; sale de las fuentes y lo que va como &quot;Lectura&quot; es interpretación.
      </p>
    </div>
  );
}
