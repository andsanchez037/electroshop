# CP-007 — entrega local del escaparate comercial

Rama `cp-007-commercial-redesign` en el repositorio original. El punto de partida de producción es `b3d2dedaa1067267435109587a880ff59934efdb`. El cierre documental de CP-006 ocupa un commit propio, padre del commit de implementación de CP-007. [Cierre de CP-006](CP006_CHECKPOINT.md)

## Implementación

- Inicio editorial, navegación y búsqueda, destacados del origen activo, catálogo con orden por nombre o precio, filtros y carga progresiva, ficha por SKU y productos relacionados.
- Galería con conmutación accesible cuando hay vistas alternativas, dimensiones estables y una ilustración de reemplazo cuando falta una imagen. Las fichas actuales usan ilustraciones identificadas.
- Panel lateral y carrito completo sobre el mismo almacén. Escape devuelve el foco al control de origen. El flujo conserva revalidación, importes en centavos, persistencia de SKU y cantidades y sincronización entre pestañas.
- Checkout con entrega o recolección simuladas, aviso antes de iniciar y comprobante temporal. Precios y existencias identificados como datos de referencia. La simulación no cobra, registra pedidos reales ni guarda los datos de entrega.
- Administración adaptable con buscador, filtros y tabla. Conserva la autorización y las operaciones existentes bajo Supabase Auth, RPC y RLS.

## Revisión y reproducción

Desde `web/`, con Microsoft Edge instalado, configurar el modo DEMO como en el checkpoint y ejecutar:

```powershell
npm.cmd run check
npm.cmd run lint
npm.cmd run test
npm.cmd run seed:check
npm.cmd run build
npm.cmd run smoke -- --review-screenshots
npm.cmd run test:admin:browser -- --review-screenshots
```

Los tests nuevos verifican orden ascendente y descendente con precios separados por un centavo, orden natural por nombre y restablecimiento. También cubren selección por teclado y estado de miniaturas, ausencia de controles sin alternativas y fallback ante error de imagen.

Las capturas de revisión están en `docs/evidencia/CP-007-final/` a 360 y 1440 px. Reflejan inicio, catálogo, ficha, panel lateral, checkout y listado de administración. La captura administrativa usa datos sintéticos en el runner de navegador. [Evidencia previa y configuración](CP007_CHECKPOINT.md) · [Resultados finales](ESTADO.md)

## Paquete e inventario binario

`CP007_REVIEW.patch` se aplica sobre el commit documental de CP-006 e incluye la implementación, los tests, las fuentes y sus licencias. Las capturas se entregan por separado como evidencia de revisión.

| Archivo versionado | Bytes | SHA-256 |
| --- | ---: | --- |
| `web/public/fonts/instrumentsans.woff2` | 30092 | `2ee17598a98d8a59e4df8152d015bec9ab8e4d5672cc0ab42bef806b568e3971` |
| `web/public/fonts/jetbrainsmono.woff2` | 31432 | `83c005d49d8a6a50474c73a5a36ac0468076e9c4a29da7bdb14995d80560a5be` |

Los archivos de licencia SIL OFL acompañan a cada fuente en `web/public/fonts/`.

## Límites y requisitos de CP-008

CP-008 requiere fotografías autorizadas por SKU y ángulo, dimensiones, encuadre uniforme, texto alternativo y origen verificable. También requiere aprobar la configuración de Cloudinary y preparar las variantes para tarjetas, fichas y miniaturas. La interacción de imagen secundaria depende de que existan ángulos reales. Los nombres, precio, stock y especificaciones comerciales necesitan validación del operador. Las transacciones reales corresponden a fases posteriores. [Plan comercial](../PROJECT.md#plan-comercial)
