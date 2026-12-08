// Lo que necesita la vista Brief de la variación semanal: por activo, cuánto se
// movió en cada moneda en la semana del brief. Es la forma que devuelven
// /api/variacion-semanal y su espejo de la demo; el cálculo vive en
// lib/variacionSemanal.ts (ADR 0003).

export interface VariacionBriefActivo {
  ticker: string;
  /** Tanto por uno (0.0123 = +1,23%); null si falta una punta de la serie. */
  variacionUsd: number | null;
  variacionArs: number | null;
  /** Por qué no hay dato ("sin cotización", "sin serie 7d" de un FCI...). */
  nota?: string;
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
