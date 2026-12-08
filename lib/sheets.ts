// Lectura del Google Sheet (fuente de verdad) y armado del modelo del dashboard.
//
// Decisión sobre la valuación en pesos (MEP por fecha, no un MEP único):
// docs/decisiones/0007-mep-mensual-no-mep-unico.md
// Decisión sobre el TWR encadenado (lib/twr.ts) que se pega a cada ResumenRow:
// docs/decisiones/0022-twr-modified-dietz-encadenado.md
// Por qué la TIR y el TWR anualizado fechan cada valuación a su cierre de mes:
// docs/decisiones/0032-valuacion-fechada-al-cierre-del-mes.md

import { google } from 'googleapis';
import {
  parseArgNum,
  parseFechaDia,
  formatMesLabel,
  toMesKey,
} from './parser';
import { xirr, Cashflow } from './finance';
import { parsearFondos, RANGO_FONDOS_CAFCI } from './fondosCafci';
import { parsearTickersEspeciales, RANGO_TICKERS_ESPECIALES } from './tickersEspeciales';
import { construirTWR, twrAcumuladoPct, twrAnualizadoPct, instanteValuacion } from './twr';
import type {
  DashboardData,
  ResumenRow,
  MovimientoRow,
  ActivoRow,
  TenenciaRow,
  TenenciaActual,
  KPIData,
} from '@/types';

// ── Movimientos internos (transferencias entre cuentas propias) ───────────────
// Un traspaso entre dos cuentas que el Sheet ya trackea por separado no es
// ahorro nuevo ni retiro: la plata solo cambia de lugar. Sigue siendo un flujo
// para el TWR (se neutraliza igual que cualquier otro), pero se excluye de
// "aportes netos" para que la ganancia no lo cuente como capital aportado.
//
// La lista va en `MOVIMIENTOS_INTERNOS` (env var) y no en el código: son fechas
// y montos de operaciones reales, y el repo es público. Formato: pares
// `YYYY-MM-DD:monto` separados por coma. Ej: "2026-01-15:500,2026-03-02:1200".
const MOVIMIENTOS_INTERNOS: { fecha: string; monto_usd: number }[] =
  (process.env.MOVIMIENTOS_INTERNOS ?? '')
    .split(',')
    .map((par) => par.trim())
    .filter(Boolean)
    .map((par) => {
      const [fecha, monto] = par.split(':');
      return { fecha: (fecha ?? '').trim(), monto_usd: Number(monto) };
    })
    .filter((m) => /^\d{4}-\d{2}-\d{2}$/.test(m.fecha) && Number.isFinite(m.monto_usd));

function esMovimientoInterno(fechaTs: number, monto_usd: number): boolean {
  if (MOVIMIENTOS_INTERNOS.length === 0) return false;
  const fechaStr = new Date(fechaTs).toISOString().slice(0, 10);
  return MOVIMIENTOS_INTERNOS.some(
    (m) => m.fecha === fechaStr && Math.abs(m.monto_usd - monto_usd) < 0.5,
  );
}

// ── Auth ─────────────────────────────────────────────────────────────────────
// Único lugar del repo que arma credenciales de Google: todo lo que lee o
// escribe el Sheet importa getAuth / getAuthWrite de acá.
//
// Se usa `JWT` con email + clave de la service account y no
// `GoogleAuth({ credentials })`: desde google-auth-library 11 esa opción está
// deprecada y loguea un aviso en cada construcción (en Vercel, cada request).
//
// Las lecturas piden el scope de solo lectura a propósito: si un bug en una
// ruta de lectura intentara escribir, Google lo rechaza.

const SCOPE_LECTURA = 'https://www.googleapis.com/auth/spreadsheets.readonly';
const SCOPE_ESCRITURA = 'https://www.googleapis.com/auth/spreadsheets';

function authServiceAccount(scope: string) {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error('Falta env var GOOGLE_SERVICE_ACCOUNT_JSON');
  const { client_email, private_key } = JSON.parse(raw) as { client_email?: string; private_key?: string };
  if (!client_email || !private_key) {
    throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON no tiene client_email o private_key');
  }
  return new google.auth.JWT({ email: client_email, key: private_key, scopes: [scope] });
}

/** Auth de solo lectura sobre el Sheet. */
export function getAuth() {
  return authServiceAccount(SCOPE_LECTURA);
}

/** Auth con permiso de escritura sobre el Sheet. Solo para las rutas que escriben. */
export function getAuthWrite() {
  return authServiceAccount(SCOPE_ESCRITURA);
}

// ── Raw sheet reader ──────────────────────────────────────────────────────────

/**
 * Así responde la API cuando el rango apunta a una hoja que no existe. Es el único
 * error que una hoja reescrita entera puede tomar como "todavía sin datos": ver
 * docs/decisiones/0029-lectura-fallida-no-es-lista-vacia.md
 */
export function esHojaInexistente(err: unknown): boolean {
  return err instanceof Error && /unable to parse range/i.test(err.message);
}

export async function readSheet(
  spreadsheetId: string,
  range: string
): Promise<Record<string, string>[]> {
  const auth = getAuth();
  const sheetsApi = google.sheets({ version: 'v4', auth });
  const res = await sheetsApi.spreadsheets.values.get({
    spreadsheetId,
    range,
    valueRenderOption: 'FORMATTED_VALUE', // strings con formato argentino
    dateTimeRenderOption: 'FORMATTED_STRING',
  });
  const rows = res.data.values ?? [];
  if (rows.length < 2) return [];
  const [headers, ...data] = rows;
  return data.map((row) =>
    Object.fromEntries(
      headers.map((h: string, i: number) => [h.trim(), (row[i] ?? '').trim()])
    )
  );
}

// ── Data fetching and processing ──────────────────────────────────────────────

export async function fetchDashboardData(): Promise<DashboardData> {
  const id = process.env.SPREADSHEET_ID;
  if (!id) throw new Error('Falta env var SPREADSHEET_ID');

  const [rawActivos, rawMovimientos, rawTenencias, rawFondosCafci, rawEspeciales] =
    await Promise.all([
      readSheet(id, 'Activos!A:G'),
      readSheet(id, 'Movimientos!A:D'),
      readSheet(id, 'Tenencias!A:D'),
      // Solo decide de dónde sale el precio de un fondo: si falla, el dashboard
      // tiene que cargar igual.
      readSheet(id, RANGO_FONDOS_CAFCI).catch((e) => {
        console.warn('No se pudo leer la hoja FondosCAFCI:', e instanceof Error ? e.message : e);
        return [];
      }),
      // Igual: sin la hoja, esos tickers solo pierden los datos de mercado.
      readSheet(id, RANGO_TICKERS_ESPECIALES).catch((e) => {
        console.warn('No se pudo leer la hoja TickersEspeciales:', e instanceof Error ? e.message : e);
        return [];
      }),
    ]);
  const fondosCafci = parsearFondos(rawFondosCafci);
  const especiales = parsearTickersEspeciales(rawEspeciales);

  // ── Activos ────────────────────────────────────────────────────────────────
  const activos: ActivoRow[] = rawActivos.map((r) => ({
    TICKER: r['TICKER'] ?? r['Ticker'] ?? '',
    BROKER: r['BROKER'] ?? r['Broker'] ?? '',
    TIPO: r['TIPO'] ?? r['Tipo'] ?? '',
    RIESGO: parseArgNum(r['RIESGO'] ?? r['Riesgo']) ?? 0,
    SECTOR_GEO: r['SECTOR GEO'] ?? r['Sector Geo'] ?? '',
    RENTA: r['RENTA'] ?? r['Renta'] ?? '',
    MONEDA: r['MONEDA'] ?? r['Moneda'] ?? '',
  }));

  const activoMap = new Map(activos.map((a) => [a.TICKER, a]));

  // ── Movimientos ────────────────────────────────────────────────────────────
  // monto_ars viene de la columna Monto (ARS), calculada al MEP del día exacto de
  // cada movimiento (no un MEP de cierre de mes) — más preciso para agregar aportes.
  const movimientos: MovimientoRow[] = rawMovimientos
    .map((r, i) => {
      const ts = parseFechaDia(r['Fecha'] ?? r['FECHA'] ?? '');
      const monto = parseArgNum(r['Monto (USD)'] ?? r['MONTO (USD)']);
      const montoArs = parseArgNum(r['Monto (ARS)'] ?? r['MONTO (ARS)']) ?? 0;
      const tipo = (r['Ingreso/Salida'] ?? r['INGRESO/SALIDA'] ?? '')
        .trim()
        .toLowerCase();
      if (!ts || monto == null) return null;
      // Un tipo mal escrito no se adivina: tomarlo como salida (lo que pasaba
      // antes) da vuelta el signo de un aporte sin que se note en ningún lado.
      if (tipo !== 'ingreso' && tipo !== 'salida') {
        throw new Error(
          `Movimientos, fila ${i + 2}: "Ingreso/Salida" tiene que ser ingreso o salida, no "${tipo || '(vacío)'}"`,
        );
      }
      const monto_neto = tipo === 'ingreso' ? monto : -Math.abs(monto);
      const monto_neto_ars = tipo === 'ingreso' ? montoArs : -Math.abs(montoArs);
      const clasificacion = esMovimientoInterno(ts, monto) ? 'interno' : 'externo';
      return { fecha: ts, monto_usd: monto, monto_ars: montoArs, tipo, monto_neto, monto_neto_ars, clasificacion };
    })
    .filter(Boolean) as MovimientoRow[];

  movimientos.sort((a, b) => a.fecha - b.fecha);


  // ── Tenencias ──────────────────────────────────────────────────────────────
  // Tenencia (ARS) ya viene completa en el Sheet para toda fila con tenencia_usd > 0
  // (las cargas vía PDF del broker la traen calculada; el histórico legacy se completó
  // una vez con scripts/backfill-ars.ts usando el MEP del día exacto de cada fila).
  const tenencias: TenenciaRow[] = rawTenencias
    .map((r) => {
      const ts = parseFechaDia(r['Fecha'] ?? r['FECHA'] ?? '');
      const ticker = r['Ticker'] ?? r['TICKER'] ?? '';
      const usd = parseArgNum(r['Tenencia (USD)'] ?? r['TENENCIA (USD)']);
      if (!ts || !ticker) return null;
      return {
        ticker,
        tenencia_ars: parseArgNum(r['Tenencia (ARS)'] ?? r['TENENCIA (ARS)']) ?? 0,
        tenencia_usd: usd ?? 0,
        fechaTs: ts,
        fechaMes: toMesKey(ts),
      };
    })
    .filter(Boolean) as TenenciaRow[];

  // ── Join Tenencias + Activos ───────────────────────────────────────────────
  const tenenciasConActivos: TenenciaActual[] = tenencias
    .map((t) => {
      const a = activoMap.get(t.ticker);
      return {
        ...t,
        TIPO: a?.TIPO ?? 'OTRO',
        RIESGO: a?.RIESGO ?? 0,
        SECTOR_GEO: a?.SECTOR_GEO ?? '',
        RENTA: a?.RENTA ?? '',
        MONEDA: a?.MONEDA ?? '',
        ...(fondosCafci[t.ticker.toUpperCase()]?.rentaVariable ? { fciEnRentaVariable: true } : {}),
        ...(especiales.cotiza.has(t.ticker.toUpperCase()) ? { cotizaEnMercado: true } : {}),
        ...(especiales.subyacente.has(t.ticker.toUpperCase()) ? { subyacente: especiales.subyacente.get(t.ticker.toUpperCase()) } : {}),
      };
    })
    .filter((t) => t.tenencia_usd > 0);

  // Agrupar tenencias por mes ("YYYY-MM")
  const tenenciasPorMes: Record<string, TenenciaActual[]> = {};
  for (const t of tenenciasConActivos) {
    if (!tenenciasPorMes[t.fechaMes]) tenenciasPorMes[t.fechaMes] = [];
    tenenciasPorMes[t.fechaMes].push(t);
  }
  // Ordenar cada snapshot por tenencia_usd desc
  for (const k of Object.keys(tenenciasPorMes)) {
    tenenciasPorMes[k].sort((a, b) => b.tenencia_usd - a.tenencia_usd);
  }

  // total_cartera por mes: suma de tenencias USD
  const totalPorMes: Record<string, number> = {};
  for (const [mes, items] of Object.entries(tenenciasPorMes)) {
    totalPorMes[mes] = items.reduce((sum, t) => sum + t.tenencia_usd, 0);
  }

  // total_cartera_ars por mes: suma de tenencias ARS (dato congelado del Sheet, sin conversión)
  const totalPorMesArs: Record<string, number> = {};
  for (const [mes, items] of Object.entries(tenenciasPorMes)) {
    totalPorMesArs[mes] = items.reduce((sum, t) => sum + t.tenencia_ars, 0);
  }

  // ── Resumen series: acumulado y aportes desde movimientos ─────────────────
  // Todos los meses con tenencias, ordenados
  const mesesOrdenados = Object.keys(totalPorMes).sort();

  const resumenSeries: ResumenRow[] = mesesOrdenados.map((mes) => {
    const [y, m] = mes.split('-').map(Number);
    const fechaTs = Date.UTC(y, m - 1, 1);
    const messiguiente = Date.UTC(y, m, 1);

    // Movimientos del mes
    const movDelMes = movimientos.filter(
      (mv) => mv.fecha >= fechaTs && mv.fecha < messiguiente
    );
    const aportesMes = movDelMes.reduce((sum, mv) => sum + mv.monto_neto, 0);
    // Cada movimiento ya viene convertido al MEP de su propio día — sumarlos así
    // es más preciso que convertir el total del mes con un único MEP de cierre.
    const aportesMesArs = movDelMes.reduce((sum, mv) => sum + mv.monto_neto_ars, 0);

    // Acumulado: todos los movimientos hasta el fin de este mes
    const movHastaFinMes = movimientos.filter((mv) => mv.fecha < messiguiente);
    const acumuladoAcum = movHastaFinMes.reduce((sum, mv) => sum + mv.monto_neto, 0);
    const acumuladoAcumArs = movHastaFinMes.reduce((sum, mv) => sum + mv.monto_neto_ars, 0);

    const total_cartera = totalPorMes[mes] ?? 0;
    const total_cartera_ars = totalPorMesArs[mes] ?? 0;
    return {
      fecha: formatMesLabel(fechaTs),
      fechaTs,
      aportes: aportesMes,
      aportes_ars: aportesMesArs,
      acumulado: acumuladoAcum,
      acumulado_ars: acumuladoAcumArs,
      total_cartera,
      total_cartera_ars,
      rendimiento: total_cartera - acumuladoAcum,
      twrIndiceUsd: 100, // se completa abajo, una vez armada toda la serie
      twrIndiceArs: 100,
    };
  });

  // ── TWR encadenado (Modified Dietz mes a mes, fechas exactas) ──────────────
  // Se calcula sobre toda la serie y se pega en cada ResumenRow. Usa el mismo
  // criterio de "flujo = flujo" sea interno o externo: clasificación no afecta
  // el rendimiento, solo la métrica de aportes netos. Ver lib/twr.ts.
  const twrUsd = construirTWR(
    resumenSeries.map((r) => ({ fechaTs: r.fechaTs, total: r.total_cartera })),
    movimientos.map((mv) => ({ fecha: mv.fecha, monto: mv.monto_neto })),
  );
  const twrArs = construirTWR(
    resumenSeries.map((r) => ({ fechaTs: r.fechaTs, total: r.total_cartera_ars })),
    movimientos.map((mv) => ({ fecha: mv.fecha, monto: mv.monto_neto_ars })),
  );
  resumenSeries.forEach((r, i) => {
    r.twrIndiceUsd = twrUsd[i].indice;
    r.twrIndiceArs = twrArs[i].indice;
  });

  // Meses disponibles en Tenencias, ordenados
  const mesesDisponibles = Object.keys(tenenciasPorMes)
    .sort()
    .map((k) => {
      const [y, m] = k.split('-').map(Number);
      const ts = Date.UTC(y, m - 1, 1);
      return formatMesLabel(ts);
    });

  // ── KPIs ───────────────────────────────────────────────────────────────────
  const ultimo = resumenSeries[resumenSeries.length - 1];
  const penultimo = resumenSeries[resumenSeries.length - 2];

  // El valor terminal es la valuación del último mes, fechada a su cierre (no
  // hoy), y solo entran los flujos hasta ese cierre: uno posterior todavía no
  // está en ninguna valuación. Ver docs/decisiones/0032-valuacion-fechada-al-cierre-del-mes.md
  const ahora = Date.now();
  const fechaTerminal = instanteValuacion(ultimo.fechaTs, ahora);
  const movHastaTerminal = movimientos.filter((mv) => mv.fecha <= fechaTerminal);

  const tirFlows: Cashflow[] = [
    ...movHastaTerminal.map((mv) => ({
      date: mv.fecha,
      amount: -mv.monto_neto,
    })),
    { date: fechaTerminal, amount: ultimo.total_cartera },
  ];
  const tirRaw = xirr(tirFlows);

  // TIR en ARS: mismos flujos, en monto_ars (MEP del día exacto de cada uno).
  // Nominal, no ajustada por inflación — igual que el resto de los valores en
  // pesos del dashboard (ver docs/decisiones/0007-mep-mensual-no-mep-unico.md).
  const tirFlowsArs: Cashflow[] = [
    ...movHastaTerminal.map((mv) => ({
      date: mv.fecha,
      amount: -mv.monto_neto_ars,
    })),
    { date: fechaTerminal, amount: ultimo.total_cartera_ars },
  ];
  const tirRawArs = xirr(tirFlowsArs);

  // Aportes netos: excluye los movimientos 'interno' (transferencias entre
  // cuentas propias, no ahorro nuevo). No afecta TIR ni TWR, que tratan todo
  // flujo igual — solo esta métrica puntual.
  const aportesNetos = movimientos
    .filter((mv) => mv.clasificacion === 'externo')
    .reduce((sum, mv) => sum + mv.monto_neto, 0);

  // El índice TWR arranca en el cierre del primer mes y termina en el del último.
  const diasTranscurridos = (fechaTerminal - instanteValuacion(resumenSeries[0].fechaTs, ahora)) / 86_400_000;
  const twrAcumUsd = twrAcumuladoPct(twrUsd);
  const twrAnualUsd = twrAnualizadoPct(twrUsd, diasTranscurridos);
  const twrAcumArs = twrAcumuladoPct(twrArs);
  const twrAnualArs = twrAnualizadoPct(twrArs, diasTranscurridos);

  const kpis: KPIData = {
    totalCartera: ultimo.total_cartera,
    totalCarteraArs: ultimo.total_cartera_ars,
    aporteAcumulados: ultimo.acumulado,
    aporteAcumuladosNetos: aportesNetos,
    rendimientoNeto: ultimo.rendimiento,
    rendimientoPct:
      ultimo.acumulado > 0
        ? (ultimo.rendimiento / ultimo.acumulado) * 100
        : 0,
    deltaCartera: penultimo != null ? ultimo.total_cartera - penultimo.total_cartera : 0,
    tirAnual: tirRaw != null ? tirRaw * 100 : null,
    tirAnualArs: tirRawArs != null ? tirRawArs * 100 : null,
    twrAcumuladoUsd: twrAcumUsd,
    twrAnualizadoUsd: twrAnualUsd,
    twrAcumuladoArs: twrAcumArs,
    twrAnualizadoArs: twrAnualArs,
    fechaStr: ultimo.fecha,
  };

  return {
    kpis,
    resumenSeries,
    tenenciasPorMes,
    mesesDisponibles,
    totalPorMes,
    totalPorMesArs,
    movimientos,
  };
}
