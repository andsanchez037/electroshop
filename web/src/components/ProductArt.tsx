import type { ReactNode } from 'react';
import type { CategoryId } from '../data/catalog';
import { extraDrawings, seriesDrawing } from './product-drawings';

const line = { stroke: 'currentColor', strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const dark = 'var(--art-dark)';
const metal = 'var(--art-metal)';
const range = (count: number) => Array.from({ length: count }, (_, index) => index);

/** Dibujos propios de las fichas de referencia. Un SKU sin dibujo usa el de su categoría. */
const drawings: Readonly<Record<string, ReactNode>> = {
  ...extraDrawings,
  'ES-C001': range(3).map(n => <g key={n} transform={`translate(0 ${n * 38})`}>
    <path d="M28 42h184" stroke={metal} strokeWidth="4" /><rect x="78" y="29" width="84" height="26" rx="11" fill="var(--art-sand)" />
    <path d="M94 29v26M108 29v26" stroke="var(--art-red)" strokeWidth="7" /><path d="M122 29v26" stroke="var(--art-brown)" strokeWidth="7" /><path d="M146 29v26" stroke="var(--art-bronze)" strokeWidth="6" />
  </g>),
  'ES-C002': <>
    <path d="M108 104v42M132 104v32" stroke={metal} strokeWidth="5" />
    <path d="M92 92V54a28 28 0 0 1 56 0v38Z" fill="var(--art-violet)" /><rect x="86" y="90" width="68" height="14" rx="3" fill="var(--art-violet-dark)" />
    <path d="M104 78V56a16 16 0 0 1 9-14" stroke="var(--art-violet-light)" strokeWidth="5" strokeLinecap="round" />
    <path d="M70 34 58 24M170 34l12-10M64 62H48M176 62h16" {...line} />
  </>,
  'ES-C003': <>
    <path d="M98 90v54M142 90v54" stroke={metal} strokeWidth="5" />
    <path d="M120 22c34 0 52 18 52 40 0 18-14 28-24 34-8 4-12 2-28 2s-20 2-28-2c-10-6-24-16-24-34 0-22 18-40 52-40Z" fill="var(--art-amber)" />
    <path d="M88 50c5-9 14-14 26-15" stroke="var(--art-amber-light)" strokeWidth="5" strokeLinecap="round" />
  </>,
  'ES-C004': <>
    <path d="M50 58h18M50 102h18M172 58h18M172 102h18" stroke={metal} strokeWidth="8" />
    <rect x="66" y="26" width="108" height="108" rx="8" fill={dark} /><rect x="76" y="36" width="88" height="88" rx="4" fill={metal} />
    <circle cx="120" cy="80" r="27" fill={dark} /><circle cx="120" cy="80" r="19" stroke="var(--art-graphite)" strokeWidth="2" />
    {[[86, 46], [154, 46], [86, 114], [154, 114]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="4" fill={dark} />)}
  </>,
  'ES-D001': <>
    <rect x="42" y="30" width="156" height="100" rx="7" fill="var(--art-green)" /><rect x="32" y="62" width="30" height="36" rx="3" fill={metal} />
    <rect x="104" y="58" width="44" height="44" rx="3" fill={dark} /><path d="M112 66h8" stroke={metal} strokeWidth="3" />
    {range(10).map(n => <g key={n} fill="var(--art-gold)"><rect x={72 + n * 12} y="36" width="6" height="6" /><rect x={72 + n * 12} y="118" width="6" height="6" /></g>)}
    <rect x="166" y="64" width="16" height="10" rx="2" fill={metal} /><circle cx="174" cy="92" r="6" fill="var(--art-gold)" />
  </>,
  'ES-D002': <>
    <rect x="26" y="26" width="188" height="108" rx="6" fill="var(--art-pale)" stroke="currentColor" strokeWidth="2" />
    <path d="M36 37h168" stroke="var(--art-red)" strokeWidth="2" /><path d="M36 123h168" stroke="var(--art-blue)" strokeWidth="2" /><rect x="27" y="76" width="186" height="8" fill="var(--art-metal)" />
    {range(8).flatMap(row => range(16).map(col => <rect key={`${row}-${col}`} x={38 + col * 10.8} y={(row < 4 ? 44 : 88) + (row % 4) * 8} width="3.6" height="3.6" fill={dark} />))}
  </>,
  'ES-D003': <>
    {['var(--art-red)', 'var(--art-amber)', 'var(--art-green)', 'var(--art-blue)', 'var(--art-violet)'].map((color, n) => <g key={color}>
      <path d={`M52 ${44 + n * 18}C105 ${10 + n * 18} 135 ${84 + n * 18} 188 ${44 + n * 18}`} stroke={color} strokeWidth="5" />
      <path d={`M36 ${44 + n * 18}h20M184 ${44 + n * 18}h20`} stroke={dark} strokeWidth="9" /><path d={`M24 ${44 + n * 18}h12M204 ${44 + n * 18}h12`} stroke={metal} strokeWidth="3" />
    </g>)}
  </>,
  'ES-D004': <>
    <rect x="68" y="52" width="104" height="72" rx="5" fill="var(--art-blue)" /><circle cx="120" cy="82" r="22" fill="var(--art-cream)" />
    <path d="M106 74h26a5 5 0 0 1 0 8h-24a5 5 0 0 0 0 8h26" stroke="var(--art-red)" strokeWidth="3" />
    {range(3).map(n => <path key={n} d={`M${102 + n * 18} 116v30`} stroke={metal} strokeWidth="5" />)}
    <path d="M120 40V20M84 44 70 28M156 44l14-16" {...line} />
  </>,
  'ES-H001': <>
    <rect x="76" y="12" width="88" height="136" rx="12" fill="var(--art-amber)" /><rect x="84" y="20" width="72" height="120" rx="7" fill={dark} />
    <rect x="92" y="28" width="56" height="28" rx="2" fill="var(--art-lcd)" /><path d="M104 48V36m12 12V36h8v12h-8m18-12h8v6h-8v6h8" stroke={dark} strokeWidth="2.5" />
    <circle cx="120" cy="88" r="20" fill="var(--art-graphite)" /><path d="m120 88 9-14" stroke="var(--art-pale)" strokeWidth="4" strokeLinecap="round" />
    <circle cx="102" cy="126" r="5" fill="var(--art-red)" /><circle cx="120" cy="126" r="5" fill={metal} /><circle cx="138" cy="126" r="5" fill={metal} />
  </>,
  'ES-H002': <>
    <path d="M112 66C92 92 84 116 82 146M128 66c20 26 28 50 30 80" stroke="var(--art-red)" strokeWidth="14" strokeLinecap="round" />
    <path d="M118 12 100 48l12 24h10V12ZM122 12l18 36-12 24h-8V12Z" fill="var(--art-steel)" /><path d="M120 12v44" stroke={dark} strokeWidth="2" /><circle cx="120" cy="60" r="8" fill={dark} />
  </>,
  'ES-H003': <>
    <rect x="42" y="124" width="156" height="16" rx="5" fill={dark} /><rect x="54" y="113" width="46" height="12" rx="3" fill="var(--art-gold)" />
    <path d="M150 124V84" stroke={dark} strokeWidth="8" />
    <g transform="rotate(-32 150 78)">
      <path d="M72 78h100" stroke="var(--art-steel)" strokeWidth="6" strokeLinecap="round" /><path d="M168 78h50" stroke="var(--art-blue)" strokeWidth="16" strokeLinecap="round" />
      {range(7).map(n => <ellipse key={n} cx={104 + n * 9} cy="78" rx="5" ry={12 + n} stroke={metal} strokeWidth="4" />)}
      <rect x="143" y="72" width="14" height="12" rx="3" fill={dark} />
    </g>
  </>,
  'ES-H004': range(6).map(n => <g key={n} transform={`translate(${45 + n * 30} 0)`}>
    <path d={`M0 78v${44 + (n % 3) * 8}`} stroke="var(--art-steel)" strokeWidth={3 + (n % 3)} /><rect x="-8" y="28" width="16" height="52" rx="4" fill={n % 2 ? 'var(--art-blue)' : dark} /><rect x="-6" y="20" width="12" height="8" rx="3" fill="var(--art-amber)" />
  </g>),
  'ES-E001': <>
    <rect x="34" y="30" width="172" height="96" rx="7" fill={dark} /><path d="M52 126v10M188 126v10" stroke={dark} strokeWidth="10" />
    <rect x="48" y="44" width="78" height="36" rx="3" fill="var(--art-lcd)" /><path d="M60 54v16m12-16h10v8H72v8h10m12-16h10v16H94Z" stroke={dark} strokeWidth="3" />
    <circle cx="154" cy="62" r="13" fill={metal} /><circle cx="186" cy="62" r="9" fill={metal} /><path d="m154 62 6-8" stroke={dark} strokeWidth="3" />
    <circle cx="64" cy="104" r="8" fill="var(--art-red)" /><circle cx="92" cy="104" r="8" fill="var(--art-graphite)" /><rect x="166" y="96" width="24" height="14" rx="2" fill="var(--art-graphite)" />
  </>,
  'ES-E002': <>
    <path d="M196 50c18 0 14-26 32-26M196 106c18 0 14 26 32 26" stroke={dark} strokeWidth="3" /><path d="M196 50c18 0 14-26 32-26" stroke="var(--art-red)" strokeWidth="3" />
    <rect x="30" y="28" width="168" height="104" rx="7" fill={dark} />
    {[40, 84].map((y, n) => <g key={y} transform={n ? `rotate(180 114 ${y + 18})` : undefined}>
      <rect x="44" y={y} width="130" height="36" rx="4" fill="var(--art-steel)" /><rect x="136" y={y} width="38" height="36" rx="4" fill="var(--art-amber)" /><rect x="174" y={y + 11} width="8" height="14" fill={metal} />
    </g>)}
  </>,
  'ES-E003': <>
    <rect x="42" y="36" width="156" height="88" rx="5" fill="var(--art-blue)" /><circle cx="78" cy="80" r="17" fill={metal} /><path d="M66 68h24" stroke={dark} strokeWidth="5" />
    <rect x="108" y="58" width="42" height="44" rx="4" fill="var(--art-graphite)" /><circle cx="129" cy="80" r="13" stroke="var(--art-amber)" strokeWidth="7" />
    <rect x="160" y="56" width="22" height="20" rx="2" fill="var(--art-gold)" /><path d="M165 66h12" stroke={dark} strokeWidth="3" />
    {[[50, 44], [190, 44], [50, 116], [190, 116]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="4" fill="var(--art-gold)" />)}
  </>,
  'ES-E004': <>
    <path d="M78 58c50 0 60 52 10 52s-40 34 30 34 74-44 40-86" stroke={dark} strokeWidth="7" />
    <rect x="40" y="44" width="42" height="28" rx="4" fill={dark} /><rect x="18" y="49" width="24" height="18" fill={metal} /><path d="M24 55h5m4 0h5" stroke={dark} strokeWidth="3" />
    <rect x="144" y="30" width="28" height="34" rx="4" fill={dark} /><rect x="149" y="14" width="18" height="17" rx="3" fill={metal} />
  </>,
};

const categoryDrawings: Readonly<Record<CategoryId, ReactNode>> = {
  componentes: <>
    <path d="M25 80H80M160 80H215" stroke="currentColor" strokeWidth="5" />
    <rect x="76" y="52" width="88" height="56" rx="18" fill="currentColor" />
    <path d="M100 53V107M120 53V107M145 53V107" stroke="var(--art-ink)" strokeWidth="7" />
  </>,
  desarrollo: <>
    <rect x="60" y="30" width="120" height="100" rx="8" stroke="currentColor" strokeWidth="3" />
    <rect x="98" y="57" width="44" height="44" rx="4" fill="currentColor" />
    {range(6).map(n => <path key={n} d={`M${75 + n * 18} 22v16m0 84v16`} stroke="currentColor" strokeWidth="5" />)}
    <path d="M70 48H89V112H163V47H151" stroke="currentColor" />
  </>,
  herramientas: <>
    <rect x="80" y="20" width="80" height="120" rx="14" fill="currentColor" />
    <rect x="91" y="34" width="58" height="31" rx="3" fill="var(--art-ink)" />
    <path d="M103 49h9m7 0h18" stroke="currentColor" strokeWidth="3" />
    <circle cx="120" cy="100" r="18" fill="var(--art-ink)" /><path d="M120 100l8-11" stroke="currentColor" strokeWidth="4" />
  </>,
  energia: <>
    <rect x="55" y="40" width="130" height="80" rx="12" stroke="currentColor" strokeWidth="4" />
    <path d="M186 65h14v30h-14" fill="currentColor" />
    <path d="M128 52l-29 35h23l-9 24 31-35h-23l7-24Z" fill="currentColor" />
  </>,
};

/** Ilustración original y decorativa; no es una fotografía ni documenta el producto. */
export default function ProductArt({ category, sku }: { category: CategoryId; sku?: string }) {
  const drawing = sku && Object.hasOwn(drawings, sku) ? drawings[sku] : sku && seriesDrawing(sku);
  return <div className={`product-art art-${category}`} aria-hidden="true">
    <svg viewBox="0 0 240 160" fill="none">
      {drawing || <><path d="M20 120H75V40H175V105H220M20 60H48V140H195V25" stroke="currentColor" opacity=".15" />{categoryDrawings[category]}</>}
    </svg>
  </div>;
}
