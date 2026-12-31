import type { ReactNode } from 'react';
import { seriesDrawings } from '../data/catalog-series.ts';
import { resistorBands } from '../data/resistors.ts';

const dark = 'var(--art-dark)', metal = 'var(--art-metal)', steel = 'var(--art-steel)', gold = 'var(--art-gold)', red = 'var(--art-red)', blue = 'var(--art-blue)', green = 'var(--art-green)',
  amber = 'var(--art-amber)', violet = 'var(--art-violet)', pale = 'var(--art-pale)', ink = 'var(--art-ink)', tileLabel = 'var(--art-label)', lcd = 'var(--art-lcd)';
const range = (count: number) => Array.from({ length: count }, (_, index) => index);
const text = (value: string, x: number, y: number, size = 13, fill = pale) =>
  <text x={x} y={y} fill={fill} fontSize={size} fontWeight="600" fontFamily="JetBrains Mono, monospace" textAnchor="middle">{value}</text>;

const resistor = (y: number, bands: readonly string[]) => <g key={y}><path d={`M34 ${y}h172`} stroke={metal} strokeWidth="4" />
  <rect x="82" y={y - 12} width="76" height="24" rx="10" fill="var(--art-sand)" />{bands.map((color, n) => <path key={n} d={`M${96 + n * 15} ${y - 12}v24`} stroke={color} strokeWidth="6" />)}</g>;
const led = (x: number, color: string, scale = 1) => <g key={x} transform={`translate(${x} 0) scale(${scale})`}>
  <path d="M-8 92v46M8 92v38" stroke={metal} strokeWidth="4" /><path d="M-20 84V54a20 20 0 0 1 40 0v30Z" fill={color} /><rect x="-25" y="82" width="50" height="11" rx="3" fill={color} />
  <path d="M-11 72V56a12 12 0 0 1 7-11" stroke={pale} strokeWidth="4" strokeLinecap="round" opacity=".7" /></g>;
const canister = (x: number, height: number, label: string, color = blue) => <g key={x}><path d={`M${x - 9} 116v32M${x + 9} 116v26`} stroke={metal} strokeWidth="4" />
  <rect x={x - 24} y={120 - height} width="48" height={height} rx="6" fill={color} /><path d={`M${x + 16} ${126 - height}v${height - 12}`} stroke={pale} strokeWidth="7" opacity=".6" />{text(label, x - 5, 126 - height / 2, 11)}</g>;
const legs = (y: number, xs: readonly number[]) => xs.map(x => <path key={x} d={`M${x} ${y}v${150 - y}`} stroke={metal} strokeWidth="5" />);
const to220 = (label: string) => <><rect x="80" y="14" width="80" height="34" rx="3" fill={metal} /><circle cx="120" cy="30" r="8" fill="var(--image-surface)" />{legs(104, [98, 120, 142])}<rect x="80" y="46" width="80" height="60" rx="3" fill={dark} />{text(label, 120, 82, label.length > 6 ? 14 : 18)}</>;
const chip = (label: string, pins: number) => <>{range(pins).map(n => <path key={n} d={`M${120 + (n - (pins - 1) / 2) * 26} 34v92`} stroke={metal} strokeWidth="9" />)}
  <rect x={120 - pins * 15} y="48" width={pins * 30} height="64" rx="4" fill={dark} /><circle cx={120 - pins * 15 + 11} cy="100" r="4" fill={metal} />{text(label, 120, 85, 17)}</>;
/** Placa genérica con pines; el rótulo identifica el modelo de la ficha. */
const board = (label: string, color: string, inside?: ReactNode, width = 156) => <><rect x={120 - width / 2} y="32" width={width} height="96" rx="6" fill={color} />
  {range(Math.floor((width - 16) / 14)).map(n => <g key={n} fill={gold}><rect x={120 - width / 2 + 10 + n * 14} y="37" width="6" height="6" /><rect x={120 - width / 2 + 10 + n * 14} y="117" width="6" height="6" /></g>)}{inside}{text(label, 120, 110, 13)}</>;
const usb = (x: number) => <rect x={x} y="62" width="28" height="26" rx="3" fill={metal} />;
const square = (x: number, y: number, size: number, color = dark) => <rect x={x} y={y} width={size} height={size} rx="3" fill={color} />;
const wire = (color: string, d: string, width = 5) => <path d={d} stroke={color} strokeWidth={width} strokeLinecap="round" />;
const cable = (color: string, end: ReactNode) => <>{wire(color, 'M80 58c60 0 54 52 8 52s-34 32 32 32 70-40 44-80', 7)}<rect x="42" y="44" width="42" height="28" rx="4" fill={color} /><rect x="20" y="49" width="24" height="18" fill={metal} /><path d="M26 55h5m4 0h5" stroke={dark} strokeWidth="3" /><rect x="149" y="30" width="28" height="34" rx="4" fill={color} />{end}</>;
const adapter = (label: string) => <><rect x="62" y="26" width="84" height="92" rx="9" fill={dark} /><path d="M40 52h22M40 88h22" stroke={metal} strokeWidth="8" />{text(label, 104, 78, 22)}{wire(dark, 'M104 118c0 32 60 26 60 0s14-32 30-32')}<rect x="190" y="79" width="26" height="14" rx="3" fill={steel} /></>;
const cells = (count: number) => <><rect x="36" y={80 - count * 14 - 5} width="150" height={count * 28 + 10} rx="6" fill={dark} />{range(count).map(n => { const y = 80 - count * 14 + n * 28; return <g key={n}><rect x="46" y={y + 2} width="130" height="24" rx="3" fill="var(--art-graphite)" /><path d={`M${n % 2 ? 54 : 168} ${y + 7}v14`} stroke={metal} strokeWidth="5" /></g>; })}
  {wire(red, 'M186 66c16 0 12-18 28-18', 3)}{wire(dark, 'M186 94c16 0 12 18 28 18', 3)}</>;
const caiman = (y: number, color: string) => <g key={y}>{wire(color, `M66 ${y}c36-22 72 22 108 0`, 4)}<path d={`M66 ${y - 7}H46L24 ${y - 2}v4l22 5h20ZM174 ${y - 7}h20l22 5v4l-22 5h-20Z`} fill={color} /></g>;

/** Dibujos propios de las fichas de referencia. No documentan especificaciones. */
export const extraDrawings: Readonly<Record<string, ReactNode>> = {
  'ES-C005': [[red, violet, amber], [ink, amber, red], [green, blue, ink], [amber, ink, violet]].map((bands, n) => resistor(26 + n * 36, bands)),
  'ES-C006': <>{legs(100, [98, 120, 142])}<circle cx="120" cy="76" r="44" fill={blue} /><circle cx="120" cy="76" r="25" fill={metal} /><path d="M120 76V55" stroke={dark} strokeWidth="5" strokeLinecap="round" /></>,
  'ES-C007': <>{legs(90, [106, 134])}<circle cx="120" cy="66" r="44" fill="var(--art-cream)" /><path d="M92 50h52a8 8 0 0 1 0 16H96a8 8 0 0 0 0 16h52" stroke={red} strokeWidth="5" /></>,
  'ES-C008': <>{legs(80, [108, 132])}<path d="M120 24c22 0 32 18 28 34-4 18-18 34-28 34s-24-16-28-34c-4-16 6-34 28-34Z" fill={dark} />{text('10k', 120, 62, 15)}</>,
  'ES-C009': [canister(62, 58, '10'), canister(120, 78, '100'), canister(178, 98, '470')],
  'ES-C010': canister(120, 98, '1000', dark),
  'ES-C011': [led(74, red, .9), led(120, red), led(168, red, .9)],
  'ES-C012': [led(74, red), led(120, green), led(166, blue)],
  'ES-C013': <>{range(5).map(n => <path key={n} d={`M${92 + n * 14} 14v132`} stroke={metal} strokeWidth="4" />)}<rect x="76" y="22" width="88" height="116" rx="5" fill={dark} /><path d="M104 40h32M104 80h32M104 120h32M100 45v30M140 45v30M100 85v30M140 85v30" stroke="var(--art-signal)" strokeWidth="8" strokeLinecap="round" /></>,
  'ES-C014': <>{legs(92, [98, 120, 142])}<path d="M80 96V60a40 40 0 0 1 80 0v36Z" fill={dark} />{text('2N2222', 120, 74, 15)}</>,
  'ES-C015': to220('IRFZ44N'),
  'ES-C016': [40, 80, 120].map(y => <g key={y}><path d={`M30 ${y}h180`} stroke={metal} strokeWidth="4" /><rect x="84" y={y - 13} width="72" height="26" rx="3" fill={dark} /><path d={`M144 ${y - 13}v26`} stroke={metal} strokeWidth="8" /></g>),
  'ES-C017': chip('NE555', 4),
  'ES-C018': chip('817', 2),
  'ES-C019': <>{legs(112, [96, 120, 144])}<rect x="76" y="70" width="88" height="46" rx="4" fill={red} /><rect x="102" y="50" width="36" height="22" fill={metal} /><path d="m120 54 16-38" stroke={steel} strokeWidth="12" strokeLinecap="round" /></>,
  'ES-C020': <>{range(14).map(n => <path key={n} d={`M${29 + n * 14} 36v88`} stroke={gold} strokeWidth="4" />)}<rect x="20" y="68" width="200" height="20" fill={dark} /></>,
  'ES-D005': board('UNO', blue, <>{usb(34)}<rect x="40" y="98" width="22" height="16" fill={dark} /><rect x="92" y="62" width="88" height="24" rx="3" fill={dark} /></>),
  'ES-D006': <g transform="translate(0 40) scale(1 .5)">{board('', blue, <>{usb(26)}<rect x="88" y="60" width="38" height="42" fill={dark} /></>, 180)}</g>,
  'ES-D007': board('ESP32', dark, <><rect x="50" y="50" width="72" height="42" rx="3" fill={metal} /><path d="M56 54h10v32h10V54h10v32h10V54" stroke={dark} strokeWidth="2" />{square(140, 58, 22, steel)}{usb(178)}</>, 170),
  'ES-D008': board('ESP8266', 'var(--art-navy)', <><rect x="52" y="50" width="56" height="42" rx="3" fill={metal} />{square(128, 58, 22)}{usb(176)}</>, 164),
  'ES-D009': board('RP2040', green, <>{square(106, 56, 34)}{usb(34)}<rect x="164" y="64" width="16" height="22" fill={metal} /></>, 160),
  'ES-D010': <>{legs(112, [102, 114, 126, 138])}<rect x="26" y="34" width="188" height="82" rx="5" fill={blue} />{[72, 168].map(x => <g key={x}><circle cx={x} cy="75" r="33" fill={metal} /><circle cx={x} cy="75" r="24" fill={dark} /><circle cx={x} cy="75" r="7" fill={steel} /></g>)}</>,
  'ES-D011': <>{legs(112, [96, 112, 128, 144])}<rect x="74" y="16" width="92" height="100" rx="5" fill="var(--art-blue-soft)" />{range(4).flatMap(y => range(4).map(x => <rect key={`${x}-${y}`} x={85 + x * 19} y={28 + y * 20} width="13" height="12" fill={blue} />))}</>,
  'ES-D012': <>{legs(118, [106, 120, 134])}<rect x="52" y="86" width="136" height="36" rx="4" fill={green} /><path d="M72 88a48 48 0 0 1 96 0Z" fill={pale} stroke={metal} strokeWidth="2" /><path d="M96 86c0-20 8-36 24-44 16 8 24 24 24 44M120 42v44M78 68h84" stroke={metal} strokeWidth="2" /></>,
  'ES-D013': <>{legs(118, [96, 112, 128, 144])}<rect x="52" y="30" width="136" height="94" rx="5" fill={blue} /><circle cx="120" cy="70" r="33" fill={metal} /><circle cx="120" cy="70" r="24" stroke={steel} strokeWidth="3" strokeDasharray="4 4" />{text('MQ-2', 120, 118, 12)}</>,
  'ES-D014': <><rect x="80" y="14" width="80" height="44" rx="4" fill={dark} /><path d="M80 56h28v78l-14 12-14-12ZM132 56h28v78l-14 12-14-12Z" fill={dark} /><path d="M94 66v66M146 66v66" stroke={gold} strokeWidth="9" /></>,
  'ES-D015': board('MPU-6050', blue, <>{square(106, 54, 28)}<path d="M62 86V56m-7 8 7-9 7 9M62 86h28m-8-7 9 7-9 7" stroke={pale} strokeWidth="3" /></>, 144),
  'ES-D016': board('HC-05', green, <><rect x="58" y="52" width="74" height="42" rx="2" fill={blue} />{square(70, 60, 24)}<path d="M150 60v28m0-28 11 8-22 14m11 6 11-8-22-14" stroke={pale} strokeWidth="3" /></>, 150),
  'ES-D017': board('RELEVADOR', blue, <><rect x="76" y="50" width="62" height="44" rx="3" fill="var(--art-blue-soft)" /><rect x="154" y="50" width="28" height="44" fill={green} />{[60, 72, 84].map(y => <circle key={y} cx="168" cy={y} r="4" fill={metal} />)}</>, 146),
  'ES-D018': <><rect x="24" y="30" width="192" height="100" rx="5" fill={green} /><rect x="38" y="46" width="164" height="68" rx="3" fill={dark} /><rect x="46" y="54" width="148" height="52" fill="var(--art-lcd-green)" />{text('TEMP: 24 C', 120, 76, 17, ink)}{text('LISTO', 120, 97, 17, ink)}</>,
  'ES-D019': <><rect x="62" y="56" width="104" height="70" rx="5" fill="var(--art-blue-soft)" /><path d="M42 72h20M166 72h20" stroke="var(--art-blue-soft)" strokeWidth="14" /><circle cx="136" cy="54" r="14" fill="var(--art-blue-soft)" /><path d="m136 40 52-20" stroke={pale} strokeWidth="13" strokeLinecap="round" /><circle cx="136" cy="40" r="6" fill={metal} />{wire(amber, 'M62 112c-22 0-18 24-38 24', 6)}</>,
  'ES-D020': board('L298N', red, <><path d="M92 48h56v40H92zM102 48v40m12-40v40m12-40v40m12-40v40" stroke={dark} strokeWidth="6" />{square(48, 58, 24, blue)}{square(168, 58, 24, blue)}</>, 160),
  'ES-D021': <><rect x="62" y="16" width="116" height="122" rx="5" fill={blue} />{range(4).map(n => <circle key={n} cx={99 + n * 14} cy="26" r="4" fill={gold} />)}<rect x="70" y="42" width="100" height="70" fill={dark} />{text('24.5°', 120, 84, 24, 'var(--art-blue-light)')}</>,
  'ES-D022': <><circle cx="112" cy="78" r="54" fill={metal} /><circle cx="112" cy="78" r="42" stroke={steel} strokeWidth="3" /><circle cx="112" cy="52" r="10" fill={gold} /><path d="M46 78H34M178 78h12" stroke={steel} strokeWidth="13" />{[red, amber, blue, violet].map((color, n) => <g key={color}>{wire(color, `M${100 + n * 8} 130c0 16 60 ${2 + n * 5} 96 ${2 + n * 5}`, 3)}</g>)}</>,
  'ES-D023': <><rect x="112" y="60" width="98" height="40" rx="5" fill={gold} /><rect x="190" y="66" width="26" height="28" fill={metal} /><circle cx="86" cy="80" r="56" fill={dark} /><circle cx="86" cy="80" r="38" fill={gold} />{range(3).map(n => <path key={n} d="M52 80h68" stroke={dark} strokeWidth="5" transform={`rotate(${n * 60} 86 80)`} />)}<circle cx="86" cy="80" r="9" fill={dark} /></>,
  'ES-D024': <><rect x="30" y="24" width="104" height="112" rx="5" fill={blue} />{[34, 25, 16].map(r => <rect key={r} x={82 - r} y={72 - r} width={r * 2} height={r * 2} rx="4" stroke={gold} strokeWidth="2" />)}{text('RC522', 82, 128, 12)}<rect x="150" y="46" width="62" height="86" rx="7" fill={pale} stroke={metal} strokeWidth="2" /><path d="M172 78a14 14 0 0 1 0 20m8-28a24 24 0 0 1 0 36" stroke={steel} strokeWidth="4" /></>,
  'ES-H005': <g transform="rotate(-28 120 80)"><path d="M14 80h34" stroke={metal} strokeWidth="6" strokeLinecap="round" /><path d="M46 80h52" stroke={steel} strokeWidth="13" /><rect x="96" y="66" width="92" height="28" rx="12" fill={blue} /><rect x="96" y="62" width="14" height="36" rx="4" fill={dark} />{wire(dark, 'M188 80c22 0 16 20 40 20')}</g>,
  'ES-H006': <><rect x="72" y="28" width="96" height="104" fill={metal} />{range(9).map(n => <path key={n} d={`M72 ${36 + n * 11}h96`} stroke={steel} strokeWidth="3" />)}<rect x="58" y="22" width="20" height="116" rx="5" fill={dark} /><rect x="162" y="22" width="20" height="116" rx="5" fill={dark} />{wire(metal, 'M150 130c0 22 40 16 56 6', 4)}</>,
  'ES-H007': <g transform="rotate(-24 120 80)"><path d="M12 80h36" stroke={pale} strokeWidth="9" /><path d="M46 68h20v24H46Z" fill={dark} /><rect x="64" y="62" width="104" height="36" rx="5" fill={blue} /><path d="M168 80h34" stroke={metal} strokeWidth="7" /><path d="M204 66v28" stroke={dark} strokeWidth="10" strokeLinecap="round" /><circle cx="140" cy="62" r="7" fill={red} /></g>,
  'ES-H008': <><circle cx="96" cy="78" r="54" fill={blue} /><circle cx="96" cy="78" r="38" fill="var(--art-copper)" /><circle cx="96" cy="78" r="26" stroke="var(--art-brown)" strokeWidth="3" /><circle cx="96" cy="78" r="13" fill={pale} /><path d="M96 124h118" stroke="var(--art-copper)" strokeWidth="13" /><path d="m104 118 12 12 12-12 12 12 12-12 12 12 12-12 12 12 12-12" stroke="var(--art-brown)" strokeWidth="2" /></>,
  'ES-H009': <><rect x="66" y="58" width="108" height="72" rx="8" fill={amber} /><rect x="60" y="34" width="120" height="28" rx="6" fill={dark} /><rect x="66" y="78" width="108" height="32" fill={pale} />{text('FLUX', 120, 101, 18, ink)}</>,
  'ES-H010': <><path d="M112 74c-18 22-28 42-30 70M128 74c18 22 28 42 30 70" stroke={amber} strokeWidth="15" strokeLinecap="round" /><path d="M96 14h20v62H96ZM124 14h20v62h-20Z" fill={steel} />{[24, 38, 52].map((y, n) => <circle key={y} cx="120" cy={y} r={7 - n * 1.5} fill="var(--image-surface)" />)}<circle cx="120" cy="76" r="9" fill={dark} /></>,
  'ES-H011': <g transform="rotate(38 120 80)"><path d="M120 4C108 46 102 98 116 152M120 4c12 42 18 94 4 148" stroke={steel} strokeWidth="8" strokeLinecap="round" /><path d="M108 66v36M132 66v36" stroke={dark} strokeWidth="5" /></g>,
  'ES-H012': <><rect x="70" y="128" width="100" height="14" rx="5" fill={dark} /><path d="M120 128V84M54 92h132" stroke={steel} strokeWidth="6" /><path d="m54 92-20-20m152 20 22-10" stroke={metal} strokeWidth="9" strokeLinecap="round" /><path d="M120 84V74" stroke={steel} strokeWidth="6" /><circle cx="120" cy="46" r="30" fill="var(--art-glass)" stroke={dark} strokeWidth="7" /></>,
  'ES-H013': [[red, 58], [dark, 102]].map(([color, y]) => <g key={color}><path d={`M24 ${y}h44`} stroke={metal} strokeWidth="4" /><path d={`M66 ${y}h58`} stroke={color as string} strokeWidth="16" strokeLinecap="round" />{wire(color as string, `M124 ${y}c40 0 36 ${y === 58 ? -34 : 34} 86 ${y === 58 ? -24 : 24}`)}</g>),
  'ES-H014': <><rect x="50" y="18" width="140" height="124" rx="8" fill={green} /><rect x="64" y="30" width="112" height="56" rx="3" fill={lcd} /><path d="M92 58h18m0-14v28m0-20 18-10m-18 24 18 10" stroke={dark} strokeWidth="4" />{text('NPN', 152, 63, 13, ink)}<rect x="66" y="100" width="66" height="26" rx="3" fill={blue} />{range(7).map(n => <circle key={n} cx={74 + n * 8.3} cy="113" r="2.5" fill={dark} />)}<circle cx="160" cy="113" r="12" fill={red} /></>,
  'ES-H015': <><path d="M22 66h196v18H22Z" fill={metal} /><path d="M22 66h22v66L26 104ZM76 66h20v38l-20 28ZM30 66V38l14 28M76 66l12-28v28" fill={steel} />{range(12).map(n => <path key={n} d={`M${142 + n * 6} 84v-7`} stroke={dark} strokeWidth="1.5" />)}<rect x="76" y="52" width="66" height="46" rx="4" fill={dark} /><rect x="83" y="60" width="52" height="22" fill={lcd} />{text('12.40', 109, 76, 14, ink)}</>,
  'ES-H016': <><rect x="26" y="24" width="188" height="112" rx="8" fill={blue} /><path d="M38 96h164M38 38h164v86H38ZM80 96v28m40-28v28m40-28v28" stroke="var(--art-blue-light)" strokeWidth="3" />{range(10).map(n => <circle key={n} cx={52 + n * 15} cy="52" r="4" fill="var(--art-blue-light)" />)}</>,
  'ES-E005': to220('7805'),
  'ES-E006': to220('LM317'),
  'ES-E007': board('LM2596', blue, <><circle cx="70" cy="74" r="16" fill={metal} /><rect x="96" y="54" width="42" height="42" rx="3" fill={dark} /><circle cx="117" cy="75" r="13" stroke={amber} strokeWidth="6" /><circle cx="168" cy="74" r="16" fill={metal} /></>),
  'ES-E008': board('MT3608', 'var(--art-navy)', <>{square(74, 54, 38, steel)}{text('220', 93, 78, 13)}<rect x="140" y="56" width="26" height="24" fill={blue} /><path d="M146 68h14" stroke={gold} strokeWidth="4" /></>, 130),
  'ES-E009': board('TP4056', blue, <>{usb(50)}<rect x="96" y="58" width="44" height="30" rx="2" fill={dark} /><circle cx="162" cy="60" r="5" fill={red} /><circle cx="162" cy="80" r="5" fill="var(--art-blue-soft)" /></>, 128),
  'ES-E010': cells(1),
  'ES-E011': <><circle cx="102" cy="24" r="9" fill={metal} /><path d="M126 16h24v16h-24Z" fill={metal} /><rect x="78" y="30" width="84" height="112" rx="6" fill={dark} /><path d="M78 30h84v36H78Z" fill={amber} />{text('9V', 120, 116, 32)}</>,
  'ES-E012': <><rect x="68" y="32" width="96" height="42" rx="12" fill={dark} /><circle cx="94" cy="53" r="10" fill={metal} /><circle cx="138" cy="53" r="11" stroke={metal} strokeWidth="5" />{wire(red, 'M104 74c0 48 50 28 78 62', 4)}{wire('var(--art-graphite)', 'M126 74c0 34 50 16 82 44', 4)}</>,
  'ES-E013': adapter('5V'),
  'ES-E014': adapter('12V'),
  'ES-E015': board('3.3 / 5 V', dark, <>{usb(44)}<rect x="96" y="54" width="34" height="34" rx="4" fill={pale} /><circle cx="113" cy="71" r="10" fill={red} /><rect x="156" y="56" width="26" height="30" fill={steel} /></>),
  'ES-E016': cable(blue, <rect x="153" y="14" width="20" height="17" rx="7" fill={metal} />),
  'ES-E017': cable(red, <path d="M152 30V20l4-6h14l4 6v10Z" fill={metal} />),
  'ES-E018': <><path d="m56 26 128 0 24 104H32Z" fill={blue} stroke={dark} strokeWidth="5" /><path d="M50 52h140M44 78h152M38 104h164M98 26 88 130M142 26l10 104" stroke="var(--art-blue-light)" strokeWidth="2" /></>,
  'ES-E019': [[30, red], [55, dark], [80, green], [105, amber], [130, blue]].map(([y, color]) => caiman(y as number, color as string)),
  'ES-E020': cells(4),
};

const tag = (label: string, y = 151) => text(label, 120, y, 13, tileLabel);
/** Dibujos paramétricos para las series normalizadas. */
const shapes: Readonly<Record<string, (label: string, color: string, count: number) => ReactNode>> = {
  resistor: (label, _color, ohms) => <><path d="M24 72h192" stroke={metal} strokeWidth="6" /><rect x="64" y="46" width="112" height="52" rx="20" fill="var(--art-sand)" />
    {resistorBands(ohms).map((band, n) => <rect key={n} x={[82, 101, 120, 150][n]} y="46" width="10" height="52" fill={band.hex} />)}{tag(label.replace('R', ' Ω').replace(/(K|M)(\d?)$/, (_match, unit: string, digit: string) => `${digit ? `.${digit}` : ''} ${unit === 'K' ? 'k' : 'M'}Ω`), 136)}</>,
  canister: label => <>{legs(118, [106, 134])}<rect x="80" y="14" width="80" height="108" rx="8" fill={dark} /><path d="M148 24v90" stroke={metal} strokeWidth="9" />{text(label, 112, 66, 21)}{text('µF', 112, 88, 15)}</>,
  disc: label => <>{legs(86, [104, 136])}<circle cx="120" cy="60" r="44" fill={amber} />{text(label, 120, 68, 23, ink)}</>,
  film: label => <>{legs(100, [84, 156])}<rect x="66" y="30" width="108" height="76" rx="10" fill={green} />{text(label, 120, 76, 24)}</>,
  pot: label => <>{legs(108, [98, 120, 142])}<circle cx="120" cy="70" r="46" fill={green} /><circle cx="120" cy="54" r="19" fill={metal} /><path d="M120 54V38" stroke={dark} strokeWidth="4" />{text(label, 120, 100, 17)}</>,
  trimmer: label => <>{legs(104, [92, 120, 148])}<rect x="58" y="42" width="124" height="66" rx="4" fill={blue} /><rect x="152" y="30" width="20" height="14" fill={gold} /><path d="M162 30v8" stroke={dark} strokeWidth="3" />{text(label, 120, 82, 21)}</>,
  led: (label, color) => <><g stroke={dark} strokeOpacity=".25">{led(120, color, 1.05)}</g>{text(label, 178, 60, 13, tileLabel)}</>,
  pilot: (label, color) => <><circle cx="120" cy="74" r="56" fill={metal} /><circle cx="120" cy="74" r="44" fill={color} stroke={dark} strokeWidth="3" />{text(label, 120, 80, label.length > 4 ? 16 : 21, color === dark ? pale : ink)}</>,
  strip: (label, color) => <><path d="M20 80h200" stroke={gold} strokeWidth="46" />{range(5).map(n => <rect key={n} x={30 + n * 40} y="68" width="24" height="24" rx="3" fill={color} stroke={dark} />)}{tag(label, 128)}</>,
  to92: label => <>{legs(92, [98, 120, 142])}<path d="M78 98V60a42 42 0 0 1 84 0v38Z" fill={dark} />{text(label, 120, 76, 16)}</>,
  to220: label => to220(label),
  diode: (label, color) => <><path d="M24 70h192" stroke={metal} strokeWidth="6" /><rect x="70" y="46" width="100" height="48" rx="5" fill={color} /><path d="M154 46v48" stroke={color === dark ? metal : dark} strokeWidth="10" />{tag(label, 130)}</>,
  dip: (label, _color, pins) => { const width = Math.max(pins * 15, 100); return <>{range(pins).map(n => <path key={n} d={`M${120 + (n - (pins - 1) / 2) * (width / pins)} 34v92`} stroke={metal} strokeWidth="6" />)}<rect x={120 - width / 2} y="46" width={width} height="68" rx="4" fill={dark} /><circle cx={120 - width / 2 + 10} cy="104" r="4" fill={metal} />{text(label, 120, 85, label.length > 8 ? 14 : 17)}</>; },
  crystal: label => <>{legs(100, [98, 142])}<rect x="66" y="36" width="108" height="68" rx="30" fill={metal} stroke={steel} strokeWidth="3" />{text(label, 120, 77, 20, ink)}</>,
  fuse: label => <><rect x="44" y="52" width="152" height="40" rx="4" fill="var(--art-glass)" stroke={steel} strokeWidth="2" /><path d="M66 72h108" stroke={steel} strokeWidth="3" /><path d="M36 50h34v44H36ZM170 50h34v44h-34Z" fill={metal} />{tag(label, 128)}</>,
  relay: label => <>{legs(116, [72, 96, 144, 168])}<rect x="54" y="28" width="132" height="92" rx="6" fill={blue} />{text(label, 120, 82, 24)}</>,
  heatsink: () => <><rect x="58" y="112" width="124" height="18" fill={steel} />{range(7).map(n => <rect key={n} x={58 + n * 19} y="28" width="10" height="88" fill={steel} />)}</>,
  socket: (label, color, pins) => { const columns = Math.min(pins / 2, 14); const width = columns * 13 + 12; return <><rect x={120 - width / 2} y="36" width={width} height="78" rx="4" fill={color} />{range(columns).map(n => <g key={n} fill={gold}><rect x={120 - width / 2 + 9 + n * 13} y="42" width="7" height="13" /><rect x={120 - width / 2 + 9 + n * 13} y="95" width="7" height="13" /></g>)}{tag(label, 142)}</>; },
  header: (_label, _color, rowsCount) => <><rect x="20" y={70 - rowsCount * 13} width="200" height={rowsCount * 26 + 8} rx="3" fill={dark} />{range(rowsCount).flatMap(row => range(14).map(n => <rect key={`${row}-${n}`} x={26 + n * 14} y={81 - rowsCount * 13 + row * 26} width="7" height="12" fill={rowsCount > 1 ? gold : metal} />))}</>,
  terminal: (label, color, ways) => <><rect x={120 - ways * 21} y="38" width={ways * 42} height="78" rx="4" fill={color} stroke={dark} strokeOpacity=".3" />{range(ways).map(n => <g key={n}><circle cx={141 - ways * 21 + n * 42} cy="62" r="12" fill={metal} /><path d={`M${133 - ways * 21 + n * 42} 62h16`} stroke={dark} strokeWidth="3" /><rect x={130 - ways * 21 + n * 42} y="86" width="22" height="20" fill={dark} /></g>)}{label && tag(label, 142)}</>,
  plug: (label, color) => <><rect x="106" y="58" width="78" height="32" rx="5" fill={color} /><path d="M184 74h34" stroke={color} strokeWidth="9" /><path d="M36 74h72" stroke={metal} strokeWidth="17" />{tag(label, 128)}</>,
  bag: label => <><path d="M70 22h100v116H70Z" fill="var(--art-glass)" stroke={steel} strokeWidth="2" /><path d="M70 22h100v26H70Z" fill={blue} />{range(9).map(n => <circle key={n} cx={90 + (n % 3) * 30} cy={64 + Math.floor(n / 3) * 16} r="5" fill={steel} />)}{text(label, 120, 128, 14, ink)}</>,
  board: (label, color) => board(label, color, <>{usb(44)}{square(94, 54, 38, steel)}{square(150, 60, 24, color === dark ? steel : dark)}</>, 164),
  module: (label, color) => <><path d="M92 116v32M111 116v32M130 116v32M149 116v32" stroke={gold} strokeWidth="5" /><rect x="54" y="22" width="132" height="98" rx="6" fill={color} /><circle cx="66" cy="34" r="5" fill="var(--image-surface)" /><circle cx="174" cy="34" r="5" fill="var(--image-surface)" />{square(98, 38, 44)}<path d="M66 60h22m64 0h22M66 72h22m64 0h22" stroke={metal} strokeWidth="5" />{text(label, 120, 107, label.length > 9 ? 13 : 16)}</>,
  screen: (label, color) => <><rect x="38" y="26" width="164" height="104" rx="6" fill={blue} /><rect x="50" y="42" width="140" height="72" rx="3" fill={dark} />{text(label, 120, 89, 28, color)}</>,
  servo: label => <><path d="M34 70h172" stroke={dark} strokeWidth="14" /><rect x="58" y="50" width="124" height="82" rx="6" fill={dark} /><circle cx="150" cy="40" r="14" fill={metal} /><path d="m150 40-60-18" stroke={pale} strokeWidth="13" strokeLinecap="round" />{text(label, 120, 102, 21)}</>,
  motor: label => <><path d="M176 78h42" stroke={metal} strokeWidth="9" /><rect x="50" y="34" width="112" height="88" rx="16" fill={metal} /><rect x="148" y="46" width="30" height="64" rx="4" fill={steel} />{text(label, 104, 85, 20, ink)}</>,
  proto: (label, color, columns) => { const count = columns || 16; const width = count * 11 + 10; return <><rect x={120 - width / 2} y="26" width={width} height="98" rx="5" fill={color === dark ? pale : color} stroke={steel} strokeWidth="2" />{range(8).flatMap(row => range(count).map(n => <rect key={`${row}-${n}`} x={120 - width / 2 + 8 + n * 11} y={34 + row * 10 + (row > 3 ? 8 : 0)} width="4" height="4" fill={color === dark ? dark : gold} />))}{tag(label, 146)}</>; },
  ribbon: (label, color) => <>{[red, amber, green, blue, violet].map((tone, n) => wire(color === dark ? tone : color, `M54 ${54 + n * 8}c50-34 82 34 132 0`, 6)).map((path, n) => <g key={n}>{path}</g>)}<rect x="22" y="44" width="36" height="52" rx="4" fill={dark} /><rect x="182" y="44" width="36" height="52" rx="4" fill={dark} />{tag(label, 136)}</>,
  spool: (label, color) => <><circle cx="120" cy="72" r="58" fill={color} stroke={dark} strokeOpacity=".35" strokeWidth="2" />{[48, 40, 32].map(r => <circle key={r} cx="120" cy="72" r={r} stroke={pale} strokeOpacity=".3" strokeWidth="2" />)}<circle cx="120" cy="72" r="22" fill="var(--image-surface)" />{tag(label)}</>,
  box: (label, color) => <><rect x="44" y="30" width="152" height="98" rx="8" fill={color} />{[[56, 42], [184, 42], [56, 116], [184, 116]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="5" fill={metal} />)}{text(label, 120, 87, label.length > 6 ? 20 : 26)}</>,
  bottle: (label, color) => <><rect x="102" y="12" width="36" height="24" rx="4" fill={dark} /><path d="M98 34h44l22 24v82H76V58Z" fill={color} /><rect x="76" y="74" width="88" height="42" fill={pale} />{text(label, 120, 101, label.length > 6 ? 15 : 20, ink)}</>,
  meter: label => <><rect x="76" y="10" width="88" height="140" rx="12" fill={red} /><rect x="84" y="18" width="72" height="124" rx="7" fill={dark} /><rect x="91" y="26" width="58" height="34" fill={lcd} />{text(label, 120, 50, 20, ink)}<circle cx="120" cy="92" r="21" fill={steel} /><path d="m120 92 8-14" stroke={pale} strokeWidth="4" /></>,
  iron: (label, color) => <><path d="M20 72h44" stroke={metal} strokeWidth="7" strokeLinecap="round" /><path d="M62 72h48" stroke={steel} strokeWidth="16" /><rect x="106" y="54" width="104" height="36" rx="14" fill={color} />{tag(label, 126)}</>,
  driver: (label, color) => <><path d="M26 72h92" stroke={steel} strokeWidth="9" /><rect x="114" y="50" width="96" height="44" rx="16" fill={color} /><path d="M132 62h62m-62 20h62" stroke={pale} strokeOpacity=".5" strokeWidth="4" />{tag(label, 126)}</>,
  plier: (label, color) => <><path d="M112 58c-20 20-30 38-34 60M128 58c20 20 30 38 34 60" stroke={color} strokeWidth="15" strokeLinecap="round" /><path d="m118 8-14 42 14 16V8ZM122 8l14 42-14 16V8Z" fill={steel} /><circle cx="120" cy="56" r="8" fill={dark} />{tag(label, 153)}</>,
  adapter: label => adapter(label),
  battery: (label, color) => <><rect x="194" y="58" width="13" height="34" fill={metal} /><rect x="38" y="36" width="158" height="78" rx="8" fill={color} /><path d="M164 36v78" stroke={dark} strokeWidth="12" />{text(label, 102, 84, 24, color === metal ? ink : pale)}{text('+', 182, 82, 24, ink)}</>,
};
export function seriesDrawing(sku: string): ReactNode {
  const drawing = Object.hasOwn(seriesDrawings, sku) ? seriesDrawings[sku] : undefined;
  return drawing && shapes[drawing.kind]?.(drawing.label, drawing.color ?? dark, drawing.count ?? 0);
}
