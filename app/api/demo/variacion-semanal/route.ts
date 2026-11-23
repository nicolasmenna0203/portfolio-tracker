import { NextRequest, NextResponse } from 'next/server';
import type { VariacionBrief } from '@/lib/variacionBrief';

// Espejo sintético de /api/variacion-semanal: variaciones inventadas pero
// estables (las mismas para el mismo ticker y la misma semana), entre −4% y
// +4% en USD. En pesos se les suma el movimiento del MEP de la semana, que
// también es inventado. No consulta ninguna fuente.

function pseudoAzar(semilla: string): number {
  let h = 2166136261;
  for (let i = 0; i < semilla.length; i++) {
    h ^= semilla.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10_000) / 10_000; // [0, 1)
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const hasta = typeof body.hasta === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.hasta) ? body.hasta : null;
  if (!hasta) return NextResponse.json({ error: 'falta la fecha (hasta=YYYY-MM-DD)' }, { status: 400 });

  const tickers: string[] = (Array.isArray(body.tenencias) ? body.tenencias : [])
    .map((t: { ticker?: unknown }) => (typeof t?.ticker === 'string' ? t.ticker.toUpperCase() : null))
    .filter((t: string | null): t is string => t != null);

  const desde = new Date(Date.parse(hasta + 'T00:00:00Z') - 7 * 86_400_000).toISOString().slice(0, 10);
  const variacionMep = (pseudoAzar(`MEP${hasta}`) - 0.3) * 0.04;

  const respuesta: VariacionBrief = {
    desde,
    hasta,
    variacionMep,
    activos: [...new Set(tickers)].map((ticker) => {
      const usd = (pseudoAzar(ticker + hasta) - 0.5) * 0.08;
      return { ticker, variacionUsd: usd, variacionArs: (1 + usd) * (1 + variacionMep) - 1 };
    }),
  };
  return NextResponse.json(respuesta);
}
