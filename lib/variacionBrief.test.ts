import { describe, it, expect } from 'vitest';
import {
  claseArgentina, grupoArgentina, nombreEnBrief, posicionesDelBrief, variacionDePosicion, mesDeTenencias,
} from './variacionBrief';

describe('posicionesDelBrief', () => {
  it('suma un ticker repetido y normaliza mayúsculas', () => {
    const r = posicionesDelBrief([
      { ticker: 'aaa', tenencia_usd: 100 },
      { ticker: 'AAA', tenencia_usd: 50 },
      { ticker: 'BBB', tenencia_usd: -10 },
    ], ['AAA']);
    expect(r.get('AAA')).toEqual({ peso: 150, vehiculos: [{ ticker: 'AAA', peso: 150 }] });
    expect(r.get('BBB')?.peso).toBe(0);
  });

  it('cuenta un vehículo como su subyacente y junta varios vehículos', () => {
    const r = posicionesDelBrief([
      { ticker: 'VH1', tenencia_usd: 30, subyacente: 'sbyc' },
      { ticker: 'VH2', tenencia_usd: 70, subyacente: 'SBYC' },
      { ticker: 'OTRO', tenencia_usd: 10 },
    ], ['SBYC', 'OTRO']);
    expect(r.get('SBYC')).toEqual({
      peso: 100,
      vehiculos: [{ ticker: 'VH2', peso: 70 }, { ticker: 'VH1', peso: 30 }],
    });
    expect(r.has('VH1')).toBe(false);
  });

  it('si el brief nombra al vehículo, queda bajo su propio ticker', () => {
    const r = posicionesDelBrief([{ ticker: 'VH1', tenencia_usd: 30, subyacente: 'SBYC' }], ['VH1', 'SBYC']);
    expect(r.get('VH1')?.peso).toBe(30);
    expect(r.has('SBYC')).toBe(false);
  });
});

describe('variacionDePosicion', () => {
  const p = { peso: 100, vehiculos: [{ ticker: 'VH2', peso: 75 }, { ticker: 'VH1', peso: 25 }] };

  it('pondera por tenencia', () => {
    const v = variacionDePosicion(p, (t) => (t === 'VH2' ? 0.04 : -0.04));
    expect(v).toBeCloseTo(0.02, 10);
  });

  it('ignora los vehículos sin dato y da null si ninguno tiene', () => {
    expect(variacionDePosicion(p, (t) => (t === 'VH1' ? 0.01 : null))).toBeCloseTo(0.01, 10);
    expect(variacionDePosicion(p, () => undefined)).toBeNull();
  });
});

describe('mesDeTenencias', () => {
  it('toma el último mes en o antes de la fecha', () => {
    expect(mesDeTenencias(['2026-03', '2026-01', '2026-05'], '2026-04-18')).toBe('2026-03');
    expect(mesDeTenencias(['2026-03'], '2025-12-01')).toBe('2026-03');
    expect(mesDeTenencias([], '2026-01-01')).toBeNull();
  });
});

describe('cartera argentina en el brief', () => {
  const t = (ticker: string, SECTOR_GEO: string, RENTA: string, TIPO: string) => ({ ticker, SECTOR_GEO, RENTA, TIPO });

  it('separa bonos y acciones argentinas y deja afuera los FCI de liquidez', () => {
    expect(claseArgentina(t('BONOA', 'ARG', 'FIJA', 'ARGY'))).toBe('BONOS');
    expect(claseArgentina(t('FONDOACC', 'ARG', 'VAR', 'ETF'))).toBe('ACCIONES');
    expect(claseArgentina(t('LIQUIDEZ', 'ARG', 'FIJA', 'FCI'))).toBeNull();
    expect(claseArgentina(t('CEDEAR', 'EU', 'VAR', 'ACCION'))).toBeNull();
  });

  it('le pone a cada bono su grupo de tasa; si no lo tiene, lo deduce de MONEDA', () => {
    const grupos = new Map([['BONOA', 'CER']]);
    const conMoneda = (ticker: string, MONEDA: string) => ({ ...t(ticker, 'ARG', 'FIJA', 'ARGY'), MONEDA });
    expect(grupoArgentina(conMoneda('bonoa', 'USD'), grupos)).toBe('CER'); // manda el grupo de tasa
    expect(grupoArgentina(conMoneda('BONOB', 'PESO'), grupos)).toBe('ARS_TASA');
    expect(grupoArgentina(conMoneda('BONOC', 'DL'), grupos)).toBe('DOLLAR_LINKED');
    expect(grupoArgentina(conMoneda('ONXXO', 'USD'), grupos)).toBe('ONS_USD');
    expect(grupoArgentina(conMoneda('SOBXX', 'USD'), grupos)).toBe('USD');
    expect(grupoArgentina(t('BONOD', 'ARG', 'FIJA', 'ARGY'), grupos)).toBe('BONOS_ARG');
    expect(grupoArgentina(t('FONDOACC', 'ARG', 'VAR', 'ETF'), grupos)).toBe('ACCIONES_ARG');
    expect(grupoArgentina(t('LIQUIDEZ', 'ARG', 'FIJA', 'FCI'), grupos)).toBeNull();
  });

  it('agrupa los bonos bajo su grupo como a un vehículo bajo su subyacente', () => {
    const r = posicionesDelBrief([
      { ticker: 'BONOA', tenencia_usd: 300, subyacente: 'CER' },
      { ticker: 'BONOB', tenencia_usd: 100, subyacente: 'CER' },
    ], ['CER']);
    expect(r.get('CER')?.peso).toBe(400);
  });

  it('nombra los grupos y deja los tickers como están', () => {
    expect(nombreEnBrief('DOLLAR_LINKED')).toBe('Bonos dólar linked');
    expect(nombreEnBrief('DOLLAR_LINKED', false)).toBe('Dólar linked');
    expect(nombreEnBrief('VTI')).toBe('VTI');
  });
});
