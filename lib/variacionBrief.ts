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

/** Tenencia en USD por ticker; un ticker en más de una fila se suma. */
export function pesosPorTicker(tenencias: { ticker: string; tenencia_usd: number }[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const t of tenencias) {
    const k = t.ticker.toUpperCase();
    out.set(k, (out.get(k) ?? 0) + Math.max(0, t.tenencia_usd));
  }
  return out;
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
