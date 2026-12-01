# CP-007 — rediseño del escaparate comercial

**Base:** `b3d2dedaa1067267435109587a880ff59934efdb`, `origin/main` confirmado en GitHub. **Rama local:** `cp-007-commercial-redesign`. El repositorio original conserva el cierre local de CP-006, sus plantillas de entorno y artefactos de revisión. [Aceptación y continuidad de CP-006](CP006_CHECKPOINT.md)

[Entrega y validación finales de CP-007](CP007_HANDOFF.md)

## Experiencia entregada

- Inicio, cabecera y pie compartidos con navegación por categorías, búsqueda por nombre o SKU y selección destacada del catálogo activo. Los estados de error respetan el origen configurado.
- Catálogo con disponibilidad, orden por precio y nombre, filtros plegables en móvil y carga progresiva de tarjetas en grupos de 24. Ficha con ruta de navegación, ilustración, precio, SKU, cantidad y productos relacionados de la misma categoría. La descripción adaptada al escaparate se aplica a los textos originales de referencia. Las descripciones editadas en el catálogo se conservan.
- El botón Agregar abre un panel modal que comparte el almacén de `/carrito`. Escape devuelve el foco. Precios en centavos, validación de disponibilidad, reconciliación, sincronización y controles contra operaciones obsoletas se mantienen.
- `/checkout` ofrece resumen, validación, entrega o recolección y confirmación local. Usa datos de ejemplo. El monto, el envío y la confirmación son simulados. No hay cobros, pedidos persistidos ni envío de datos de entrega.
- `/admin` incluye navegación a catálogo, tabla adaptable, búsqueda y filtros de categoría, visibilidad y stock. Conserva las operaciones existentes con Supabase Auth, aislamiento de sesión, RPC y RLS. El plan de módulos futuros está documentado sin controles que aparenten estar disponibles.
- Instrument Sans y JetBrains Mono tienen archivos WOFF2 locales y licencias SIL OFL bajo `web/public/fonts/`. El sistema visual mantiene Astro, islas React, TypeScript y Tailwind, con tokens compartidos y sin dependencias nuevas.

## Comprobar en local

Desde `web/`, con Node y Microsoft Edge instalados:

```powershell
$env:PUBLIC_CATALOG_MODE = 'demo'
$env:PUBLIC_SUPABASE_URL = 'http://127.0.0.1:54321'
$env:PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_PLACEHOLDER_TEST_LOCAL'
npm.cmd run check
npm.cmd run lint
npm.cmd run test
npm.cmd run seed:check
npm.cmd run build
npm.cmd run smoke -- --no-screenshots
npm.cmd run test:admin:browser
```

Los valores del ejemplo aíslan el build DEMO de otros entornos. Para previsualizar, usa `npm.cmd run preview -- --host 127.0.0.1`. Para verificar con Supabase, usa exclusivamente un stack desechable local iniciado y migrado. Construye con su configuración pública local y ejecuta `npm.cmd run smoke -- --supabase-local --no-screenshots`, `npm.cmd run test:db` y `npm.cmd run test:admin:local`. [Registro de resultados](ESTADO.md)

Las comprobaciones de CP-007 pasaron en local: TypeScript, lint, 80 pruebas, seed, los dos builds estáticos, 69 aserciones pgTAP y regresiones de administración con Auth real local y transporte sintético. Edge comprobó las cinco anchuras y completó el recorrido de compra simulada en ambos modos a 360 y 1440 px, con axe, foco, red y persistencia del carrito. Se verificaron 25 destinos de enlace en la vista previa. [Bitácora de CP-007](ESTADO.md#2026-11-30--cp-007--rediseño-comercial-en-revisión-local)

## Entrega de imágenes para CP-008

- Proveer fotografías autorizadas de cada SKU comercial. Entregar una vista principal, ángulos secundarios reales, dimensiones, texto alternativo descriptivo y procedencia o licencia. Preparar encuadre uniforme, fondo neutro y versiones responsivas.
- Reemplazar gradualmente las ilustraciones con fotografías vinculadas por SKU. `ProductImage` admite dimensiones, fuente, alternativas de resolución, texto alternativo y fallback. `ProductGallery` activa los controles cuando el producto cuenta con más de una imagen. La segunda imagen del catálogo podrá usarse para la interacción de hover de CP-008, con acceso equivalente desde la ficha.
- Definir la vinculación editorial y las transformaciones Cloudinary para catálogo, ficha y miniaturas después de aprobar la cuenta y el catálogo comercial. Registrar los datos técnicos con su fuente y sustituir los nombres, precios y existencias de referencia solo con datos verificados. [Plan CP-007 a CP-015](../PROJECT.md#plan-comercial)
