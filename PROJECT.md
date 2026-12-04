# Electro Shop — PROJECT.md (fuente de verdad para Codex)

**Actualización:** 3 de diciembre de 2026 · **Estado:** CP-007 publicado en `d51227e`. CP-008 a CP-014 cuentan con validación local. La revisión R-03–R-08 se entrega al orquestador para revisión independiente. Checkout comercial deshabilitado. [Correcciones CP-012–014](docs/CP012_014_REVIEW_CORRECTIONS.md) · [Matriz de aceptación](docs/CP012_014_ACCEPTANCE_MATRIX.md) · [Acciones del propietario](docs/ELECTROSHOP_OWNER_ACTIONS.md)

**Propósito:** preparar una tienda electrónica especializada en componentes, placas de desarrollo, herramientas y soluciones de energía. El catálogo, los precios y las existencias actuales son de referencia. El checkout conserva el modo simulado hasta la aprobación de las fases transaccionales.

**Orquestación:** ChatGPT define y revisa checkpoints; **Codex implementa, prueba y documenta**. El humano autoriza decisiones de cuentas, accesos y publicación.

La preparación local CP-012–014 agrega logística, notificaciones, dominio, SEO, privacidad y controles de lanzamiento sobre la base CP-011 `f8ceb45`. La producción sigue en CP-007 y el checkout real continúa apagado por defecto. [Entrega integrada](docs/CP012_014_FINAL_HANDOFF.md) · [Matriz de aceptación](docs/CP012_014_ACCEPTANCE_MATRIX.md) · [Preparación externa para CP-015](docs/ELECTROSHOP_CP015_READINESS.md)

## 0. Lectura obligatoria y decisiones vigentes

1. Leer `AGENTS.md` antes de desarrollar; después este `PROJECT.md` y `docs/ESTADO.md`.
2. Para tareas manuales externas, leer `REQUISITOS_EXTERNOS.md`. NO inventar cuentas, credenciales ni accesos.
3. Usar `docs/CODEX_START.md` como referencia histórica de prompts. Las operaciones externas posteriores al release requieren autorización explícita.
4. La estructura de referencia funcional es https://www.dipmecatronica.com (búsqueda, categorías, productos, carrito), **no** una licencia para copiar su HTML, textos, logo, imágenes o bases de datos. Rediseñar con identidad Electro Shop.
5. El escaparate usa fondo `#F9F9F8`, texto `#111111`, acento `#5940D0` y separadores `#DDDDDF`, con Instrument Sans y JetBrains Mono. El HTML de CP-001 se conserva como antecedente.
6. **Stack operativo:** Astro estático, islas React, TypeScript estricto, Tailwind compilado y Vitest. Git/GitHub, Netlify y Supabase PostgreSQL con Auth y RLS.
7. **Situación vigente:** CP-002 a CP-006 completaron el MVP académico. CP-007 publicó el rediseño. CP-008 incorporó temas, fichas y fotografías. CP-009 a CP-011 incorporan pedidos, inventario, pago alojado y administración local hasta listo para despacho. [Checkpoint de continuidad](docs/CP011_COMMERCIAL_CHECKPOINT.md)
8. La arquitectura publicada conserva DEMO. La activación comercial requiere aprobación y verificación separadas. Envíos, notificaciones, privacidad operativa y lanzamiento continúan en el plan comercial.
9. El checkout simulado avisa que no se registran pedidos ni cobros y pide datos de ejemplo. Las fotografías, existencias reales y condiciones comerciales requieren datos verificados.
10. **Pausar entre checkpoints:** al terminar cada CP, actualizar `docs/ESTADO.md`, publicar resultados verificables y esperar revisión o seguir la secuencia de checkpoints expresamente autorizada por el usuario, solo si la fase anterior supera su validación local.

## 1. Contexto de Electro Shop

- Marca pública: **Electro Shop**, especializada en componentes, desarrollo, herramientas y energía.
- Sitio a estudiar a nivel de flujo y arquitectura de información: DIP Mecatrónica.
- Público del escaparate: personas que construyen, reparan o mantienen equipos electrónicos. El catálogo de referencia es público y las cuentas mayoristas quedan fuera del alcance.
- El prototipo anterior se guarda en `checkpoints/2026-10-26-vibecode/index_elec.html` (checkpoint **CP-001**) sin modificaciones. `docs/grill_original.md` es documentación histórica, **no backlog**.
- `docs/historico/PROJECT_pre_orquestacion_2026-10-26.md` conserva el alcance original extenso (clientes, reparaciones, garantías, inventario, etc.). Estas funciones son una **visión futura**, no parte obligatoria de CP-002.
- CP-007 emplea un wordmark original y un símbolo gráfico para la cabecera y el favicon. Las fotografías de producto verificadas corresponden a CP-008.
- Dirección, teléfonos, redes sociales, servicios y horarios se publicarán cuando el operador los confirme.

## 2. Contrato técnico: monorepo pequeño sin backend dedicado

```text
electroshop/
├── AGENTS.md                     # Reglas persistentes de Codex
├── PROJECT.md                    # Este plan de desarrollo
├── REQUISITOS_EXTERNOS.md        # Preparación de cuentas/configuración humana
├── README.md                     # Cómo correr, testear y desplegar
├── docs/
│   ├── CODEX_START.md            # Prompts por checkpoint
│   ├── ESTADO.md                  # Bitácora de ejecución/revisión
│   ├── MVP_ACADEMICO.md
│   ├── grill_original.md
│   └── historico/
├── checkpoints/2026-10-26-vibecode/...
├── web/                          # Codex lo crea en CP-002
│   ├── src/                      # Astro pages/layouts; React islands para interacción
│   ├── public/                   # Assets propios autorizados
│   ├── package.json
│   ├── astro.config.mjs
│   └── ...
└── supabase/                     # Codex lo crea en CP-003 (migraciones y seeds)
```

### Principios de implementación

- Preferir **Astro estático** con HTML semántico para las vistas informativas, y React en catálogo, carrito y panel admin. Nada de SPA global si no agrega valor.
- Rutas de demo recomendadas: `/`, `/catalogo`, `/producto?sku=...`, `/servicios`, `/contacto`, `/admin`. Elegir `/producto?sku=...` evita regenerar rutas estáticas por cada alta de producto; documentar si se decide otro esquema equivalente y que permita productos nuevos desde BD.
- Componentes reutilizables, validación de tipos, esquemas de formularios, estados loading/error/empty y navegación por teclado. Nada de `onclick=` en HTML, `alert()` como UX principal ni concatenación de HTML con contenido sin escapar.
- Los datos demo son ficticios y explícitos. `price_cents` como entero no negativo; formato MXN en frontend. `sku` único y búsqueda insensible a mayúsculas.
- Diseñar acceso a datos detrás de un módulo pequeño (p. ej. demo vs Supabase) sin inventar un sistema genérico complejo.
- **Seguridad real:** ocultar botón no equivale a autorización. Al usar Supabase, habilitar RLS y escribir políticas restrictivas; acceso administrador verificado en PostgreSQL, no por un `role` modificable por el navegador.
- **Secretos:** `.env*` reales fuera de git. Astro usa `PUBLIC_SUPABASE_URL` y `PUBLIC_SUPABASE_PUBLISHABLE_KEY` (publishable segura para cliente **únicamente con RLS**). Nunca usar `sb_secret_...`, `service_role` ni credenciales de DB en `PUBLIC_*` o bundle del cliente.
- Mantener comandos `npm run check`, `npm run lint`, `npm run test`, `npm run build` o equivalentes documentados en `web/package.json`. Cada fase debe dejar `build` verde y pruebas relevantes.
- Cuando falte una credencial, **implementar hasta el límite técnico y documentar el bloqueo** en `docs/ESTADO.md`; no sustituirla por un secreto inventado ni informar éxito no verificado.
- No usar imágenes remotas sin licencia ni scrapear DIP Mecatrónica. Usar placeholders geométricos propios o fotografías autorizadas.

## 3. Alcance histórico del MVP académico

### Obligatorio
- Home convincente y responsive con buscador accesible, categorías y llamada a ver catálogo.
- Catálogo público con **16 productos ficticios** repartidos en al menos 4 categorías y SKU único.
- Búsqueda por nombre/SKU, filtros por categoría y disponibilidad, estados vacíos y mensaje de cero resultados.
- Ficha de producto accesible con descripción, precio demo, SKU, stock demo, cantidad y acción de agregar.
- Carrito/pedido **simulado**, sin conexión a pagos ni creación de una venta real.
- Panel de admin con Supabase Auth, CRUD de productos, RLS y mensajes de error legibles.
- Deploy a Netlify con subdominio `*.netlify.app`, sujeto a que el usuario conecte GitHub/Netlify y las claves públicas requeridas.
- README para correr en Windows/VS Code, pruebas, migraciones, descripción del sistema y capturas o instrucciones para demo.

### Fuera del MVP (NO desarrollar sin aprobación)
- Cobros, pasarelas, facturación, logística, pedidos reales, stock real o ERP, dropshipping, talleres/distribuidores mayoristas, correos/SMS de verdad y cuentas de terceros reales.
- Módulo de reparaciones por folio y garantías. Queda fuera del MVP académico y del plan comercial vigente.

## 4. Entregas para Codex, orden estricto

### CP-002 — Fundaciones + UX de catálogo **(APPROVED / CERRADO)**

**Aprobación:** el usuario comunicó la aprobación técnica del orquestador externo y autorizó el cierre formal de CP-002 el 26/10/2026. Fuente aprobada: `bd6574b4e7cbf81cf8180ce42d7ab34286ca7728`; documentación entregada en `4ca0292e9264e621ba980b9933e693e87358b568`. Este cierre es documental; no modifica código ni dependencias y no autoriza CP-003. El PR hacia `main` se prepara para integración manual, sin merge automático.

**Limitaciones no bloqueantes registradas:** catálogo y ficha requieren JavaScript; metadatos sociales genéricos y sin canonical de producción; filtros locales sin persistencia de cambios en URL; ilustraciones de categoría y wordmark temporales; pruebas visuales/axe en Edge a 360/1440 px, sin lector de pantalla ni dispositivo físico. El smoke requiere Edge instalado y puerto 4322 libre. Carrito deshabilitado y reservado para CP-005, sin ventas ni pagos. Ninguna de estas limitaciones inicia trabajo de otro checkpoint.

Los requisitos siguientes se conservan como referencia del alcance aprobado:

**Implementar Codex:** crear `web/` con Astro, React, TS estricto, Tailwind compilado, estructura reusable y scripts de calidad; diseñar Home, Header con buscador, categorías, catálogo interactivo y producto por SKU; 16 productos ficticios almacenados en módulo tipado; navegación funcional, SEO básico, estados loading/empty/errors razonables, móvil 360 px y escritorio. Añadir pruebas útiles de búsqueda, filtros, carrito si ya existe lógica y accesibilidad básica. Si el carrito es futuro, dejar solo botones sin falsas confirmaciones y documentarlo.

**No hacer:** Supabase, Firebase, Netlify, cuentas, admin falso, backend, compra de dominio, publicación, copiar HTML viejo. Escribir documentación y capturas cuando el entorno lo permita.

**Aceptar si:** `cd web && npm install && npm run check && npm run lint && npm run test && npm run build` pasan (si scripts existen deben funcionar; si se omite alguno justificarlo). Home/catálogo/producto funcionan localmente; textos y assets no pertenecen a DIP; diseño coherente y original; no faltan imports; `docs/ESTADO.md` actualizado. Commit sugerido `feat: CP-002 frontend foundation and demo catalog`.

### CP-003 — Supabase (schema, datos, RLS) **(CP-003A/CP-003B APPROVED; ESPERAR NUEVA AUTORIZACIÓN)**

**Cierre CP-003B (2026-11-07):** aprobado por el orquestador, comunicado por usuario. Migración remota 20261026000100, 4 categorías/16 productos/0 admins; RLS/grants/helper, REST y navegador local verificados. Sin cambios de código respecto de main; únicamente cierre documental. Netlify, Auth/admin UI y nuevas escrituras requieren autorización independiente. Ver `docs/CP003B_HANDOFF.md`. El párrafo siguiente conserva el registro histórico de implementación CP-003A, anterior a la aprobación y aplicación remota.

**Subfase autorizada CP-003A:** rama `cp-003-supabase` desde main actualizado `ddb22b954bfe391349475a2ad6b4476e03cc464f`. Tablas/constraints/grants/RLS, seed reproducible, pgTAP y adaptador tipado preparados. Validación local 2026-11-06: PostgreSQL/RLS 53/53 PASS sin omisiones, REST anon 7/7 y seed idempotente. Frontend conserva demo por defecto; Supabase exige selección explícita y propaga errores sin fallback. No se ejecutó SQL remoto ni se crearon cuentas/admins reales; solo fixtures transaccionales locales. Detalle: `docs/CP003A_HANDOFF.md` y `supabase/README.md`. CP-003A espera dictamen del orquestador; CP-003 completo todavía NO aceptado; CP-004 no iniciado.

**Antes:** usuario crea proyecto Free y prepara URL + publishable key en `.env.local`, siguiendo `REQUISITOS_EXTERNOS.md`. Si no están listas las cuentas, Codex solo genera SQL/migraciones y pruebas, sin declarar integración real completada.

**Implementar Codex:** `supabase/migrations/` versionadas + seed demo reproducible, `categories`, `products` y una lista de administradores `admin_users` (o patrón equivalente verificado, sin autoasignación de rol); constraints (SKU único, `price_cents >= 0`, `stock_demo >= 0`, categoría FK), índices de búsqueda necesarios, RLS ON para todas las tablas expuestas, lectura pública solo de productos activos, escritura solo de admin verificada en BD, función privilegiada con `search_path` seguro si aplica. Adaptador TS de datos demo/Supabase, errores y estados de reconexión, `.env.example`. Tests RLS de usuario anónimo, usuario autenticado normal y admin usando métodos seguros/locales (si no se pueden correr, reportar exactamente qué prueba queda pendiente). Incluir paso explícito de alta manual de primer admin, sin insertarla desde cliente.

**Aceptar si:** catálogo lee registros persistentes de Supabase; anon no escribe productos, user normal no escribe, admin autenticado sí; no se publican secretos; migraciones/seeds versionadas e idempotencia cuando sea factible; `npm run build` y tests verdes. Bloquear aprobación si faltan pruebas de autorización.

### CP-004 — Login real y CRUD admin **(INTEGRADO EN MAIN; ACCESO ADMIN ACEPTADO EN PRODUCCIÓN)**

Autorización local comunicada por el usuario en el prompt CP-004: rama cp-004-admin desde main 7baab160b3b020d89c1d6dcb36126ae63b4c5390. Login/logout con el SDK oficial, Auth en memoria sin difusión entre pestañas y recuperación al recargar con `sessionStorage` y Web Locks. Una copia de sesión sin el documento original activo puede ser indistinguible de una recarga. Los eventos de la misma identidad conservan los borradores. La UI de listado/alta/edición/visibilidad/borrado confirmado depende de permisos de PostgreSQL, sin registro ni autoasignación. RPC booleana SECURITY INVOKER aplicada durante la validación histórica local; tablas y RLS CP-003A conservadas. El registro histórico incluye 53+16 pgTAP locales y smoke Auth/CRUD real local. El handoff conserva el registro de la validación local. CP-004 quedó integrado en `63ca64f` y el usuario confirmó el ingreso de administrador en producción. [Handoff de CP-004](docs/CP004_HANDOFF.md)
**Implementar Codex:** Supabase Auth con login/logout, sesión y estados; panel admin para crear/editar/desactivar productos; validación frontend y constraints backend; carga, paginación básica si aplica y mensajes de éxito/error accesibles. No permitir registro libre como administrador ni mostrar datos privados. El archivo `index_elec.html` no participa de la implementación.

**Aceptar si:** invitado/cliente normal no puede realizar CREATE/UPDATE/DELETE ni llamando directamente a API; admin autorizado sí. Demostrar con pruebas automáticas RLS + manuales o reportar bloqueos. Nunca confiar en una ruta oculta como seguridad.

### CP-005 — Carrito y pedido simulado **(INTEGRADO EN MAIN; ACEPTADO EN PRODUCCIÓN)**

`/carrito` comparte selección por SKU con catálogo, ficha y contador del encabezado. `/checkout` ofrece revisión, entrega o recogida y comprobante temporal. Se revalidan existencias y precios actuales vía el adaptador activo. Solo SKU/cantidad se guardan localmente. Los datos de entrega y el comprobante permanecen en memoria. La implementación aprobada es `d0aeb99efd964775fe59164f7416d378ba24b01a`. [Handoff de CP-005](docs/CP005_HANDOFF.md) · [Checkpoint de continuidad](docs/CP005_CHECKPOINT.md)

**Aceptar si:** carrito respeta SKU/id y no duplica por error, precio en centavos no pierde precisión, total se recalcula, funciona en móvil, cero integraciones de cobro y pruebas pasan.

### CP-006 — Netlify y demostración pública **(ACEPTADO EN PRODUCCIÓN · 30 DE NOVIEMBRE DE 2026)**

Netlify publicó `main` en `b3d2ded` en 12 segundos, según la evidencia aportada por el usuario. El usuario confirmó la aceptación de los flujos del MVP, incluido el ingreso de administrador después de restablecer la contraseña. [Checkpoint de continuidad](docs/CP006_CHECKPOINT.md) · [Checklist de release](docs/CP006_RELEASE_CHECKLIST.md) · [Handoff técnico](docs/CP006_HANDOFF.md)
**Antes:** usuario conecta repo GitHub a Netlify Free; define subdominio y variables de entorno de Supabase (publicables); si hay OAuth/redirecciones, configura URL en Supabase. Codex no debe asumir acceso externo ni realizar cambios de facturación.

**Implementar Codex:** `netlify.toml` con base `web`, build `npm run build`, publish `dist` (verificar en deploy); README de despliegue y variables; revisar build local, enlaces, accesibilidad y responsividad, errores en consola, permisos RLS, HTTPS, SEO mínimo y ausencia de secretos; generar checklist de demo universitaria.

**Aceptar si:** sitio Netlify abre home/catálogo/producto/admin por URL real, recargar rutas funciona, base persiste, roles están protegidos, no hay cobros y se documentan limitaciones de Netlify/Supabase Free. Si falta acceso/URL, dejar lista la configuración, marcar `BLOCKED_EXTERNAL` y no afirmar desplegado.

### CP-007 — Rediseño del escaparate comercial

Escaparate, catálogo, ficha y galería, carrito con panel lateral, checkout simulado y administración bajo un sistema visual común. El esquema de datos, la lógica de Auth/RLS y el modo simulado siguen respaldando la transición. [Checkpoint y validación local](docs/CP007_CHECKPOINT.md)

### Plan comercial

Cada etapa posterior requiere autorización propia. Las transacciones se habilitarán tras implementar y aprobar la infraestructura, seguridad y políticas operativas correspondientes.

| Fase | Entrega |
|---|---|
| CP-007 | Rediseño visual completo |
| CP-008 | Cloudinary, fotografía de producto y gestión del catálogo comercial |
| CP-009 | Backend seguro con Netlify Functions, pedidos, direcciones, inventario real y reservas |
| CP-010 | Checkout como invitado, Mercado Pago Checkout Pro y webhooks de pago seguros |
| CP-011 | Gestión administrativa de pedidos |
| CP-012 | Envíos, guías y rastreo seguro |
| CP-013 | Notificaciones transaccionales |
| CP-014 | Dominio, SEO, privacidad, políticas comerciales y preparación de lanzamiento |
| CP-015 | Validación comercial de extremo a extremo y lanzamiento |

## 5. Política de orquestación (contrato de entrega por checkpoint)

Codex debe completar **una fase por sesión/tarea**. Al terminar, entregar en `docs/ESTADO.md` y en su respuesta:

1. ID del checkpoint, commit/rama (si Git está disponible) y resumen corto.
2. Archivos agregados/modificados, decisiones técnicas y riesgos.
3. Comandos de verificación **ejecutados** y resultados (nunca inventar tests pasados).
4. Instrucciones para ejecutar y comprobar visualmente (URL localhost si inició servidor).
5. Pendientes manuales o bloqueos externos, **sin valores de secretos**.
6. Capturas o descripción del resultado visual, y qué limita la reproducción.
7. Propuesta del siguiente CP; **no ejecutarlo** hasta aprobación del orquestador/usuario.

Protocolo de revisión: el usuario comparte enlace a PR, diff, árbol de archivos o ZIP con cambios. ChatGPT revisa que el CP cumpla seguridad, UX, tests, complejidad y scope; devuelve lista concreta de correcciones a Codex o autoriza avanzar. Una tarea no está terminada por el hecho de que Codex responda "done".

## 6. Control de calidad / definición global de terminado

- Tipos estrictos sin `any` innecesario; errores de TypeScript arreglados, no ignorados.
- Pruebas reproducibles, README actualizado y Git sin archivos temporales/secretos.
- No acceso admin simulado en entregas posteriores a CP-003; roles validados por RLS.
- No dependencias nuevas sin justificación de necesidad y tamaño.
- No `innerHTML` con contenido de cliente; contenido dinámico escapado.
- Navegación por teclado, contraste razonable, etiquetas accesibles, estados responsive.
- No copiar contenidos/logotipos/fotos de la página de referencia sin permiso.
- No usar credenciales/teléfonos/domicilios reales en la demo por defecto.
- Ningún pago real en MVP; botones con estados honestos y textos de demostración.

## 7. Registro de checkpoints y estado actual

| CP | Entrega | Estado al 30/11/2026 | Dependencia externa |
|---|---|---|---|
| CP-001 | Vibecode HTML original | **Archivado** | Ninguna |
| CP-002 | Astro + home + catálogo demo | **APPROVED / cerrado por aprobación comunicada por el usuario** | Ninguna pendiente para el cierre |
| CP-003 | Supabase SQL, RLS y catálogo persistente | **CP-003A/CP-003B APPROVED; catálogo remoto y frontend local verificados** | Ninguna pendiente para el cierre |
| CP-004 | Login real + CRUD admin | **Integrado en `63ca64f`; acceso admin confirmado en producción** | Ninguna pendiente para el cierre |
| CP-005 | Carrito/pedido simulado | **Integrado en `33b452a`; flujo DEMO confirmado en producción** | Ninguna pendiente para el cierre |
| CP-006 | Netlify y demo pública | **MVP aceptado por el usuario en producción en `b3d2ded`** | Cierre documental preparado para revisión |
| CP-007 | Rediseño comercial | **Publicado en `d51227e`** | Smoke público completado. El ingreso autenticado requiere cuenta autorizada |
| CP-008 | Catálogo comercial, fotografías y temas | **Implementación local** | Configuración y prueba real de Cloudinary y Netlify Functions |
| CP-009 | Pedidos y stock real | **Implementación local** | Migraciones alojadas y programación autorizada |
| CP-010 | Checkout invitado y Mercado Pago | **Implementación local con proveedor simulado** | Checkout Pro y Netlify alojados |
| CP-011 | Administración y conciliación | **Implementación local** | Revisión independiente, operación de proveedor y validación de lanzamiento |

**Histórico completo y motivación:** revisar `docs/historico/PROJECT_pre_orquestacion_2026-10-26.md`. **Preparación externa:** `REQUISITOS_EXTERNOS.md`. **Primera instrucción para Codex:** `docs/CODEX_START.md`.
