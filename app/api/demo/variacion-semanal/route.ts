import { NextRequest, NextResponse } from 'next/server';
import { grupoArgentina, type VariacionBrief } from '@/lib/variacionBrief';
import { UNIVERSO_BONOS } from '@/lib/demo/universo';

// Espejo sintético de /api/variacion-semanal: variaciones inventadas pero
// estables (las mismas para el mismo ticker y la misma semana), entre −4% y
// +4% en USD. En pesos se les suma el movimiento del MEP de la semana, que
// también es inventado. No consulta ninguna fuente. El grupo de cada bono
// argentino sale del universo de bonos de la demo.

const GRUPOS_DEMO = new Map<string, string>(
  UNIVERSO_BONOS.filter((b) => b.tickerCartera).map((b) => [b.tickerCartera as string, b.grupo]),
);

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

  type Entrada = { ticker: string; SECTOR_GEO?: string; RENTA?: string; TIPO?: string };
  const entradas: Entrada[] = (Array.isArray(body.tenencias) ? body.tenencias : [])
    .filter((t: { ticker?: unknown }) => typeof t?.ticker === 'string')
    .map((t: Entrada) => ({ ...t, ticker: t.ticker.toUpperCase() }));
  const tickers = entradas.map((t) => t.ticker);
  const grupoDe = new Map(entradas.map((t) => [t.ticker, grupoArgentina(t, GRUPOS_DEMO)]));

  const desde = new Date(Date.parse(hasta + 'T00:00:00Z') - 7 * 86_400_000).toISOString().slice(0, 10);
  const variacionMep = (pseudoAzar(`MEP${hasta}`) - 0.3) * 0.04;

  const respuesta: VariacionBrief = {
    desde,
    hasta,
    variacionMep,
    activos: [...new Set(tickers)].map((ticker) => {
      const usd = (pseudoAzar(ticker + hasta) - 0.5) * 0.08;
      const grupo = grupoDe.get(ticker);
      return { ticker, variacionUsd: usd, variacionArs: (1 + usd) * (1 + variacionMep) - 1, ...(grupo ? { grupo } : {}) };
    }),
  };
  return NextResponse.json(respuesta);
}
