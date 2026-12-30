import { describe, expect, it } from 'vitest';
import { products } from './catalog';
import { formatOhms, resistorValues } from './catalog-series.ts';
import { ledResistor, resistorBands } from './resistors.ts';

describe('calculadoras', () => {
  it('lee las bandas de cualquier valor del catálogo', () => {
    const names = (ohms: number) => resistorBands(ohms).map(band => band.name);
    expect(names(220)).toEqual(['rojo', 'rojo', 'café', 'dorado']);
    expect(names(4700)).toEqual(['amarillo', 'violeta', 'rojo', 'dorado']);
    expect(names(10)).toEqual(['café', 'negro', 'negro', 'dorado']);
    expect(names(1_000_000)).toEqual(['café', 'negro', 'verde', 'dorado']);
    for (const ohms of resistorValues) expect(resistorBands(ohms), String(ohms)).toHaveLength(4);
    expect(resistorBands(0)).toEqual([]);
  });

  it('elige el valor comercial que no rebasa la corriente', () => {
    const result = ledResistor(5, 2, 15, resistorValues)!;
    expect(result.ohms).toBe(220);
    expect(result.milliamps).toBeCloseTo(13.64, 1);
    expect(ledResistor(12, 2, 10, resistorValues)!.ohms).toBe(1000);
    for (const [supply, forward, current] of [[2, 3.2, 15], [5, 2, 0], [NaN, 2, 15], [5, 2, -1]] as const) expect(ledResistor(supply, forward, current, resistorValues)).toBeNull();
  });

  it('cada valor calculable tiene una ficha', () => {
    for (const ohms of resistorValues.filter(value => value !== 220)) expect(products.some(product => product.name === `Resistencia ${formatOhms(ohms)} · 10 piezas`), String(ohms)).toBe(true);
  });
});
