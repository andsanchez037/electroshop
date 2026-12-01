# CP-006 — lista de integración y publicación

**Cierre al 30 de noviembre de 2026.** MVP aceptado en producción por el usuario. [Sitio publicado](https://electroshopmzt.netlify.app/) · [Checkpoint de continuidad](CP006_CHECKPOINT.md)

## Hitos de aceptación

- [x] GitHub `main` confirmado en `b3d2dedaa1067267435109587a880ff59934efdb`, con CP-004 (`63ca64f`) y CP-005 (`33b452a`) en su historial.
- [x] Netlify publicó `b3d2ded` en 12 segundos y conserva la publicación automática habilitada, según la evidencia aportada.
- [x] Supabase de producción tenía la migración `20261107000100`, la RPC `current_user_is_admin()`, RLS activo en `products`, `categories` y `admin_users`, cuatro categorías y 16 productos, según la evidencia aportada.
- [x] El usuario confirmó la membresía administrativa de una cuenta Auth confirmada y el ingreso tras restablecer su contraseña.
- [x] El usuario confirmó catálogo, fichas, carrito, checkout DEMO y acceso de administrador en producción.

## Procedimiento previo al release (histórico)

Las casillas siguientes conservan el procedimiento original para preparar una publicación. El estado vigente y las comprobaciones de producción sin evidencia individual figuran en el checkpoint. Cualquier operación posterior en GitHub, Netlify o Supabase requiere autorización explícita.

## 1. Puertas antes de integrar

- [ ] Verificar repo, refs remotas y reglas de integración. Últimos SHA remotos verificados antes de CP-006: `main` en `7baab160b3b020d89c1d6dcb36126ae63b4c5390`, `cp-004-admin` en `7488efe00959e233d25234c409eafe112ef7073d` y `cp-005-cart-checkout` en `8f4bda41a1b96218b8f26f17680228c4d9cfa427`. Reconfirmarlos antes de cada integración. CP-006 parte del cierre de CP-005.
- [ ] Confirmar los ajustes efectivos de ambos servicios antes de autorizar cada push, PR o merge. El usuario reporta Netlify con builds de producción activos en `main` y Deploy Previews para PRs a `main`. También reporta GitHub Integration conectada en Supabase, Automatic branching no disponible en Free, **Deploy to production habilitado** y rama de producción **main**. Los valores se documentan como datos proporcionados. Esta entrega local no consultó los paneles.
- [ ] Acordar una ventana o congelamiento de publicación. Si se requiere integrar sin builds, confirmar con el operador autorizado **Stopped builds** en Netlify. Un bloqueo de auto-publicación todavía permite builds. Revisar Deploy Previews y branch deploys antes de crear PRs. Los marcadores de commit son auxiliares. [Controles de Netlify](https://docs.netlify.com/build/configure-builds/stop-or-activate-builds/)
- [ ] Coordinar por separado Supabase. Para un merge de código que deba dejar intacta la base remota, el operador debe verificar que **Deploy to production** quede inactivo durante la ventana bajo autorización. Si se mantiene activo, tratar la migración como parte del release y autorizar su aplicación antes de fusionar. **Con los ajustes reportados, fusionar CP-004 en `main` puede aplicar automáticamente la RPC y disparar un deploy de producción de Netlify.** [GitHub Integration de Supabase](https://supabase.com/docs/guides/deployment/branching/github-integration)

## 2. Orden de integración

1. **CP-004.** Con las puertas anteriores verificadas y la autorización correspondiente, comparar `cp-004-admin` contra `main`, comprobar que el diff contiene solo CP-004 y preparar su PR con auto-merge desactivado. Fusionar solo con autorización de merge y de los efectos externos previstos.
2. **CP-005.** Tras integrar CP-004, verificar que el nuevo `main` contiene su implementación aprobada y que el PR de `cp-005-cart-checkout` presenta solo CP-005 y su cierre. Si el método de merge cambió los hashes, comprobar equivalencia del contenido. CP-005 no agrega migraciones.
3. **CP-006.** Tras integrar CP-005, verificar el diff contra `main` y publicar la rama o crear el PR solo tras su aprobación independiente y autorización de GitHub. Revisar Netlify y Supabase otra vez antes del merge. Completar los prerrequisitos de base, ambiente y smoke antes de autorizar la publicación.

## 3. Netlify y variables

- [ ] Confirmar repo y rama de producción, y revisar si hay ajustes de monorepo o overrides de contexto. El archivo raíz fija base `web`, comando `npm run build`, salida `dist` relativa a la base (ruta efectiva `web/dist`) y Node 24. Verificar que el build log futuro y el explorador del deploy correspondan a esas rutas. Las páginas Astro son estáticas y deben cargar directamente. [Configuración de builds](https://docs.netlify.com/build/configure-builds/overview/) · [Node en Netlify](https://docs.netlify.com/build/configure-builds/manage-dependencies/)
- [ ] Para el catálogo Supabase, confirmar `PUBLIC_CATALOG_MODE=supabase`, `PUBLIC_SUPABASE_URL` con origen HTTPS del proyecto autorizado y `PUBLIC_SUPABASE_PUBLISHABLE_KEY` con la clave publicable del mismo proyecto. Limitar el acceso de previews a DEMO o a un entorno autorizado. Confirmar los valores efectivos en el contexto Builds correspondiente y revisar el bundle antes de distribuirlo. Las variables públicas son visibles en el navegador.
- [ ] Mantener claves de servicio, JWT de sesión, contraseñas y credenciales de PostgreSQL fuera de variables públicas, logs y Git. Confirmar que el deploy contiene solo `web/dist`. El build DEMO puede hacerse con `PUBLIC_CATALOG_MODE=demo` sin URL ni clave. En DEMO, el admin queda cerrado.

## 4. Historial Supabase y primer administrador

- [ ] Confirmar el proyecto remoto esperado y revisar, mediante acceso autorizado de solo lectura, el historial de migraciones y la existencia de `public.current_user_is_admin()`. La migración original `20261026000100` figura en el historial reportado. La aplicación remota de `20261107000100_admin_access_probe.sql` sigue sin confirmar. La validación local incluyó las dos migraciones.
- [ ] Si la RPC falta, acordar un solo mecanismo de aplicación y revisar el estado de la base, respaldo y recuperación antes de autorizarlo. Verificar después la entrada del historial, la RPC, su permiso de ejecución y los grants/RLS vigentes. Si la RPC falla o falta, la interfaz admin queda cerrada.
- [ ] Una vez autorizada la provisión, un operador verifica o invita una identidad DEMO en Auth, confirma su UUID e inserta su membresía en `public.admin_users` con privilegios de operador. Mantener el alta de admins fuera del cliente y conservar el registro público de Auth deshabilitado si no se necesita. Registrar la verificación sin incluir credenciales, tokens ni identidad personal. [Procedimiento CP-004](CP004_HANDOFF.md)

## 5. Smoke público y recuperación

- [ ] Con el deploy autorizado, capturar su SHA, URL HTTPS y estado. En escritorio y móvil, abrir y recargar `/`, `/catalogo`, `/producto?sku=ES-D001`, `/carrito`, `/checkout` y `/admin`. Verificar navegación, favicon, metadatos, 404 real, foco de teclado, contraste y ausencia de errores de consola o recursos HTTP mixtos.
- [ ] Probar búsqueda, filtros y catálogo público. Recorrer carrito y pedido DEMO con datos ficticios. Comprobar que el comprobante es temporal y no se crea ni cobra un pedido, y que el navegador no transmite datos de entrega.
- [ ] Con autorización específica, comprobar no-admin denegado, login/logout de cuenta controlada, RPC y RLS. Acordar aparte cualquier escritura admin sobre datos DEMO y su limpieza. Los runners con fixtures de base son para Supabase local desechable.
- [ ] Antes de publicar, registrar el deploy estable anterior, el SHA de `main` y el historial de migraciones. Si falla la web, evaluar republicar el último deploy estable y conservar la trazabilidad. Si falla la base, detener el avance y acordar una corrección versionada o recuperación del respaldo. Un rollback de Netlify solo cambia la web. [Rollback de Netlify](https://docs.netlify.com/deploy/manage-deploys/manage-deploys-overview/#rollbacks)
- [ ] Revisar cuotas antes de la demo. Netlify Free basado en créditos tiene un límite mensual y la disponibilidad efectiva depende del plan de la cuenta. Supabase Free puede pausarse tras una semana de actividad insuficiente y no ofrece branching automático en este plan. Confirmar disponibilidad antes de presentar. [Netlify Free](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/) · [Pausa de Supabase Free](https://supabase.com/docs/guides/platform/free-project-pausing) · [Branching y planes](https://supabase.com/docs/guides/deployment)
