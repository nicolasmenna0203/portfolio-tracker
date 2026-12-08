import { describe, it, expect } from 'vitest';
import { geometriaBarra } from './barraVariacion';

// Montos sintéticos sobre un total de 1000 para leer los % directo.
describe('geometriaBarra', () => {
  it('suba: el verde termina en la participación actual', () => {
    const g = geometriaBarra(200, 150, 1000, true);
    expect(g.solido).toBeCloseTo(15);
    expect(g.segInicio).toBeCloseTo(15);
    expect(g.segAncho).toBeCloseTo(5);
    expect(g.segInicio + g.segAncho).toBeCloseTo(20);
    expect(g.suba).toBe(true);
    expect(g.centro).toBeCloseTo(17.5);
  });

  it('baja: el sólido es la participación actual y el rojo va por fuera', () => {
    const g = geometriaBarra(300, 380, 1000, true);
    expect(g.solido).toBeCloseTo(30);
    expect(g.segInicio).toBeCloseTo(30);
    expect(g.segAncho).toBeCloseTo(8);
    expect(g.suba).toBe(false);
  });

  it('el largo del segmento es la plata movida sobre el total actual', () => {
    const g = geometriaBarra(120, 170, 1000, true);
    expect(g.segAncho).toBeCloseTo((50 / 1000) * 100);
  });

  it('categoría nueva: todo el % actual es suba', () => {
    const g = geometriaBarra(100, 0, 1000, true);
    expect(g.solido).toBe(0);
    expect(g.segAncho).toBeCloseTo(10);
    expect(g.suba).toBe(true);
  });

  it('categoría que desaparece: todo lo anterior es baja', () => {
    const g = geometriaBarra(0, 100, 1000, true);
    expect(g.solido).toBe(0);
    expect(g.segAncho).toBeCloseTo(10);
    expect(g.suba).toBe(false);
  });

  it('sin mes anterior no hay segmento', () => {
    const g = geometriaBarra(250, 0, 1000, false);
    expect(g.solido).toBeCloseTo(25);
    expect(g.segAncho).toBe(0);
  });

  it('el fantasma no pasa del 100% si el total cayó mucho', () => {
    const g = geometriaBarra(900, 1500, 1000, true);
    expect(g.solido).toBeCloseTo(90);
    expect(g.segInicio + g.segAncho).toBe(100);
  });

  it('sin variación el segmento es nulo', () => {
    const g = geometriaBarra(400, 400, 1000, true);
    expect(g.solido).toBeCloseTo(40);
    expect(g.segAncho).toBe(0);
    expect(g.suba).toBe(true);
  });

  it('total cero no divide por cero', () => {
    const g = geometriaBarra(0, 0, 0, true);
    expect(g).toEqual({ solido: 0, segInicio: 0, segAncho: 0, suba: true, centro: 0 });
  });
});
