/** Código de colores de 4 bandas: dos cifras, multiplicador y tolerancia de 5 % (dorado). */
export const bandColors = [
  { name: 'negro', hex: '#23282a' }, { name: 'café', hex: '#6b4327' }, { name: 'rojo', hex: '#a8362b' }, { name: 'naranja', hex: '#d9822b' }, { name: 'amarillo', hex: '#dcb53c' },
  { name: 'verde', hex: '#2f8a5b' }, { name: 'azul', hex: '#2f5b94' }, { name: 'violeta', hex: '#7a5cc7' }, { name: 'gris', hex: '#8b918e' }, { name: 'blanco', hex: '#fafaf7' },
] as const;
export const gold = { name: 'dorado', hex: '#b08a2e' } as const;

export function resistorBands(ohms: number) {
  if (!Number.isFinite(ohms) || ohms < 10 || ohms >= 1e11) return [];
  let exponent = Math.floor(Math.log10(ohms)) - 1;
  let digits = Math.round(ohms / 10 ** exponent);
  if (digits === 100) { digits = 10; exponent++; }
  return [bandColors[Math.floor(digits / 10)]!, bandColors[digits % 10]!, bandColors[exponent]!, gold];
}

/** Primer valor comercial que no rebasa la corriente deseada. Devuelve null si los datos no permiten encender el LED. */
export function ledResistor(supply: number, forward: number, milliamps: number, values: readonly number[]) {
  if (![supply, forward, milliamps].every(value => Number.isFinite(value) && value > 0) || supply <= forward) return null;
  const exact = (supply - forward) / (milliamps / 1000);
  const ohms = [...values].sort((a, b) => a - b).find(value => value >= exact - 1e-9);
  if (!ohms) return null;
  const current = (supply - forward) / ohms;
  return { exact, ohms, milliamps: current * 1000, milliwatts: current * current * ohms * 1000 };
}
