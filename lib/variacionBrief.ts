// Lo que necesita la vista Brief de la variación semanal: por activo, cuánto se
// movió en cada moneda en la semana del brief. Es la forma que devuelven
// /api/variacion-semanal y su espejo de la demo; el cálculo vive en
// lib/variacionSemanal.ts (ADR 0003).
//
// La cartera argentina entra al brief por grupo, no bono por bono (rol
// ARGENTINA): una ficha por grupo de tasa (los de lib/bondMetrics.ts, ADR
// 0004) y una para las acciones argentinas. El servidor le pone a cada
// tenencia argentina su grupo y el mapa la suma bajo ese nombre, igual que a un
// vehículo bajo su subyacente. Los FCI de renta fija (liquidez) quedan afuera:
// no tienen variación semanal publicada ni noticias propias.
// Decisión: docs/decisiones/0043-cartera-argentina-en-el-brief-por-grupo.md

export interface VariacionBriefActivo {
  ticker: string;
  /** Tanto por uno (0.0123 = +1,23%); null si falta una punta de la serie. */
  variacionUsd: number | null;
  variacionArs: number | null;
  /** Por qué no hay dato ("sin cotización", "sin serie 7d" de un FCI...). */
  nota?: string;
  /** Solo en la cartera argentina: el grupo con el que la nombra el brief (GRUPOS_ARGENTINA). */
  grupo?: string;
}

/** Rol del brief para la cartera argentina. */
export const ROL_ARGENTINA = 'ARGENTINA';

/**
 * Grupos con los que el brief nombra a la cartera argentina: los tickers de
 * sus fichas. Los de bonos son los grupos de tasa de lib/bondMetrics.ts.
 */
export const GRUPOS_ARGENTINA: Record<string, { corto: string; largo: string }> = {
  CER:           { corto: 'CER',           largo: 'Bonos CER' },
  ARS_TASA:      { corto: 'Tasa en pesos', largo: 'Bonos a tasa en pesos' },
  DOLLAR_LINKED: { corto: 'Dólar linked',  largo: 'Bonos dólar linked' },
  USD:           { corto: 'Soberanos USD', largo: 'Soberanos en dólares' },
  BOPREAL:       { corto: 'BOPREAL',       largo: 'BOPREAL' },
  ONS_USD:       { corto: 'ONs',           largo: 'Obligaciones negociables' },
  ACCIONES_ARG:  { corto: 'Acciones ARG',  largo: 'Acciones argentinas' },
  BONOS_ARG:     { corto: 'Otros bonos',   largo: 'Otros bonos argentinos' },
};

/** Grupo de un bono argentino sin grupo de tasa ni MONEDA reconocible. */
export const GRUPO_BONOS_SIN_CLASIFICAR = 'BONOS_ARG';

/**
 * Grupo de tasa deducido de la columna MONEDA de Activos, para los bonos que
 * no están en bonistas ni en BonosCalculoPropio (duales que bonistas no
 * lista, la mayoría de las ONs). En dólares, una ON se distingue de un
 * soberano por la "O" final de su especie en pesos, la convención de BYMA.
 */
export function grupoPorMoneda(ticker: string, moneda: string | undefined): string | null {
  const m = (moneda ?? '').trim().toUpperCase();
  if (m === 'CER') return 'CER';
  if (m === 'ARS' || m === 'PESO' || m === 'BAD') return 'ARS_TASA';
  if (m === 'DL') return 'DOLLAR_LINKED';
  if (m === 'USD' || m === 'USDC') return /O$/i.test(ticker.trim()) ? 'ONS_USD' : 'USD';
  return null;
}

/** Nombre para mostrar de un ticker del brief: el del grupo si es uno, si no el ticker. */
export function nombreEnBrief(ticker: string, largo = true): string {
  const g = GRUPOS_ARGENTINA[ticker.toUpperCase()];
  return g ? (largo ? g.largo : g.corto) : ticker;
}

export function esGrupoArgentina(ticker: string): boolean {
  return ticker.toUpperCase() in GRUPOS_ARGENTINA;
}

/**
 * Qué parte de la cartera argentina es una tenencia: bonos (renta fija local
 * que no es un FCI), acciones (renta variable local, sea acción o fondo) o
 * nada (no es argentina, o es un FCI de liquidez).
 */
export function claseArgentina(t: { SECTOR_GEO?: string; RENTA?: string; TIPO?: string }): 'BONOS' | 'ACCIONES' | null {
  if ((t.SECTOR_GEO ?? '').trim().toUpperCase() !== 'ARG') return null;
  const renta = (t.RENTA ?? '').trim().toUpperCase();
  if (renta.startsWith('VAR')) return 'ACCIONES';
  if (renta !== 'FIJA' || (t.TIPO ?? '').trim().toUpperCase() === 'FCI') return null;
  return 'BONOS';
}

/** Grupo del brief de una tenencia argentina, con el grupo de tasa de cada bono; null si no entra. */
export function grupoArgentina(
  t: { ticker: string; SECTOR_GEO?: string; RENTA?: string; TIPO?: string; MONEDA?: string },
  gruposBonos: Map<string, string>,
): string | null {
  const clase = claseArgentina(t);
  if (clase === 'ACCIONES') return 'ACCIONES_ARG';
  if (clase === 'BONOS') {
    return gruposBonos.get(t.ticker.toUpperCase()) ?? grupoPorMoneda(t.ticker, t.MONEDA) ?? GRUPO_BONOS_SIN_CLASIFICAR;
  }
  return null;
}

export interface VariacionBrief {
  desde: string; // YYYY-MM-DD
  hasta: string; // YYYY-MM-DD
  variacionMep: number | null;
  activos: VariacionBriefActivo[];
}

export interface PosicionBrief {
  /** Tenencia en USD, sumada entre filas y vehículos. */
  peso: number;
  /** Tickers de la cartera que la forman, de mayor a menor tenencia. */
  vehiculos: { ticker: string; peso: number }[];
}

/**
 * Tenencia en USD por ticker tal como lo nombra el brief; un ticker en más de
 * una fila se suma. Un vehículo con subyacente (hoja TickersEspeciales,
 * REGLA=SUBYACENTE:X) cuenta como X: el brief habla del activo, la cartera
 * tiene el ETF que lo replica. Si el brief nombra al vehículo mismo, gana el
 * vehículo, para no mover una posición fuera del ticker que sí aparece.
 */
export function posicionesDelBrief(
  tenencias: { ticker: string; tenencia_usd: number; subyacente?: string }[],
  tickersBrief: Iterable<string>,
): Map<string, PosicionBrief> {
  const delBrief = new Set([...tickersBrief].map((t) => t.toUpperCase()));
  const porVehiculo = new Map<string, { clave: string; peso: number }>();
  for (const t of tenencias) {
    const ticker = t.ticker.toUpperCase();
    const sub = t.subyacente?.toUpperCase();
    const clave = sub && !delBrief.has(ticker) ? sub : ticker;
    const previo = porVehiculo.get(ticker);
    porVehiculo.set(ticker, { clave, peso: (previo?.peso ?? 0) + Math.max(0, t.tenencia_usd) });
  }
  const out = new Map<string, PosicionBrief>();
  for (const [ticker, { clave, peso }] of porVehiculo) {
    const p = out.get(clave) ?? { peso: 0, vehiculos: [] };
    p.peso += peso;
    p.vehiculos.push({ ticker, peso });
    out.set(clave, p);
  }
  for (const p of out.values()) p.vehiculos.sort((a, b) => b.peso - a.peso);
  return out;
}

/**
 * Variación de una posición: la de sus vehículos, ponderada por tenencia, entre
 * los que tienen dato. Con un solo vehículo es la de ese vehículo. null si
 * ninguno tiene dato.
 */
export function variacionDePosicion(p: PosicionBrief, porVehiculo: (ticker: string) => number | null | undefined): number | null {
  let suma = 0, pesos = 0;
  for (const v of p.vehiculos) {
    const x = porVehiculo(v.ticker);
    if (x == null || v.peso <= 0) continue;
    suma += x * v.peso;
    pesos += v.peso;
  }
  return pesos > 0 ? suma / pesos : null;
}

/**
 * Mes de tenencias que corresponde a un brief: el último cargado en o antes del
 * mes de su fecha. Un brief de una semana vieja se mide con la cartera de ese
 * momento, no con la de hoy. Si el brief es anterior a todo, el primer mes.
 */
export function mesDeTenencias(meses: string[], fecha: string): string | null {
  if (meses.length === 0) return null;
  const ordenados = [...meses].sort();
  const objetivo = fecha.slice(0, 7);
  let elegido: string | null = null;
  for (const m of ordenados) {
    if (m <= objetivo) elegido = m;
    else break;
  }
  return elegido ?? ordenados[0];
}
