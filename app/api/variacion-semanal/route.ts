export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import type { TenenciaActual } from '@/types';
import { calcularVariacionSemanal } from '@/lib/variacionSemanal';
import { gruposDeBonos } from '@/lib/performance';
import { claseArgentina, grupoArgentina, type VariacionBrief } from '@/lib/variacionBrief';

/**
 * Variación de precio de la semana que termina en `hasta`, para los activos
 * que se pasan: el mapa de la vista Brief (components/MapaSemana.tsx). Mismo
 * cálculo que el mail del domingo (lib/variacionSemanal.ts, ADR 0003), con la
 * fecha de corte del brief para que cada semana del historial muestre la suya.
 *
 * Recibe las tenencias del cliente (como /api/performance-variable) porque la
 * fuente de precio depende del tipo y la geografía de cada una. Devuelve solo
 * variaciones: los montos no vuelven.
 *
 * A cada tenencia argentina le agrega el grupo con el que la nombra el brief
 * (su grupo de tasa, o acciones argentinas): el cliente no tiene el grupo de
 * cada bono, que sale de bonistas y de la hoja BonosCalculoPropio (ADR 0043).
 */
const MAX_ACTIVOS = 40;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const hasta = typeof body.hasta === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.hasta) ? body.hasta : null;
    if (!hasta) return NextResponse.json({ error: 'falta la fecha (hasta=YYYY-MM-DD)' }, { status: 400 });

    const tenencias: TenenciaActual[] = (Array.isArray(body.tenencias) ? body.tenencias : [])
      .filter((t: unknown): t is TenenciaActual =>
        !!t && typeof t === 'object' && typeof (t as TenenciaActual).ticker === 'string')
      .slice(0, MAX_ACTIVOS);

    const bonos = tenencias.filter((t) => claseArgentina(t) === 'BONOS').map((t) => t.ticker);
    const [v, grupos] = await Promise.all([
      calcularVariacionSemanal(tenencias, undefined, hasta),
      bonos.length > 0 ? gruposDeBonos(bonos) : Promise.resolve(new Map<string, string>()),
    ]);
    const porTicker = new Map(tenencias.map((t) => [t.ticker.toUpperCase(), t]));
    const respuesta: VariacionBrief = {
      desde: v.desde,
      hasta: v.hasta,
      variacionMep: v.variacionMep,
      activos: v.grupos.flatMap((g) => g.activos).map((a) => {
        const t = porTicker.get(a.ticker);
        const grupo = t ? grupoArgentina(t, grupos) : null;
        return {
          ticker: a.ticker,
          variacionUsd: a.variacionUsd,
          variacionArs: a.variacionArs,
          ...(a.nota ? { nota: a.nota } : {}),
          ...(grupo ? { grupo } : {}),
        };
      }),
    };
    return NextResponse.json(respuesta);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
