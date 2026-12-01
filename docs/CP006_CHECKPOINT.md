# CP-006 — checkpoint de continuidad del MVP

**Estado al 30 de noviembre de 2026:** MVP académico publicado y aceptado en producción por el usuario, incluido el ingreso de administrador. Cierre documental local preparado para revisión. CP-007 es opcional y queda fuera del MVP. [Sitio publicado](https://electroshopmzt.netlify.app/)

## Referencia Git y alcance publicado

| Hito | Commit de integración en `main` |
| --- | --- |
| CP-004 · autenticación y administración | `63ca64f` |
| CP-005 · carrito y checkout DEMO | `33b452a` |
| CP-006 · release a Netlify | `b3d2dedaa1067267435109587a880ff59934efdb` |

En esta sesión, GitHub confirmó el SHA de `main` y Git confirmó los tres merges en el historial de primer padre de `origin/main`. La raíz original verificada corresponde al repositorio `electroshop`. Su rama `cp-006-release-prep` apuntaba a `a4b6ae0c8a5f2fbe8d5b82520f79fb16d8d8a081`. Ambos commits tenían el mismo árbol versionado. El árbol de trabajo original tenía cuatro archivos modificados y siete sin seguimiento, incluida una entrada local de CP-004 en `docs/ESTADO.md`.

## Evidencia de producción aportada por el usuario

| Comprobación | Resultado comunicado al cierre |
| --- | --- |
| Netlify | Publicación exitosa de `main` en `b3d2ded` en 12 segundos. Publicación automática habilitada. |
| Supabase | Migración `20261107000100` aplicada, RPC `current_user_is_admin()` presente y RLS activo en `products`, `categories` y `admin_users`. Se observaron cuatro categorías y 16 productos durante la verificación. |
| Cuenta de administración | Una cuenta Auth confirmada recibió membresía administrativa. El restablecimiento de su contraseña resolvió el fallo inicial de ingreso y el usuario confirmó el acceso. |
| Recorrido del MVP | El usuario declaró aprobadas las pruebas de aceptación en producción y confirmó catálogo, ficha, carrito, checkout DEMO y acceso de administrador. |

Codex verificó Git de forma independiente. Los resultados de Netlify, Supabase y del recorrido público proceden de la evidencia suministrada para este cierre.

## Verificación local

- El handoff original registra **PASS** en type check, lint, 80/80 tests, consistencia del seed, ocho rutas estáticas en cada modo, smoke Edge a 360 y 1440 px en DEMO y con Supabase en loopback, y auditoría de ambos bundles. La validación local original también registró 69/69 pgTAP, Auth/CRUD/REST/RLS con Supabase desechable, y pruebas de sesión y RPC con el SDK real y transporte sintético. [Handoff CP-006](CP006_HANDOFF.md)
- En este cierre, desde `web/` y en modo DEMO con Node 24.6.0/npm 11.5.1, se ejecutaron `npm.cmd run check` (49 archivos, cero diagnósticos), `npm.cmd run lint`, `npm.cmd run test` (80/80 en 10 archivos), `npm.cmd run seed:check`, `npm.cmd run build` (ocho rutas) y `npm.cmd run smoke -- --no-screenshots` (Edge a 360 y 1440 px). Todos dieron **PASS**. Las pruebas con Supabase desechable y los runners de Auth corresponden a la validación histórica.
- `git diff --check` pasó en la copia aislada con los seis archivos del cierre, incluido este checkpoint. El diff se revisó por alcance, credenciales y datos de cuenta.

## Límites y evidencia pendiente de detalle

- La aceptación del usuario cierra el MVP. No se aportó evidencia individual de recarga directa de todas las rutas, recarga de inicio, matriz de móvil y escritorio, 404, consola, contenido mixto, metadatos ni auditoría de accesibilidad en el sitio publicado. Lector de pantalla y dispositivo físico siguen sin verificación local registrada.
- El RLS activo y el ingreso admin cuentan con evidencia aportada. La matriz de permisos por rol, las escrituras CRUD, la revocación y la denegación a usuarios sin membresía disponen de evidencia local. El cierre carece de evidencia individual equivalente en producción, incluida la inspección de red del checkout y el logout.
- El catálogo y la ficha requieren JavaScript. La ficha tiene metadatos iniciales genéricos. Sin Web Locks, las escrituras simultáneas del carrito son de mejor esfuerzo. En el panel admin, una copia de sesión restaurada tras desaparecer la pestaña original puede ser indistinguible de una recarga.
- El pedido es DEMO, sin pagos ni persistencia de pedidos o datos de entrega. La disponibilidad para futuras presentaciones depende de las cuotas y la actividad de los planes Free. Los detalles operativos históricos están en el checklist. [Checklist de release](CP006_RELEASE_CHECKLIST.md)

## Paquete documental e integración

El cierre contiene `PROJECT.md`, `README.md`, `docs/ESTADO.md`, `docs/CP006_HANDOFF.md`, `docs/CP006_RELEASE_CHECKLIST.md` y este checkpoint. Se preparó en una copia aislada y se consolidó en el repositorio original, en la rama local `cp-006-doc-closure` creada desde `origin/main` (`b3d2ded`). Antes de aplicar el parche se respaldaron y verificaron por SHA-256 los cambios y artefactos de ambos árboles. En `docs/ESTADO.md` se conservaron completas la entrada local de CP-004 y la entrada de cierre de CP-006.

La documentación está disponible en el repositorio original para continuar el trabajo. Para versionar el cierre, revisar los seis cambios y los cambios preexistentes de forma explícita, en particular las dos entradas de `docs/ESTADO.md`. Antes de una integración remota autorizada, confirmar el SHA vigente de `main` y considerar la publicación automática de Netlify. [Reproducción local](../README.md#cp-006--aceptación-y-reproducción-local)
