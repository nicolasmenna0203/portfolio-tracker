import { describe, it, expect } from 'vitest';
import { posicionesDelBrief, variacionDePosicion, mesDeTenencias } from './variacionBrief';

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
