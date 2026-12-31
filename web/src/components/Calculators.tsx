import { useState } from 'react';
import { productUrl } from '../data/catalog';
import { formatOhms, resistorValues, seriesProducts } from '../data/catalog-series.ts';
import { bandColors, ledResistor, resistorBands } from '../data/resistors.ts';

const leds = [['Rojo', '2'], ['Amarillo o ámbar', '2.1'], ['Verde', '2.2'], ['Azul o blanco', '3.2']] as const;
const number = (value: string) => Number(value.replace(',', '.'));
const round = (value: number) => value.toLocaleString('es-MX', { maximumFractionDigits: 1 });
const productFor = (ohms: number) => ohms === 220 ? 'ES-C001' : seriesProducts.find(product => product.name.startsWith(`Resistencia ${formatOhms(ohms)} ·`))?.sku;

function Bands({ ohms }: { ohms: number }) {
  const bands = resistorBands(ohms);
  return <figure className="resistor-figure"><svg viewBox="0 0 240 60" aria-hidden="true"><path d="M10 30h220" stroke="var(--art-steel)" strokeWidth="5" /><rect x="60" y="8" width="120" height="44" rx="16" fill="var(--art-sand)" />
    {bands.map((band, n) => <rect key={n} x={[78, 98, 118, 152][n]} y="8" width="10" height="44" fill={band.hex} />)}</svg>
    <figcaption>{bands.map(band => band.name).join(', ')}</figcaption></figure>;
}

export default function Calculators() {
  const [supply, setSupply] = useState('5');
  const [forward, setForward] = useState('2');
  const [current, setCurrent] = useState('15');
  const [digits, setDigits] = useState([4, 7, 2]);
  const result = ledResistor(number(supply), number(forward), number(current), resistorValues);
  const sku = result && productFor(result.ohms);
  const ohms = (digits[0]! * 10 + digits[1]!) * 10 ** digits[2]!;
  const match = resistorValues.includes(ohms) ? productFor(ohms) : undefined;
  return <div className="calculators">
    <section className="shop-panel" aria-labelledby="led-title"><h2 id="led-title">Resistencia para un LED</h2>
      <p>Calcula la resistencia en serie para un solo LED.</p>
      <div className="calculator-fields">
        <label htmlFor="led-supply">Voltaje de la fuente (V)</label><input id="led-supply" inputMode="decimal" value={supply} onChange={event => setSupply(event.target.value)} />
        <label htmlFor="led-color">Color del LED</label><select id="led-color" value={forward} onChange={event => setForward(event.target.value)}>{leds.map(([name, volts]) => <option key={volts} value={volts}>{name} · {volts} V</option>)}</select>
        <label htmlFor="led-current">Corriente deseada (mA)</label><input id="led-current" inputMode="decimal" value={current} onChange={event => setCurrent(event.target.value)} />
      </div>
      <div role="status">{result ? <><p className="calculator-result">{formatOhms(result.ohms)}</p>
        <p>El cálculo exacto da {round(result.exact)} Ω. Con el valor comercial circulan {round(result.milliamps)} mA y la resistencia disipa {round(result.milliwatts)} mW.</p>
        {result.milliwatts > 125 && <p className="shop-warning">Disipa más de la mitad de 1/4 W. Usa una resistencia de mayor potencia.</p>}</>
        : <p className="shop-warning">Usa números mayores que cero y una fuente con más voltaje que el LED.</p>}</div>
      {result && <Bands ohms={result.ohms} />}
      {sku && <a className="button secondary" href={productUrl(sku)}>Ver resistencia de {formatOhms(result.ohms)}</a>}
      <p className="shop-fine-print">Usa voltajes típicos. Confirma los datos en la hoja técnica de tu LED.</p>
    </section>
    <section className="shop-panel" aria-labelledby="bands-title"><h2 id="bands-title">Código de colores</h2>
      <p>Elige las tres primeras bandas de una resistencia de cuatro.</p>
      <div className="calculator-fields">{['Primera banda', 'Segunda banda', 'Multiplicador'].map((label, n) => <div key={label} className="calculator-field"><label htmlFor={`band-${n}`}>{label}</label>
        <select id={`band-${n}`} value={digits[n]} onChange={event => setDigits(digits.map((digit, index) => index === n ? Number(event.target.value) : digit))}>
          {bandColors.map((color, value) => n === 0 && value === 0 ? null : <option key={color.name} value={value}>{color.name[0]!.toUpperCase() + color.name.slice(1)}</option>)}</select></div>)}</div>
      <p className="calculator-result" role="status">{formatOhms(ohms)}</p>
      <Bands ohms={ohms} />
      {match ? <a className="button secondary" href={productUrl(match)}>Ver resistencia de {formatOhms(ohms)}</a> : <p className="shop-fine-print">Este valor no está en nuestro catálogo de referencia.</p>}
    </section>
  </div>;
}
