# ESTADO.md — bitácora de ejecución y revisión

**Última actualización:** 2026-12-29

**Estado general:** CP-007 está publicado en `d51227e`. CP-008 a CP-011 completaron la implementación local para revisión. [Continuidad comercial](CP011_COMMERCIAL_CHECKPOINT.md) · [Historial CP-007](CP007_CHECKPOINT.md)

La auditoría histórica de CP-004 registró diez hallazgos moderados de tooling y cero en dependencias de producción. El seguimiento de tooling queda fuera del cierre de CP-006.

| CP | Estado | Ejecutor | Resultado |
|---|---|---|---|
| CP-001 | Archivado | equipo | `index_elec.html` guardado sin uso en producción |
| CP-002 | **APPROVED / CERRADO** | Codex; aprobación del orquestador comunicada por usuario | Astro local, 16 productos, catálogo/ficha; 14 tests y smoke en Edge; cierre documental |
| CP-003 | CP-003A/CP-003B **APPROVED** | Codex; aprobación externa comunicada por usuario | 53/53 pgTAP local; migración/seed remotos y frontend local aprobados; cierre documental |
| CP-004 | **Integrado en `63ca64f`** | Codex y usuario | 69/69 pgTAP y Auth/CRUD en local; acceso admin en producción confirmado por el usuario |
| CP-005 | **Integrado en `33b452a`** | Codex y usuario | 80/80 y smoke Edge DEMO en local; carrito y checkout DEMO confirmados por el usuario en producción |
| CP-006 | **Aceptado en producción · 2026-11-30** | Usuario y Codex | Netlify publicó `b3d2ded`; el usuario aprobó el recorrido del MVP. Cierre documental para revisión |
| CP-007 | Publicado | Codex | Escaparate comercial en `d51227e`; smoke público aprobado |
| CP-008 | Revisión local | Codex | Temas, ficha comercial y administración de fotografías |
| CP-009 | Revisión local | Codex | Pedidos, inventario independiente y reservas |
| CP-010 | Revisión local · BLOCKED_EXTERNAL para proveedor real | Codex | Checkout invitado y seguimiento |
| CP-011 | Revisión local | Codex | Administración, preparación, stock y conciliación |

## Bitácora (Codex debe agregar entradas sin borrar historial)

### 2026-12-29 — Políticas y aviso de privacidad para pedidos por WhatsApp
- Se redactaron los siete borradores (`borrador-2`) en `web/src/data/policy-drafts.ts` según la operación actual: pedido, envío y pago por chat, sin cuentas ni cobro en el sitio.
- Compromisos por aprobar, datos faltantes y fuentes: [revisión del titular](POLITICAS_REVISION.md).
- `BLOCKED_EXTERNAL`: cotejo con el texto oficial de las leyes, datos del titular y aprobación. Las páginas conservan la leyenda de borrador.
- Comprobaciones: `check`, `lint`, `test` (204) y `build` PASS. Las siete páginas en Chromium a 360 y 1440 px, claro y oscuro: axe sin infracciones, sin desbordes y con la leyenda de borrador. `npm run smoke` no se ejecutó.

### 2026-10-26 — PRE-CODEX / preparación por orquestador
- Documentación operativa, instrucciones Codex y requisitos externos redactados.
- No hay Astro generado ni npm instalado para este proyecto.
- No hay Supabase/Netlify creados o conectados desde esta entrega.
- La referencia externa no autoriza copia de contenido de terceros.

### Plantilla de nueva entrada

```md
### YYYY-MM-DD — CP-0XX / [IN_PROGRESS | PASS | FAIL | BLOCKED_EXTERNAL]
- Rama/commit:
- Alcance exacto:
- Archivos principales:
- Decisiones técnicas:
- Comandos realizados (check/lint/test/build) con salida/resumen y PASS/FAIL:
- Evidencia visual o URL local/deploy:
- Tests manuales y de seguridad:
- Bloqueos, riesgos, deuda técnica:
- Estado de aceptación: pendiente de revisión / aceptado por humano.
- Próxima instrucción propuesta (sin ejecutarla):
```

### 2026-10-26 — CP-002 / PASS técnico; pendiente de revisión

- **Rama:** `cp-002-foundation`, creada desde `main` / `790e1be`. Commit de entrega: `feat: CP-002 frontend foundation and demo catalog`; consultar su hash con `git log -1 --oneline`. No se reescribió historial ni se contactó el remoto `origin` existente. No push, PR ni publicación.
- **Alcance:** exclusivamente CP-002, siguiendo íntegramente el primer prompt de `docs/CODEX_START.md`. Se leyeron AGENTS, PROJECT, ESTADO, MVP, CODEX_START, REQUISITOS_EXTERNOS y CHECKPOINT archivado antes de implementar. Se aplicó la habilidad Sites solo para trabajo local; sin registro ni hosting. La especificación vigente prevalece sobre la mención histórica de Netlify en CP-001.
- **Funciona:** inicio con buscador GET y categorías; catálogo con 16 productos ficticios, cuatro categorías, búsqueda por nombre/SKU normalizada (mayúsculas, acentos, espacios externos), filtros combinados y limpieza; ficha por query SKU, precio MXN en centavos, stock y cantidad de referencia; SKU inválido; página acerca y 404. Carga, catálogo vacío, cero coincidencias y error/reintento cubiertos. Sin retrasos artificiales ni falsas confirmaciones.
- **Archivos agregados:** `web/package.json`, `package-lock.json`, `astro.config.mjs`, `tsconfig.json`, `eslint.config.mjs`, `vitest.config.ts`; `web/src/layouts/Layout.astro`; páginas `index.astro`, `catalogo.astro`, `producto.astro`, `acerca.astro`, `404.astro`; componentes `Catalog.tsx`, `ProductCard.tsx`, `ProductArt.tsx`, `ProductDetail.tsx`; `web/src/data/catalog.ts`; `web/src/styles/global.css`; `web/public/favicon.svg`; tests `web/src/data/catalog.test.ts` y `web/src/components/catalog-ui.test.tsx`; `web/scripts/smoke.mjs`; ocho PNG en `docs/evidencia/CP-002/`.
- **Documentación modificada:** README (ejecución Windows, comandos, rutas, pruebas y límites), PROJECT (estado CP-002), esta bitácora. Se incluye `.gitignore` preexistente para excluir dependencias, compilación y secretos. El resto de documentos/archivos preexistentes sin seguimiento no se incorporan al commit de implementación y se conservan en disco; al compartir ZIP, incluir también los documentos de instrucciones del repositorio, excluyendo dependencias, dist y .env reales.
- **Decisiones:** Astro 7.4.2 estático, integración React 7.1.1, React 19, TS estricto, Tailwind 4 compilado vía Vite; Vitest 5 y ESLint 10 con plugin Astro 1.7 compatible con Node local. Node 24.6.0/npm 11.5.1 usados; contrato Node >=22.23.4. Lockfile reproducible. Adaptador local pequeño `loadProducts`, sin SDK de BD. Ilustraciones geométricas SVG originales por categoría, wordmark temporal y textos propios; sin assets, scraping ni código de DIP o CP-001. Precios/stock ficticios visibles como DEMO.

#### Comandos ejecutados y resultados finales

Todos los comandos npm desde `web/`, con `npm.cmd` por la política PowerShell de Windows:

| Comando | Resultado auténtico |
| --- | --- |
| `npm.cmd install --include=optional` | PASS: instalación limpia final; 566 paquetes añadidos, 567 auditados; 0 vulnerabilidades |
| `npm.cmd run check` | PASS: 18 archivos, 0 errores, 0 advertencias, 0 hints |
| `npm.cmd run lint` | PASS: sin errores |
| `npm.cmd run test` | PASS: 2 archivos, 14 tests (dataset, filtros, SKU, centavos, interacción, error/reintento, accesibilidad y fichas) |
| `npm.cmd run build` | PASS: 5 páginas estáticas generadas en `web/dist/` |
| `npm.cmd run smoke` | PASS: Edge headless, inicio/catálogo/producto/acerca a 360 y 1440 px; sin desbordamiento; axe incluyendo contraste; búsqueda de header, filtros, cero resultados, limpieza, ficha y recarga, SKU inválido, salto de teclado, 404; sin errores JS; 8 capturas |
| `npm.cmd audit --json` | PASS: 0 vulnerabilidades de todas las severidades |
| `git diff --check` con excepción local safe.directory | PASS: sin errores de whitespace; aviso informativo LF/CRLF de Git en README |
| `Get-FileHash .../index_elec.html -Algorithm SHA256` | PASS: `f5cfb55e878d0a7d114b0a316cc9a0d53bababa30bcaea810d9f0b8588b8e0a2`, igual al CP-001 |

- **Incidencias iniciales, corregidas:** sandbox bloqueó registry npm, caché/telemetría Astro, esbuild y escrituras Git; se reintentó con permisos ampliados. Git detectó propietario distinto: se usó `git -c safe.directory=...` por comando, sin editar configuración global. `npm.ps1` bloqueado: se usó `npm.cmd`. Primera selección Astro 5/Vitest 3 tuvo 8 vulnerabilidades; se sustituyó por versiones estables corregidas. npm omitió un binario opcional de Rollup después de actualizar; se regeneraron únicamente node_modules y lockfile dentro de web y se completó instalación limpia. Se eliminó dependencia opcional de compilador React innecesaria y se fijó plugin Astro de lint compatible con Node. Advertencias no bloqueantes de dependencias: whatwg-encoding obsoleto y limpieza EPERM de una carpeta opcional wasm en instalación final; controles posteriores y auditoría pasan. Primer smoke encontró etiqueta accesible de marca y aviso DEMO fuera de landmark; ambos corregidos. Un selector ambiguo del smoke se corrigió con coincidencia exacta.
- **Evidencia visual:** `docs/evidencia/CP-002/{inicio,catalogo,producto,acerca}-{360,1440}.png`. Se inspeccionaron visualmente inicio móvil/escritorio: carbón, violeta, tarjetas con ilustración original, navegación y buscador adaptados. Capturas generadas desde build real, sin imágenes remotas. Smoke usa un servidor efímero en `http://127.0.0.1:4322`, navegador/servidor cerrados al terminar.
- **Cómo reproducir:** `cd web`, `npm.cmd install`, `npm.cmd run dev -- --host 127.0.0.1`, abrir `http://127.0.0.1:4321`; ver matriz de rutas y pasos visuales en README. Smoke requiere Edge instalado y build previo; no descarga navegadores.
- **Seguridad y límites:** revisión estática de src/public sin `innerHTML`, `alert()`, secretos, SDK ni conexiones a Supabase/Firebase/Netlify. Sin admin/login falso ni pagos. Carrito reservado a CP-005: botón deshabilitado y aviso explícito; cantidad solo de referencia, nada se guarda. Ficha resuelta en cliente y catálogo interactivo requieren JS, con avisos noscript; metadatos sociales genéricos y sin canonical hasta tener dominio autorizado. Filtros locales reinicializados desde URL al recargar. No se verificó lector de pantalla ni dispositivo físico; teclado y axe ejecutados en Edge, jsdom excluye contraste por limitación de layout. Revisión humana del orquestador sigue pendiente.
- **Bloqueos externos:** ninguno para CP-002. No se requieren credenciales y no se configuraron servicios externos. El usuario debe compartir el diff/archivos/capturas para revisión; no se afirma publicación remota.
- **Próxima instrucción propuesta, SIN EJECUTAR:** solicitar revisión de CP-002 al orquestador; corregir sus observaciones si las hay. Solo tras aceptación y nueva autorización iniciar CP-003 siguiendo requisitos externos de Supabase. CP-003/004/005/006/007 permanecen sin iniciar.

### 2026-10-26 — CP-002 / AUDITORÍA DE ENTREGA; NO APROBADO

- Orden del orquestador: auditar y empaquetar CP-002 sin cambios funcionales, borrados de archivos originales, push ni avance a CP-003.
- Rama/HEAD comprobados: `cp-002-foundation` / `bd6574b4e7cbf81cf8180ce42d7ab34286ca7728`. Al comenzar, sin cambios staged ni modificaciones versionadas; nueve archivos previos sin seguimiento detallados en `REVIEW_CP002.md`.
- `web/22.23.4` no existe ni está en Git: el registro de implementación confirma un artefacto vacío de redirección accidental al ejecutar npm pkg set con `>=22.23.4`, retirado antes del commit. Ningún archivo original se borró en esta auditoría.
- Los 22 archivos de web están versionados en bd6574b. AGENTS.md, REQUISITOS_EXTERNOS.md, docs/CODEX_START.md y docs/MVP_ACADEMICO.md estaban sin seguimiento: el ZIP los incluye. No se modifica el historial para incorporar documentos previos.
- Verificación NUEVA en extracción independiente de ZIP de fuentes, Node 24.6.0/npm 11.5.1: `npm.cmd ci --include=optional`, `npm.cmd run check`, `npm.cmd run lint`, `npm.cmd run test`, `npm.cmd run build`, `npm.cmd run smoke`, `npm.cmd audit --json`: todos PASS, código 0. Check: 18 archivos sin errores/warnings/hints; tests: 14/14; build: cinco páginas; smoke Edge: cuatro rutas a 360/1440, axe incluido contraste, navegación/interacción y ocho capturas en la extracción; audit: cero vulnerabilidades. El lockfile conserva SHA-256 `feaa6a0233298e61b07a786b59fdc52522ae3f0919a621ec55bf628a50548395`.
- Incidencia del auditor: PowerShell interrumpió inicialmente la captura de npm por una advertencia; se repitió con ejecutor Node que verifica códigos reales. Logs conservados fuera del repositorio en el directorio temporal de auditoría indicado en REVIEW_CP002.md.
- Entrega: `REVIEW_CP002.md` y `CP002_REVIEW.zip` (39 archivos de fuente/configuración/pruebas/documentación/capturas). ZIP construido con lista permitida, sin node_modules/dist/Git/cachés/temporales/.env/credenciales; búsquedas de patrones comunes de secretos sin coincidencias. Se comprueban entradas, extracción y hashes contra los archivos de entrega y el código de la copia probada. No se afirma una segunda ejecución de tests sobre el ZIP final: equivalencia del código comprobada por hashes.
- Pendientes: documentación obligatoria todavía sin versionar; revisión del orquestador; cobertura de accesibilidad no incluye lector de pantalla ni dispositivos físicos; smoke requiere Edge/puerto 4322. El resto de límites funcionales sigue documentado. No se detecta fuente CP-002 faltante ni implementación de CP-003.
- Únicos cambios sobre archivos versionados: esta entrada documental. Nuevos sin commit: REVIEW_CP002.md y CP002_REVIEW.zip; se conservan los nueve archivos sin seguimiento preexistentes. Sin cambios de código/dependencias, sin commit/push/despliegue. **CP-002 NO APROBADO; esperar dictamen explícito del orquestador.**

### 2026-10-26 — CP-002 / ENTREGA DOCUMENTAL PARA REVISIÓN EN GITHUB

- Nueva autorización explícita del usuario: preparar commit documental y enviar `cp-002-foundation` a `origin`, repositorio `andsanchez037/electroshop`. No autoriza merge, force push, despliegue ni CP-003.
- Estado inicial de esta tarea: HEAD `bd6574b4e7cbf81cf8180ce42d7ab34286ca7728`; docs/ESTADO.md modificado por la auditoría; 11 archivos sin seguimiento (nueve previos más REVIEW_CP002.md y CP002_REVIEW.zip), todos revisados.
- Se incorporan AGENTS.md, REQUISITOS_EXTERNOS.md, docs/CODEX_START.md, docs/MVP_ACADEMICO.md, docs/grill_original.md, docs/historico/PROJECT_pre_orquestacion_2026-10-26.md, REVIEW_CP002.md, .env.example y los dos archivos archivados CP-001. PROJECT y la evidencia ya están versionados. README actualizado para la revisión por rama; el informe de auditoría conserva los resultados originales y añade seguimiento.
- `.env.example`: solo placeholders, sin valores reales. `.gitignore`: exclusiones de entornos reales, credenciales/claves, node_modules, dist, cachés, temporales y ZIP de revisión. CP002_REVIEW.zip permanece local, sin modificar y fuera de Git.
- Verificación para este cambio documental: identidad de rama/origin; remoto consultado con ls-remote (main inicial `790e1be698c381978d917c8a6c2f5ab7acbab8dc`, cp-002-foundation ausente antes del envío); comparación de web contra bd6574b; reglas de ignore y revisión de archivos staged/patrones de secretos. Detalles y resultado efectivo del push se reportan al concluir, no se predeclara enviado.
- No se repiten check/lint/test/build/smoke: todo web permanece idéntico a la fuente ya probada durante la auditoría (14 tests y demás controles PASS); ningún resultado nuevo de npm se afirma para esta tarea.
- Rama de revisión prevista: https://github.com/andsanchez037/electroshop/tree/cp-002-foundation. Commit documental local creado antes del push, sin reescribir bd6574b. **CP-002 pendiente de aprobación; CP-003 no iniciado.**

### 2026-10-26 — CP-002 / APPROVED — CIERRE FORMAL

- Aprobación técnica del orquestador externo comunicada expresamente por el usuario en esta conversación; se registra el checkpoint como APPROVED y cerrado. El usuario autorizó commit/push documental y PR hacia main, sin merge automático. No se interpreta esta aprobación como autorización para iniciar CP-003.
- Rama inicial `cp-002-foundation`, HEAD `4ca0292e9264e621ba980b9933e693e87358b568`, árbol limpio e índice vacío. Fuente funcional aprobada `bd6574b4e7cbf81cf8180ce42d7ab34286ca7728`. El commit documental anterior ya se envió a origin satisfactoriamente y se verificó su SHA remoto.
- Archivos de este cierre: exclusivamente PROJECT.md y docs/ESTADO.md. Se actualizan estado, tabla y siguiente paso; se conserva la bitácora histórica de auditoría y entrega. REVIEW_CP002.md y el ZIP local documentan la entrega anterior y no se regeneran.
- Limitaciones no bloqueantes: catálogo/ficha requieren JS; SEO social genérico y canonical de producción pendiente; filtros editados sin persistencia en URL; wordmark e ilustraciones de categoría temporales; cobertura automática en Edge a 360/1440 px, sin lector de pantalla ni dispositivo físico; smoke necesita Edge y puerto 4322 libre. Carrito permanece deshabilitado hasta CP-005; no se procesan compras/pagos.
- Validación de este cierre documental: git status, revisión del índice y diff; solamente los dos documentos autorizados deben estar staged. Comparación de todo web con bd6574b para preservar código, pruebas, configuraciones y lockfile. Comprobación de exclusión del ZIP y entornos reales, búsqueda de patrones comunes de secretos en los documentos. No se repiten pruebas npm: no cambia la aplicación. Los resultados ejecutados en la auditoría siguen siendo instalación/check/lint/14 tests/build/smoke/audit PASS; no se afirma una ejecución nueva.
- Entrega prevista por esta orden: commit documental en cp-002-foundation y push normal a origin; PR dirigido a main (o URL exacta de comparación si el conector no permite crearlo). El resultado efectivo y el SHA final se reportan tras las operaciones, sin predeclararlos aquí. Sin force push ni merge automático.
- Preparación para la siguiente fase: documentación vigente actualizada; CP-003 continúa WAITING / NO INICIADO. Requiere nueva autorización y preparación humana según REQUISITOS_EXTERNOS.md. No se crean migraciones, SDK, credenciales ni conexiones externas de CP-003. Esperar la próxima instrucción del usuario/orquestador.

### 2026-10-26 — CP-003A / READY_FOR_REVIEW — BLOCKED_EXTERNAL (POSTGRESQL/RLS)

- Autorización: fundación de Supabase exclusivamente, sin ejecutar migraciones remotas, crear admins/cuentas reales, desplegar, fusionar main ni iniciar CP-004. Leídos AGENTS, PROJECT, REQUISITOS_EXTERNOS y ESTADO. CP-002 aprobado e integrado en main.
- Rama nueva: cp-003-supabase, creada después de fetch origin main y comprobación fast-forward desde `ddb22b954bfe391349475a2ad6b4476e03cc464f` (main más reciente). Entrega como commit local de esta rama; no se realiza push en esta tarea. SHA de entrega: consultar git log -1; base documentada y reporte final con SHA concreto.
- SQL preparado: `supabase/migrations/20261026000100_catalog_security.sql` (transacción, categories/products/admin_users, constraints SKU/precio/stock/FK, propietarios postgres, RLS en las tres tablas, grants mínimos, siete policies y helper SECURITY DEFINER sin parámetros, esquema privado no expuesto, search_path vacío). admin_users no concede grants/policies a clientes, ni siquiera a admins. No se crean roles/usuarios reales ni RPC de autoasignación.
- Seed: `supabase/seed.sql` generado desde los 16 productos/cuatro categorías de CP-002; upsert por SKU/id, sin usuarios. `web/scripts/generate-seed.mjs` genera y compara. Reejecutar seed sobrescribe esos datos DEMO; idempotencia ejecutada en DB sigue pendiente.
- Pruebas DB preparadas: `supabase/tests/database/catalog_rls.test.sql`, 53 aserciones pgTAP declaradas (NO superadas/no ejecutadas): anon, usuario normal, admin, metadata falsa, sub ausente, active/categorías, CRUD, grants, constraints, autoasignación, revocación. Fixtures locales sin emails/passwords, con rollback. `supabase/config.toml` solo local; `web/scripts/test-db.mjs` fija --local, no acepta destinos arbitrarios, exige evidencia TAP real y no expone salidas sensibles.
- Adaptador: `web/src/data/catalog-source.ts`, fetch REST solo lectura con publishable key, validación runtime del contrato Product, paginación/count exacto, timeout y mensajes genéricos. `loadProducts()` conserva interfaz; ficha y catálogo usan el mismo origen. Modo demo por defecto; modo supabase explícito propaga errores sin fallback a productos ficticios. Error de ficha separado de SKU no encontrado con reintento. No se consulta API real durante la tarea.
- Entornos: `web/.env.example` y plantilla raíz con placeholders; preflight `web/scripts/public-env.mjs` en astro.config y validación al seleccionar origen rechazan claves elevadas/JWT legacy, PUBLIC_* no previstas y URLs con credenciales aun en demo. `web/.env.local` permanece ignorado, no modificado ni impreso; validación de valores solo en proceso. No nuevas dependencias, package-lock intacto. `.gitignore` añade estado local Supabase .temp/.branches.
- Frontend PASS ejecutado: `npm.cmd run check` (24 archivos, cero errores/warnings/hints), `npm.cmd run lint`, `npm.cmd run test` (4 archivos, 27 pruebas: 14 originales intactas +13 nuevas), `npm.cmd run build` (cinco páginas), `npm.cmd run seed:check`. No fue necesaria instalación nueva y no se afirma una auditoría npm nueva. Los controles se repitieron tras reforzar el guard de URLs.
- Smoke PASS: build con PUBLIC_CATALOG_MODE=demo explícito y script smoke aprobado ejecutado sobre copia temporal de dist: cuatro rutas a 360/1440, axe con contraste, búsqueda/filtros/limpieza, ficha/recarga, SKU inválido, teclado skip link y 404; sin pageerror JS. Ocho capturas temporales fuera del repositorio; evidencia CP-002 sin sobrescribir. La suite frontend fija modo demo y usa transporte inyectado en tests Supabase.
- DB BLOCKED_EXTERNAL ejecutado: `npm.cmd run test:db`, salida explícita de herramientas faltantes, exit 2. No se detectaron Supabase CLI, Docker ni psql en PATH. No se ejecutó ni migración, seed, pgTAP o pruebas de grants/RLS/constraints en PostgreSQL. NO PASS de seguridad ni de integración persistente; mocks HTTP no sustituyen DB.
- Preservación: estilos/páginas/layouts/assets, dataset de 16 productos y tests originales CP-002 conservados; cambios de datos aislados y estado adicional de error en ficha. Portada/destacados y taxonomía visual siguen estáticos DEMO; el adaptador admite las cuatro categorías aprobadas, rechazando otras explícitamente. Login/CRUD UI, carrito, remoto y despliegue fuera de alcance.
- Documentación: README, PROJECT, esta entrada y `docs/CP003A_HANDOFF.md`; matriz de permisos, reproducción local y procedimiento futuro de primer admin en `supabase/README.md`. Historial CP-002 preservado, sin convertir sus resultados en pruebas de DB.
- Riesgos/bloqueos: ejecutar SQL/pgTAP en una instancia local desechable con herramientas disponibles antes de aceptación de seguridad; revisar gateway/schema privado antes de cualquier integración remota. Primer admin solo futuro operador SQL con usuario Auth revisado y autorización posterior. No ejecutar --linked/--db-url ni aplicar SQL en Dashboard durante esta subfase.
- Próxima acción: detenerse y esperar revisión de seguridad del orquestador. No aplicar remoto ni iniciar CP-004. CP-003 completo sigue sin aceptación.

### 2026-10-26 — CP-003A / VALIDACIÓN LOCAL BLOQUEADA — BLOCKED_EXTERNAL

- Nueva instrucción: validar únicamente Supabase local desechable tras revisión estática externa del commit `6387a5e6c7d7a6d142e5d995728553687675dc5b`, sin vulnerabilidad de escalación confirmada según el usuario. CP-003A NO APROBADO. Se releen AGENTS, PROJECT, CP003A_HANDOFF, supabase/README y ESTADO antes de cambiar documentación.
- Rama comprobada cp-003-supabase, HEAD inicial 6387a5e6c7d7a6d142e5d995728553687675dc5b. Se preserva la modificación previa del usuario en .env.example, sin mostrar valores ni incluirla en commit. No se hacen operaciones Git remotas.
- Diagnóstico ejecutado: Get-Command no encuentra docker ni Supabase CLI; archivos Docker Desktop/docker.exe ausentes en Program Files y rutas habituales por usuario; sin CLI en rutas Scoop/WinGet/npm de usuario/node_modules comprobadas; 0 procesos Docker Desktop/com.docker.backend/dockerd y 0 servicios com.docker.service. Registro HKLM 64/32 consultado mediante RegistryKey: 0 entradas Docker Desktop, 0 errores. La primera consulta wildcard falló por conversión y se sustituyó por esa segunda lectura. wsl.exe existe, sin que eso pruebe WSL2 operativo. DOCKER_HOST ausente; no se conecta a motores remotos.
- Resultado: BLOCKED_EXTERNAL por herramientas locales no disponibles. Se obedece la parada explícita: no instalación de sistema ni CLI, no arranque Supabase, no migración/seed, no pgTAP, no REST local, no usuarios/admins y ningún SQL remoto. **53/53 SQL/RLS NOT EXECUTED; 0 ejecutadas; nunca PASS parcial.** Seed SQL/idempotencia NOT EXECUTED. Windows runner y validación REST pendientes.
- Hallazgo de inspección del runner, sin ejecución ni corrección por bloqueo: actualmente exige Tests > 0; todavía no garantiza exactamente 53 ni rechazo completo de omisiones. Reforzar y comprobar el TAP completo cuando se pueda reanudar; no aceptar una ejecución parcial.
- Frontend check/lint/test/build: NOT RUN en este intento debido a la instrucción de parar si faltan herramientas. Los PASS anteriores son históricos, no evidencia nueva. Se modifica solo documentación: docs/ESTADO.md y docs/CP003A_HANDOFF.md; sin cambios de código, SQL, configuración ni dependencias. Commit local documental, no push.
- Acción humana requerida: instalar Docker Desktop para Windows desde el instalador oficial, completar habilitación WSL2/virtualización o reinicio si lo solicita, abrir Docker Desktop con motor Linux y esperar a que esté operativo. En una terminal nueva comprobar docker --version y docker version --format '{{.Server.Os}} {{.Server.Version}}' (debe mostrar linux y versión del servidor). Si ya existe en otra ruta, facilitarla/hacerla accesible a la sesión. Después solicitar reanudación para preparar CLI oficial y ejecutar el protocolo local. No compartir claves ni salida sensible de Supabase.
- Evidencia ampliada y pasos exactos: sección final de docs/CP003A_HANDOFF.md. Esperar disponibilidad de herramientas e instrucción; sin push, merge, despliegue, CP-003B ni CP-004. CP-003A sigue NO APROBADO.

### 2026-11-06 — CP-003A / LOCAL PASS — PENDIENTE DE REVISIÓN

- Rama `cp-003-supabase`; HEAD de partida `047ea71e5e557f977b7d499d65e50a1f861bdd3b` (commit documental local, encima de la implementación `6387a5e6c7d7a6d142e5d995728553687675dc5b`). Sin fetch/push ni operaciones Git remotas. Ambos `.env.example` ya modificados se preservan byte a byte y quedan fuera del índice.
- Herramientas comprobadas: Docker contexto desktop-linux, endpoint local npipe, servidor Linux 29.9.2; Supabase CLI 3.0.0 instalada mediante Scoop, manifest apunta a release oficial supabase/cli; PostgreSQL local 17.11. El PATH de esta sesión se amplió solamente en proceso con DockerDesktop/resources/bin y scoop/shims. Primera llamada CLI dentro del sandbox falló al escribir telemetría local; se repitió con permisos de ejecución y sin mostrar credenciales. No se instaló software del sistema.
- `supabase start`: PASS (exit 0), descarga de imágenes de contenedores y stack exclusivamente local. `supabase db reset --yes`: PASS (exit 0), aplicó `20261026000100_catalog_security.sql` y `seed.sql` en la base desechable. CLI 3 elimina `--local`; la ayuda instalada confirma destino local por defecto y requiere `--remote` para otro destino. No se pasó ninguna opción remota, URL de base ni vínculo de proyecto.
- Primera ejecución SQL: FAIL real, 30/53 ejecutadas sin fallos de aserción antes de error de sintaxis: CTE modificador anidado en argumento de pgTAP. Corregidas cuatro consultas de prueba para colocar WITH al nivel superior. Sin cambios en migración, seed, policies, grants, aplicación ni dependencias.
- Runner `web/scripts/test-db.mjs`: exige CLI 2/3, Docker Linux con endpoint local verificable, no acepta argumentos/destinos; usa ejecutables Windows sin shell. CLI 3 usa destino local por defecto; CLI 2 conserva --local (rama 2 no ejecutada aquí). Exige resumen de un archivo/53 tests/PASS y verifica además TAP completo mediante segunda ejecución transaccional con psql dentro del contenedor local fijo. Plan explícito 1..53, secuencia completa y rechazo de fallos/SKIP/TODO; no registra salida arbitraria de herramientas. Compatibilidad Windows real validada con CLI 3.0.0/Scoop y Docker Desktop.
- `npm.cmd run test:db`: PASS final y repetido tras idempotencia; 53/53 en pg_prove y 53/53 en verificación TAP independiente en cada invocación, cero failures, cero skips, cero TODO, cero faltantes. Son las mismas 53 aserciones únicas repetidas, no 106 casos distintos. Cubren anon, usuario común, metadata falsa, admin CRUD, revocación, membresías protegidas, grants, RLS y constraints. Fixtures sin cuentas reales; rollback y comprobación posterior de 0 auth.users/0 admin_users.
- `node scripts/validate-db-local.mjs` desde web: PASS. Seed repetido dos veces, comparación exacta de todas las columnas y UUIDs contra snapshot inicial, 16 productos/4 categorías sin cambios, cero usuarios/admins. REST anon local: 7/7 PASS (GET products 200/16, GET categories 200/4, POST/PATCH/DELETE products denegados 401/403, lectura de admin_users y autoasignación denegadas). Snapshot final intacto. Usa credencial anon de status local únicamente en memoria; nunca muestra claves, status completo ni datos sensibles.
- Frontend ejecutado desde web: check PASS (27 archivos, 0 errores/warnings/hints); lint PASS; tests PASS (5 archivos, 31/31, incluidos 27 existentes y 4 regresiones de verificación TAP/endpoints); seed:check PASS; build PASS (5 páginas). Primer lint falló por globales Node de los scripts nuevos, corregidos con import URL/globalThis; se repitieron lint/test/seed:check/build con exit 0. No smoke nuevo ni auditoría npm nueva.
- Archivos: tests SQL; scripts test-db, db-test-results y validate-db-local; test db-test-results.test.ts; documentación PROJECT, README, supabase/README, ESTADO y HANDOFF. No nuevas dependencias ni cambios de código UI/datos CP-002. Las dos plantillas de entorno del usuario y `.env.local` se conservan sin stage; `.env.local` sigue ignorado/no versionado.
- Alcance: ninguna llamada SQL remota, db push, --linked, cuenta real, push GitHub, merge, despliegue ni CP-003B/CP-004. CP-003A queda pendiente del orquestador; el PASS local no equivale a aprobación ni demuestra configuración remota.
- Cierre operativo: `supabase stop` PASS (exit 0); Docker sin contenedores activos después de la parada. No se borraron volúmenes ni se publicaron resultados remotos. Check final repetido sobre todos los scripts: 27 archivos, cero diagnósticos.

### 2026-11-06 — CP-003A / APPROVED (SOLO LOCAL) — PUBLICACIÓN AUTORIZADA

- El usuario comunica aprobación explícita del orquestador externo tras revisar `CP003A_REVIEW.patch`. Fuente aprobada: `47f04dc426d7083d86811a57dab7894876b8038a`, rama `cp-003-supabase`; se verificó HEAD y el commit documental previo `047ea71`. La aprobación cubre implementación y validación local, no integración remota ni CP-003 completo.
- Evidencia aprobada, ejecutada en la tarea anterior: 53/53 SQL/RLS sin fallos/SKIP/TODO/faltantes; REST anon 7/7; dos repeticiones del seed con datos/UUIDs idénticos; check/lint/31 tests/seed:check/build PASS. No se repiten pruebas en este cierre exclusivamente documental ni se presentan como ejecución nueva.
- Solo se modifican y versionan docs/ESTADO.md y docs/CP003A_HANDOFF.md. Se preservan byte a byte los cambios previos de ambas plantillas `.env.example`; permanecen fuera del índice. `CP003A_REVIEW.patch` queda local, sin seguimiento y sin stage. Entornos reales/credenciales/artefactos no se incorporan.
- Publicación autorizada: commit documental, push normal de cp-003-supabase a origin y PR dirigido a main; resultado y SHA se informan después de verificarlos. Sin force push, merge automático, SQL Supabase remoto, migraciones remotas, operaciones linked, cuentas/admins reales, despliegue, CP-003B ni CP-004.
- Límites no bloqueantes: validación ejecutada solo con CLI 3/Windows y PostgreSQL local; rama CLI 2 no ejecutada; taxonomía de cuatro categorías y destacados DEMO estáticos; límites de accesibilidad heredados. La configuración/gateway remotos requieren revisión y autorización posterior. PROJECT y los informes previos conservan estados de la entrega anterior; este registro documenta el nuevo dictamen local.
- Estado final de checkpoint: CP-003A APPROVED solo local. Detenerse tras publicación y esperar nueva autorización del orquestador.

### 2026-11-07 — CP-003B / APPROVED — CIERRE DOCUMENTAL

- El usuario comunica aprobación del orquestador de la integración frontend local contra catálogo Supabase real. Los resultados de CP-003B están consolidados en CP003B_HANDOFF.md: migración/historial, inspección RLS/grants/helper, seed remoto ejecutado por humano y luego verificado (4/16/0), REST anon y navegador real PASS. Las 53 aserciones SQL/RLS fueron locales CP-003A, no pruebas de escritura en producción.
- Rama cp-003b-remote, base c557e146a6501a54b3cf06ce175a944fded766c6. Fetch origin main y comparación confirman main/HEAD iguales al inicio: cero diferencias funcionales y ningún PR de código necesario. Este commit documental sí aporta cierre y preparación operativa; sin PR artificial de aplicación.
- Solo documentación propia: docs/CP003B_HANDOFF.md, PROJECT.md, README.md y este ESTADO. Ambas plantillas modificadas por usuario y CP003A_REVIEW.patch quedan intactas fuera del commit. web/.env.local conserva modo supabase, URL/key sin mostrar, ignorado/no versionado. Código, SQL, tests y dependencias intactos.
- Netlify: no netlify.toml, estado .netlify, CLI ni acceso autenticado disponible. Ajustes del sitio UNKNOWN, sin cambios. Configuración requerida: base web, build npm run build, publish dist; tres PUBLIC_* del catálogo en Builds/Production. Previews en demo salvo autorización. Reconfigurar variables y desplegar requieren autorización posterior. Fuentes oficiales y detalles en handoff.
- Controles finales NUEVOS del cierre, ejecutados desde web: npm.cmd run check PASS (27 archivos, 0 errores/warnings/hints), lint PASS, test PASS (31/31 en cinco archivos), build PASS (cinco páginas estáticas); git diff --check PASS. Sin cambios de implementación. Publicación documental autorizada sin force push ni merge. Commit y título PR con [skip netlify] para evitar deploys automáticos según documentación oficial. No se ejecuta SQL remoto ni trabajo CP-004.

### 2026-11-07 — CP-004 / IMPLEMENTACIÓN LOCAL — REVIEW (histórico, bc52d90)

- Autorización completa de implementación local en adjunto del usuario, sin aprobaciones intermedias rutinarias. Rama cp-004-admin, HEAD/base 7baab160b3b020d89c1d6dcb36126ae63b4c5390. Fetch origin main y rev-list confirman base actualizada (0/0). CP-003B integrado; publicación storefront reportada por humano, sin operaciones Netlify en esta tarea.
- Implementado /admin (Astro estático + React client-only), SDK oficial @supabase/supabase-js 2.119.0 para Auth/CRUD, sesión por pestaña, login/logout/renovación, usuario no admin cerrado, listado paginado de activos/ocultos, alta/edición/SKU/precio centavos/categoría/stock/visibilidad, borrado confirmado y validación/errores/éxito/vacío accesibles. El adaptador anónimo catálogo/ficha no cambia. Navegación y wrap móvil ajustados por la nueva entrada.
- Migración nueva necesaria: 20261107000100_admin_access_probe.sql, RPC booleana SECURITY INVOKER, sin parámetros, search_path vacío y EXECUTE authenticated, delegando en helper privado aprobado. No expone/administra membresías ni altera grants/RLS de tablas. Aplicada SOLO a base local; aplicar remoto requiere revisión/autorización posterior.
- SQL: npm.cmd run test:db PASS: 53/53 CP-003A y 16/16 CP-004, cada suite verificada por pg_prove y TAP independiente; sin SKIP/TODO/faltantes/fallos. No son 138 casos únicos por repetirlas. Runner conserva recuentos fijos y usa cwd raíz para Windows.
- Integración npm.cmd run test:admin:local PASS: GoTrue real local con fixtures .invalid, login fallido/usuario normal con metadata falsa/admin, escritura REST normal rechazada, CRUD/confirmación/ocultación, revocación sin renovar JWT, logout, refresh rechazado, catálogo anónimo, axe login/listado/form y 360/1440 px. Bloqueo total de peticiones browser no localhost; sin exposición de claves. Fixtures limpiados y recuentos iniciales restaurados.
- Incidencias locales corregidas: dev server de CP-003B ocupaba el bloqueo Astro y se detuvo; fixtures GoTrue sin timestamps causaban error 500 y se completaron; SIGNED_OUT tardío con sesión ya null dejaba UI verificando y se añadió regresión; encabezado h2 para axe; hints React SubmitEvent y strict-null de tests. Fallos intermedios no se atribuyen como PASS; verificaciones finales tras correcciones reportadas abajo.
- Smoke público existente PASS en build DEMO y directorio temporal aislados: cuatro rutas a 360/1440, axe incluyendo contraste, teclado/búsqueda/filtros/ficha/recarga/404; no sobrescribe evidencia CP-002. No consulta ni escribe producción.
- npm audit --omit=dev --json PASS: 0 vulnerabilidades. Auditoría completa: 10 moderadas en eslint/minimatch/typescript-eslint, versiones ya presentes en main verificadas contra lockfile; no actualizaciones forzadas/downgrades fuera de alcance. Dependencia nueva justificada por ciclo Auth; sin servicio-role/contraseña/token real en fuente.
- Archivos: admin.astro; components/admin; data/admin-product y admin-source con tests; styles/admin.css y wrap móvil; entrada Layout; scripts admin-local-smoke, test-db/db-test-results con regresión; package/lock; migración/test SQL nuevos; PROJECT/README/ESTADO y docs/CP004_HANDOFF.md. Plantillas .env.example y patch previos intactos fuera del commit; .env.local no modificado, ignorado/no versionado. Ninguna cuenta o producto real modificado.
- Límites/pasos posteriores: RPC remota, identidad Auth verificada y membresía manual de primer admin, pruebas productivas controladas y publicación requieren autorización separada. Pasos y plantillas no ejecutadas en handoff. Sin push, PR, merge, deploy, SQL remoto, CP-005 ni cambios de Netlify/variables productivas. Commit exclusivamente local si controles finales pasan; esperar revisión.
- Controles FINALES de entrega tras correcciones: npm.cmd run check PASS (36 archivos, 0 errores/warnings/hints); lint PASS; test PASS (63/63 en ocho archivos, incluidos los 31 previos); seed:check PASS; build PASS (seis páginas, incluida /admin). SQL local 53+16/69 PASS y smoke admin local ampliado PASS; smoke público existente PASS en build DEMO aislado. Auditoría productiva 0; completa 10 moderadas de tooling preexistente, no PASS limpio.
- Cierre operativo: smoke detuvo navegador/Astro propios y limpió sus identidades/productos locales; supabase stop PASS (exit 0), sin borrar volúmenes. No queda servicio de prueba iniciado por esta tarea. SQL/migraciones/seed/Auth remotos y Netlify no se tocaron. Commit local al concluir, SHA en reporte final; no push.

### 2026-11-21 — CP-004 / CORRECCIONES DE AUTH — SEGUNDA REVISIÓN

- Base de revisión `bc52d90f1d46c59fd5d21120eb408dd81e88057d` en `cp-004-admin`. El SDK mantiene Auth en memoria sin BroadcastChannel. `admin-session.ts` usa Web Locks para detectar copias mientras vive el documento dueño, y `admin-source.ts` restaura la sesión mediante la API pública `setSession`. Si el dueño desaparece, una copia restaurada puede parecer una recarga. La alternativa de aislamiento estricto requiere Auth solo en memoria y nuevo login al recargar.
- `AdminApp.tsx` compara la identidad antes de invalidar el estado. Renovación y eventos repetidos conservan el borrador. Salida, ausencia de sesión, cambio de identidad o revocación limpian la gestión. El epoch descarta respuestas tardías. RPC, RLS y CRUD conservan su diseño.
- Nuevas regresiones en `admin-ui.test.tsx` y `scripts/admin-session-browser.mjs`, con comando en `web/package.json`. `scripts/admin-local-smoke.mjs` amplía la cobertura de GoTrue real con copia de pestaña, recarga y solicitudes REST PATCH/DELETE de usuario normal. README, PROJECT y handoff describen el alcance y los límites vigentes.
- Verificación desde una copia temporal aislada con Node 24.6.0 y npm 11.5.1. `npm.cmd run check` PASS (38 archivos, cero diagnósticos), `lint` PASS, `test` PASS (66/66 en ocho archivos), `seed:check` PASS (16 productos) y `build` PASS (seis rutas estáticas). `npm.cmd run smoke` PASS (cuatro rutas públicas a 360/1440 px, axe, teclado y navegación).
- `npm.cmd run test:admin:browser` PASS en Edge con el SDK real y API sintética interceptada. Probó pestañas independientes, copia real de storage por opener, ausencia del canal Auth, login/logout independientes, renovación con borrador, recuperación al recargar, revocación y sesión expirada.
- `npm.cmd run test:db` y `npm.cmd run test:admin:local` quedaron **BLOCKED_EXTERNAL** en preflight. El motor Docker Linux local no estaba disponible y Supabase local no estaba iniciado y migrado. El smoke REST y las 69 aserciones SQL de la entrega original siguen como evidencia histórica. No hubo operaciones en Supabase remoto, GitHub o Netlify.

### 2026-11-21 — CP-005 / CARRITO Y PEDIDO DEMO — PASS LOCAL

- Rama `cp-005-cart-checkout` desde `7488efe00959e233d25234c409eafe112ef7073d`. Catálogo y ficha agregan por SKU. `/carrito` concilia stock, persiste solo SKU/cantidad y sincroniza el contador. `/checkout` revisa precios y disponibilidad antes de confirmar, valida entrega ficticia y muestra un comprobante temporal. Inventario completo de archivos y límites en [CP005_HANDOFF.md](CP005_HANDOFF.md).
- En copia aislada: `npm.cmd run check`, `npm.cmd run lint`, `npm.cmd test` (79/79 en diez archivos), `npm.cmd run seed:check` y `npm.cmd run build` (ocho rutas) **PASS**.
- `npm.cmd run smoke` y `npm.cmd run smoke -- --supabase-local` **PASS**. Edge 360/1440 px, recorrido completo DEMO y con PostgREST local real, recarga, sincronización entre dos pestañas, stock insuficiente, entrega y recolección, axe y comprobación de red.
- `npm.cmd run test:db` **PASS** (69/69, 53 + 16). `npm.cmd run test:admin:local` **PASS** con GoTrue/REST/RLS reales. `npm.cmd run test:admin:browser` **PASS** con SDK real y transporte sintético. El stack local conservó ambas migraciones y terminó con 4 categorías, 16 productos y cero usuarios, membresías, identidades y sesiones.
- CP-005 queda pendiente de revisión independiente. El patch es local y se excluye del índice. Se preserva la evidencia previa no staged de CP-004. Sin operaciones remotas ni trabajo de CP-006.

### CP-005 / CORRECCIÓN DE REVISIÓN INDEPENDIENTE

- `cart-store.ts` compara la cantidad de la línea que `CartPage.tsx` mostró antes de quitarla. La regresión en `cart.test.ts` usa dos stores con el mismo storage y comprueba que una eliminación obsoleta conserva la selección más reciente. El estado vigente de CP-004 en esta bitácora y PROJECT registra la aprobación técnica en LOCAL del 21 de noviembre de 2026.
- En copia aislada, `npm.cmd run check` **PASS** (49 archivos, cero diagnósticos), `npm.cmd run lint` **PASS**, `npm.cmd run test` **PASS** (80/80 en diez archivos), `npm.cmd run seed:check` **PASS**, `npm.cmd run build` **PASS** (ocho rutas) y `npm.cmd run smoke` **PASS** en Edge DEMO a 360/1440 px. La evidencia previa de Supabase, SQL y Auth corresponde a la validación anterior.

### 2026-11-21 — CP-005 / APPROVED TÉCNICAMENTE EN LOCAL — CIERRE

- Aprobación independiente comunicada por el usuario. En `cp-005-cart-checkout`, el commit inicial `ef8b3d4d207706bbbedb246cef823d88f5581a54` parte de CP-004 `7488efe00959e233d25234c409eafe112ef7073d`. La corrección aprobada `d0aeb99efd964775fe59164f7416d378ba24b01a` bloqueó eliminaciones obsoletas entre pestañas y corrigió el estado documental de CP-004.
- Evidencia ya ejecutada: 79/79 en la implementación original y 80/80 tras la corrección. Type check, lint, consistencia del seed, build y smoke Edge DEMO a 360/1440 px **PASS** sobre la corrección. El recorrido con Supabase local, 69/69 pgTAP, Auth y limpieza de fixtures corresponden a la ejecución original de CP-005.
- Cierre documental con revisión de diff y `git diff --check`. Se conservó la implementación aprobada y el `CP005_REVIEW.patch` sin seguimiento. Sin Web Locks, las escrituras estrictamente simultáneas siguen siendo de mejor esfuerzo. La demo no crea pedidos reales, pagos ni registros de entrega.
- Integrar CP-004 antes de CP-005 en GitHub tras la autorización del usuario. La publicación en Netlify y las operaciones remotas requieren autorización por separado. CP-006 sigue pendiente. [CP005_CHECKPOINT.md](CP005_CHECKPOINT.md)

### 2026-11-21 — CP-006 / PREPARACIÓN LOCAL PASS — REVISIÓN

- Rama `cp-006-release-prep` desde `8f4bda41a1b96218b8f26f17680228c4d9cfa427`. Se agregó `netlify.toml` con base `web`, salida resuelta `web/dist` y Node 24. Los dos scripts de Edge amplían recargas, metadatos, consola y el cierre del admin ante RPC ausente. El código de aplicación, dependencias y SQL conservan CP-004 y CP-005.
- Ejecutado en copia aislada. `npm.cmd run check` **PASS** (49 archivos, cero diagnósticos), `lint` **PASS**, `test` **PASS** (80/80 en 10 archivos), `seed:check` **PASS**, `build` **PASS** (ocho rutas por modo) y `smoke` **PASS** en Edge DEMO y con Supabase local a 360/1440 px. TOML y auditoría de ambos bundles **PASS**. Un secreto sintético se rechazó antes del build sin mostrar su valor.
- Supabase desechable local con ambas migraciones. `npm.cmd run test:db` **PASS** (69/69), `test:admin:local` **PASS** (GoTrue y REST/RLS reales), `test:admin:browser` **PASS** (RPC ausente y recuperación con transporte sintético). Limpieza verificada y stack detenido con su volumen conservado.
- **BLOCKED_EXTERNAL para integración, publicación y verificación pública.** CP-004/005 están en GitHub y pendientes de merge. Con la automatización reportada, fusionar CP-004 en `main` puede aplicar la RPC y desplegar Netlify. Validar ajustes efectivos y coordinar ambas autorizaciones antes de tocar el remoto. Entrega local para revisión independiente, sin avance a CP-007. [Checklist CP-006](CP006_RELEASE_CHECKLIST.md) · [Handoff CP-006](CP006_HANDOFF.md)

### 2026-11-30 — CP-006 / MVP ACEPTADO EN PRODUCCIÓN

- `main` de GitHub confirmado en `b3d2dedaa1067267435109587a880ff59934efdb`. El historial local confirma CP-004 en `63ca64f` y CP-005 en `33b452a`.
- Evidencia de producción aportada por el usuario. Netlify publicó ese SHA en 12 segundos, con publicación automática habilitada. Migración `20261107000100` aplicada, RPC `current_user_is_admin()` presente y RLS habilitado en `products`, `categories` y `admin_users`. Se observaron 4 categorías y 16 productos. Una cuenta Auth confirmada recibió membresía de administrador; un restablecimiento de contraseña resolvió el fallo inicial de ingreso.
- El usuario confirmó la aceptación de catálogo, ficha, carrito, checkout DEMO y acceso de administrador. El detalle disponible por criterio y las limitaciones constan en el checkpoint.
- Documentación para revisión en `PROJECT.md`, `README.md`, `docs/ESTADO.md`, `docs/CP006_HANDOFF.md`, `docs/CP006_RELEASE_CHECKLIST.md` y `docs/CP006_CHECKPOINT.md`. Cierre preparado en una copia aislada del SHA confirmado. La verificación Git, los comandos locales y los resultados de revisión están en el checkpoint.
- Comandos ejecutados desde `web/` en modo DEMO. `npm.cmd run check`, `lint`, `test` (80/80), `seed:check`, `build` (ocho rutas) y `smoke -- --no-screenshots` (Edge a 360/1440 px) **PASS**. `git diff --check` **PASS**. La evidencia de pgTAP y Auth local corresponde a la preparación original.
- CP-007 conserva su carácter opcional y queda fuera del MVP cerrado. [Checkpoint CP-006](CP006_CHECKPOINT.md)
- Consolidación posterior en el repositorio original. Se creó `cp-006-doc-closure` desde `origin/main` (`b3d2ded`), se aplicó el parche documental después de verificar el respaldo y se comprobó que la entrada local de CP-004 se conservó completa. `git diff --check` pasó sobre el árbol consolidado. Los resultados de aplicación y navegador corresponden al cierre documentado arriba.

### 2026-11-30 — CP-007 / REDISEÑO COMERCIAL EN REVISIÓN LOCAL

- Rama `cp-007-commercial-redesign` desde `origin/main` en `b3d2dedaa1067267435109587a880ff59934efdb`, confirmado en GitHub. Se conservaron las modificaciones y artefactos preexistentes de CP-006.
- Rediseñadas las rutas `/`, `/catalogo`, `/producto`, `/carrito`, `/checkout`, `/admin`, `/acerca` y 404. Estilos compartidos, fuentes locales SIL OFL, navegación y textos en español de México. La galería usa ilustraciones de referencia mientras llegan fotografías verificadas.
- El panel lateral comparte el almacén del carrito. Catálogo y destacados respetan el origen configurado. El checkout mantiene la revalidación y la confirmación simulada. El panel administrativo usa la autorización existente. Datos, migraciones, Auth/RLS, dependencias y Netlify conservan el contenido de la base.
- Se actualizaron `AGENTS.md`, `PROJECT.md`, `README.md` y `REQUISITOS_EXTERNOS.md` con el alcance comercial, la reproducción y los requisitos para las fases siguientes. [Checkpoint CP-007](CP007_CHECKPOINT.md)
- **PASS** en `npm.cmd run check` (53 archivos, cero diagnósticos), `lint`, `test` (80/80 en 10 archivos), `seed:check` (16 productos) y `build` (ocho rutas en modo DEMO y con Supabase local).
- **PASS** en `npm.cmd run smoke -- --no-screenshots` y `npm.cmd run smoke -- --supabase-local --no-screenshots`. Edge y axe a 360, 390, 768, 1024 y 1440 px. Recorrido completo de ambos modos a 360/1440 px, con apertura automática, Tab y Escape, retorno de foco, red limitada a orígenes locales, stock, dos pestañas y confirmación simulada sin datos persistidos. Comprobación adicional de 25 destinos internos **PASS**.
- **PASS** en `npm.cmd run test:db` (53 + 16 pgTAP), `test:admin:local` (Auth, CRUD, filtros, permisos REST, revocación y limpieza de fixtures) y `test:admin:browser` (sesiones y RPC con SDK real y transporte sintético). La fase local de revisión corrigió el landmark interno del panel y ajustó las comprobaciones a los textos y elementos del rediseño; las comprobaciones de autorización se mantuvieron.
- `git diff --check` **PASS**, incluidas las incorporaciones de CP-007. Se revisaron las adiciones y 24 archivos HTML/CSS/JS del build DEMO por indicadores de credenciales. El stack de prueba se detuvo con sus volúmenes conservados y `web/dist` quedó reconstruido en modo DEMO.
- **Pendiente para CP-008:** fotografías autorizadas por SKU y por ángulo, datos comerciales comprobables y trabajo de Cloudinary. La entrega de CP-007 queda en revisión local, con CP-006 como versión de producción.

### 2026-11-30 — CP-007 / ENTREGA FINAL LOCAL

- **PASS** en `npm.cmd run check` (54 archivos, cero diagnósticos), lint, **84/84 tests** en 11 archivos, consistencia del seed y build de ocho rutas. Las cuatro nuevas regresiones cubren orden y restablecimiento del catálogo, selección y estados de galería y recuperación visual ante imagen rota.
- **PASS** en `npm.cmd run smoke -- --review-screenshots` y `npm.cmd run test:admin:browser -- --review-screenshots`. Edge y axe a cinco anchos, compra simulada completa a 360 y 1440 px y regresión de Auth con SDK y transporte sintético. Se conservaron las comprobaciones de RLS y Auth real local de la implementación anterior, dado que los módulos de base y autorización no cambiaron.
- Catálogo, ficha y carrito rotulan los precios y existencias como referencia. El checkout y la confirmación identifican la simulación. La evidencia incluye doce capturas a 360 y 1440 px. El parche binario y el handoff delimitan la implementación de CP-007 del cierre documental de CP-006 y el trabajo previo ajeno a ambos. [Handoff CP-007](CP007_HANDOFF.md)

### 2026-11-30 — CP-007 / PUBLICACIÓN

- PR #7 integrado en `d51227e23f86c4316224e99a8966cdef524479a6`. Netlify publicó ese SHA. Smoke público a 390 y 1440 px con catálogo, ficha, carrito lateral y confirmación simulada. El formulario de administración cargó. El ingreso autenticado quedó fuera de la prueba por falta de credenciales disponibles.

### 2026-11-30 — CP-008 / CATÁLOGO COMERCIAL EN REVISIÓN LOCAL

- Rama `cp-008-commercial-catalog` creada desde el merge publicado. El cambio cubre tema y header global, catálogo, ficha, medios y administración, con el carrito y checkout simulado existentes.
- Migración `20261201053814_commercial_catalog.sql` aplicada en loopback. Conserva los 16 SKU de referencia y agrega datos comerciales, especificaciones, media y un registro privado de operaciones. `npm.cmd run test:db` **PASS** en 96 aserciones pgTAP (53 + 16 + 27). El asesor local solo reportó advertencias de rendimiento por políticas SELECT permisivas coincidentes en categorías, productos y especificaciones.
- Cloudinary real, despliegue real de Functions y aprovisionamiento de fotografías comerciales **BLOCKED_EXTERNAL** hasta autorización y configuración. [Handoff](CP008_HANDOFF.md) · [Configuración y recuperación](CP008_EXTERNAL_SETUP.md)
- **PASS** en `npm.cmd run check` (60 archivos, cero diagnósticos), lint, 93 pruebas unitarias en 12 archivos, consistencia del seed y build estático. La inspección del build cliente DEMO revisó 25 archivos HTML/CSS/JS sin indicadores de credenciales.
- **PASS** en Edge y axe a 360, 390, 768, 1024 y 1440 px. `npm.cmd run smoke -- --cp008-evidence` y `npm.cmd run smoke -- --supabase-local --no-screenshots` completaron el carrito y la confirmación simulada a 360/1440 px en ambos temas, incluidos el cambio de preferencia del sistema, persistencia de tema y ausencia de persistencia de datos de entrega.
- **PASS** en `npm.cmd run test:admin:browser -- --cp008-evidence` con SDK/transportes de prueba y `npm.cmd run test:admin:local` sobre build estático aislado, con GoTrue, PostgREST y PostgreSQL locales. Se acreditaron especificaciones, CRUD, revocación, REST de usuarios sin permiso, limpieza de fixtures y carga/verificación/retiro en la Function con Cloudinary simulado. El servidor de desarrollo existente se conservó.
- La evidencia local contiene 28 capturas y se conserva aparte del parche. El parche versiona la migración, sus pruebas, la Function, las vistas y la documentación de CP-008. El parche contiene cero binarios nuevos.

### 2026-11-30 — CP-009 / PASS LOCAL
- Pedidos, inventario físico, idempotencia y reservas en Supabase local. Functions de checkout, stock y vencimiento.
- Check, lint, 104 Vitest, seed, build, smoke DEMO y 133 pgTAP aprobados. Prueba concurrente: una reserva para la última unidad.
- Activación comercial deshabilitada. [Entrega y reproducción](CP009_HANDOFF.md) · [Continuidad](CP009_CHECKPOINT.md)

### 2026-11-30 — CP-010 / PASS LOCAL
- Checkout invitado, Functions de preferencia y webhook, estado privado y proyección de stock comercial.
- Check, lint, 132 Vitest, build y smoke DEMO aprobados. 161 pgTAP locales, incluidos 28 de pagos.
- Edge y axe verificaron cuatro flujos de invitado con Supabase local y proveedor simulado. 16 capturas separadas. Proveedor y Netlify alojados pendientes de validación. [Entrega](CP010_HANDOFF.md) · [Continuidad](CP010_CHECKPOINT.md)

### 2026-11-30 — CP-011 / PASS LOCAL
- Módulos de resumen, catálogo, stock, pedidos, pagos y clientes. Preparación, conciliación y auditoría en Functions y PostgreSQL.
- Check, lint, 141 Vitest, seed, build, smoke DEMO y 205 pgTAP aprobados. Auditoría npm completa y de producción con cero alertas tras actualizaciones compatibles.
- Edge y axe verificaron cuatro recorridos completos en ambas anchuras y temas, con Supabase local y proveedor simulado. Auth, aislamiento, medios simulados y limpieza local comprobados.
- Mercado Pago, Cloudinary y Functions alojadas siguen pendientes de validación externa. [Entrega](CP011_HANDOFF.md) · [Continuidad comercial](CP011_COMMERCIAL_CHECKPOINT.md)

### 2026-12-01 — Correcciones de revisión CP-009 a CP-011 / PASS LOCAL
- Se verifica la orden comercial y su preferencia en el backend. Las discrepancias con vínculo verificable son duraderas y conciliables sin aprobar pagos ni asignar inventario.
- Se alinearon límites de dirección, se expuso el enlace de seguimiento antes del proveedor y se retiraron índices duplicados de contacto.
- Pasaron 151 Vitest, 252 pgTAP, concurrencia, navegadores con axe, regresión de medios, auditoría de dependencias y build. Mercado Pago y Netlify alojados conservan la validación externa pendiente. [Handoff de correcciones](CP011_CORRECTIONS_HANDOFF.md)

### 2026-12-01 — Seguimiento final CP-011 / PASS LOCAL
- R-01 conserva el vínculo del pago desde su primera incidencia y bloquea una segunda asociación antes del primer asiento. R-02 separa el retorno de pago de la consulta manual mediante una capacidad por pestaña.
- Pasaron 152 Vitest, 271 pgTAP, concurrencia, Edge y axe, smoke DEMO, medios y autenticación locales, check, lint, seed, build y auditorías npm.
- Mercado Pago real y el retorno alojado en Netlify siguen pendientes de validación externa. [Handoff y archivos](CP011_FINAL_REVIEW_HANDOFF.md)

### 2026-12-01 — Revisión consolidada CP-008–011 / PASS_LOCAL

- R-01 conserva la orden mercantil de la primera observación vinculada aun sin asiento. R-02 comprueba la coincidencia del retorno con el pago activo y preserva el seguimiento propio de cada entrada del historial.
- `supabase/migrations/20261202055758_checkout_exception_merchant_guard.sql`, Functions Checkout Pro, `web/src/data/checkout-*.ts` e islas de checkout/seguimiento. El runner `node scripts/test-commercial-migrations.mjs` verifica las 11 migraciones desde cero, la actualización con datos y la carrera real de dos transacciones por un pago.
- Evidencia local, comandos y preservación del árbol en el [handoff](CP011_FINAL_REVIEW_HANDOFF.md). Checkout comercial deshabilitado. Mercado Pago, Netlify, Supabase y Cloudinary alojados conservan criterios [BLOCKED_EXTERNAL](COMMERCIAL_EXTERNAL_ACCEPTANCE_CHECKLIST.md).


### 2026-12-02 — CP-008–011 / REVALIDACIÓN PARA ACEPTACIÓN INDEPENDIENTE

- Se corrigió el filtro de credenciales de prueba de Checkout Pro para admitir el prefijo oficial `APP_USR`, con verificación de modo, vendedor y URL sandbox.
- Revalidación local con 161 Vitest, 277 pgTAP, 11 migraciones, ambas carreras de concurrencia, Edge/axe, check, lint, semilla, build y auditorías con cero vulnerabilidades.
- El paquete con SHA en el nombre cubre desde el CP-011 original. Se conservan los parches anteriores. La integración externa sigue sujeta a autorización, infraestructura y credenciales de prueba. [Matriz vigente](CP008_011_ACCEPTANCE_MATRIX.md) · [Acciones del propietario](ELECTROSHOP_OWNER_ACTIONS.md)

### 2026-12-02 — CP-012 / PASS_LOCAL

- Entrega manual, recolección, paquetería, guía privada y conciliación. Dos migraciones aditivas y nuevas operaciones en checkout, pedido y administración. [Entrega](CP012_HANDOFF.md) · [Configuración](CP012_SHIPPING_SETUP.md)
- Pasaron check, lint, 166 Vitest, seed, build, 277 pgTAP de base y 53 de envíos en ambas instalaciones, concurrencia de pago e inventario, Edge y axe. Cero hallazgos del asesor de seguridad local con nivel warn o superior.
- Routing y proveedor alojados siguen BLOCKED_EXTERNAL. El checkout DEMO está deshabilitado para cobros por defecto. Auditoría npm contra el registro BLOCKED_DEPENDENCY.

### 2026-12-02 — CP-013 / PASS_LOCAL

- Correo transaccional, WhatsApp con consentimiento, cola privada, leases y conciliación de entrega. [Handoff](CP013_HANDOFF.md) · [Configuración](CP013_NOTIFICATION_SETUP.md)
- Pasaron check, lint, 171 Vitest, seed, build, 53 pgTAP de envíos y 29 de notificaciones en ambas instalaciones, Edge y axe. Las dos auditorías npm en línea reportaron cero vulnerabilidades.
- Resend y Meta externos permanecen BLOCKED_EXTERNAL. Las pruebas usaron transporte simulado y servicios de loopback.

### 2026-12-02 — CP-014 / PASS_LOCAL

- Políticas versionadas, preparación de lanzamiento, privacidad, orígenes canónicos, SEO y fichas estáticas verificadas. [Entrega](CP014_HANDOFF.md) · [Entorno](ELECTROSHOP_ENVIRONMENT_SETUP.md) · [Aceptación](CP012_014_ACCEPTANCE_MATRIX.md)
- Pasaron check, lint, 175 Vitest, seed, build, 15 migraciones, 277 pgTAP base y 105 nuevas aserciones en cada escenario. Pasaron carreras, Edge/axe, Auth, medios simulados, auditorías npm y asesor local.
- CP-015 preparado para revisión externa. Se conserva CP-007 publicado y el checkout comercial apagado por defecto.

### 2026-12-03 — CP-012–014 / Revisión R-03–R-08 / PASS_LOCAL

- Archivado de rechazos de envío y cotización con cajas verificadas, recuperación privada por correo, seguimiento y rebuild protegidos, y huellas de políticas ligadas a checkout. Cambios en `web/src/`, `web/netlify/`, `supabase/migrations/` y `supabase/tests/database/`. [Revisión y reproducción](CP012_014_REVIEW_CORRECTIONS.md) · [Matriz](CP012_014_ACCEPTANCE_MATRIX.md)
- Pasaron `npm.cmd run check`, `lint`, `test` (180), `seed:check`, `build`, `node scripts/test-launch-build.mjs` y las auditorías npm completa y de producción. `node scripts/test-commercial-migrations.mjs --isolated-qa` verificó 16 migraciones, 441 aserciones pgTAP en limpio y 164 en actualización, además de las carreras de pago e inventario. El recorrido `node scripts/test-checkout-browser.mjs --admin --shipping --notifications --launch --corrections --no-screenshots` pasó con Auth, revocación, correo y envíos simulados y Edge/axe.
- Checkout comercial deshabilitado por defecto. Servicios alojados, programación y aprobación de operación quedan pendientes. [Preparación de CP-015](ELECTROSHOP_CP015_READINESS.md)

### 2026-12-04 — CP-015 / R-09 y R-10 / PASS_LOCAL

- Huella de origen para cotizaciones y envíos, recotización de pedidos históricos y coordinación de consultas manuales y automáticas. [Correcciones](CP015_LOGISTICS_CORRECTIONS.md) · [Matriz](CP015_ACCEPTANCE_MATRIX.md)
- Pasaron check, lint, 182 Vitest, build, 17 migraciones, 277 pgTAP base y 101 de envíos, 29 de notificaciones, 40 de privacidad y 10 de catálogo en limpio y actualización. Pasaron las carreras de pago e inventario y los recorridos Edge con proveedores simulados.
- El checkout comercial y los proveedores externos permanecen sin activar. La aceptación alojada sigue pendiente.

### 2026-12-04 — CP-015 / Carrera integrada R-10 / PASS_LOCAL

- Edge y Supabase local validaron la carrera entre el worker y la consulta administrativa en ambos órdenes, con una sola consulta por intento, espera compartida tras 429, pago conservado y eventos sin duplicados. [Matriz](CP015_ACCEPTANCE_MATRIX.md)
- Pasaron TypeScript, lint y tres pruebas Vitest del worker. El recorrido integrado usó paquetería simulada y la opción `--tracking-race`. Staging alojado permanece pendiente de acceso y autorización específica.

### 2026-12-28 — Pedidos por WhatsApp / PASS_LOCAL

- Solicitud directa del titular: acordar envío y pago por chat al completar el carrito. El checkout abre WhatsApp con el pedido escrito. Pagos, paquetería y notificaciones automáticas siguen apagados.
- Rutas: `web/src/data/whatsapp-order.ts`, `web/src/components/cart/WhatsappCheckout.tsx`, `GuestCheckout.tsx`, `CartPage.tsx`, `CartContent.tsx`, `web/src/styles/global.css`, `web/src/pages/acerca.astro`, `web/scripts/public-env.mjs` y `netlify.toml`. Sin migraciones ni dependencias nuevas.
- Pasaron `npm run check`, `lint`, `test` (188) y `build`. El smoke DEMO pasó completo con Chromium en lugar de Edge. El recorrido de WhatsApp pasó con axe a 360 y 1440 px en claro y oscuro, con `wa.me` interceptado. No se repitió pgTAP porque la base no cambió.
- Pendiente: envío real desde un teléfono, publicación autorizada, catálogo y existencias verificados y políticas aprobadas. El aviso de privacidad definitivo debe mencionar la atención por WhatsApp.

### 2026-12-29 — Registro de pedidos por chat y aviso por Telegram / PASS_LOCAL

- Solicitud directa del titular. El checkout por WhatsApp registra el pedido y avisa por Telegram. Queda apagado hasta configurar el servidor. [Activación](PEDIDOS_TELEGRAM_SETUP.md)
- Rutas: `supabase/migrations/20261229000100_chat_orders.sql`, `supabase/tests/database/chat_orders.test.sql`, `web/netlify/functions/chat-order.ts`, `web/netlify/lib/chat-order.ts`, `web/src/data/chat-order.ts`, `web/src/components/cart/WhatsappCheckout.tsx`, `web/src/data/policy-drafts.ts` y `web/src/pages/acerca.astro`.
- Pasaron `npm run check`, `lint`, `test` (196) y `build`, y el recorrido en Chromium con axe a 360 y 1440 px en claro y oscuro, con y sin registro. Las 18 migraciones y todas las suites pgTAP pasaron en PostgreSQL 16 con un esquema Auth sustituto, porque no había Docker. Telegram y la Function se probaron con respuestas simuladas.
- 2026-12-30: se combinó con la ampliación del catálogo. `check`, `lint`, `test` (212), `seed:check` y `build` PASS; 18 migraciones, seed de 420 productos y las 12 suites pgTAP PASS en el mismo entorno. Se corrigió en `catalog_rls.test.sql` un conteo que seguía en 18 (ahora 422).
- BLOCKED_EXTERNAL: migración remota, bot, variables de Netlify, mensaje real y aprobación del aviso de privacidad y del plazo de conservación.

### 2026-12-29 — Correcciones del catálogo autorizadas por el usuario / PASS_LOCAL

- **Rama:** `claude/quirky-ramanujan-2wgd0r`. Alcance: los ocho puntos de la revisión de `/catalogo`. No inicia otro checkpoint ni cambia colores o tipografías.
- **Búsqueda:** cada palabra se busca por separado en nombre, SKU, categoría y descripción. El buscador del encabezado filtra en vivo en `/catalogo` y sustituye al campo duplicado del panel; sin JavaScript conserva su envío normal.
- **Filtros:** búsqueda, categoría, disponibilidad y orden se guardan en la URL (`q`, `categoria`, `disponibles`, `orden`) y se recuperan al volver. Los aplicados aparecen como etiquetas removibles.
- **Carga y móvil:** tarjetas de espera y filtros cerrados de inicio. En las mediciones locales con Chromium, el CLS pasó de 0.47/0.30/0.19 (móvil/tablet/escritorio) a 0.02 o menos. "Filtros" y "Ordenar" comparten fila en móvil.
- **Tarjetas:** botón "Agotado" sin existencias, textos secundarios de 13 px y aviso de referencia único en el encabezado del catálogo, que también identifica las ilustraciones.
- **Ilustraciones:** 16 dibujos SVG propios, uno por ficha de referencia. No son fotografías ni documentan especificaciones.
- **Rutas:** `web/src/components/{Catalog,ProductArt,ProductCard,ProductImage}.tsx`, `web/src/components/cart/CartControls.tsx`, `web/src/data/catalog.ts`, `web/src/pages/catalogo.astro`, `web/src/styles/global.css`, pruebas y smokes.
- **Comandos:** check, lint, 187 Vitest y build PASS. Axe sin infracciones en claro y oscuro.
- **Smoke:** `npm run smoke` no se ejecutó tal cual porque el entorno no tiene Edge. Una copia temporal con Chromium pasó completa tras añadir una espera de 150 ms antes de comprobar el foco al cerrar el carrito (`shopping-smoke.mjs:71`). Sin esa espera falla también en la versión anterior a estos cambios. `admin-local-smoke.mjs` solo actualizó un selector y no se ejecutó: requiere Supabase local.
- **Pendiente:** repetir el smoke en Edge, prueba con lector de pantalla y fotografías reales autorizadas. A 320 px el logotipo se encima con el selector de tema; es previo y queda fuera de este alcance.

### 2026-12-29 — Ampliación del catálogo autorizada por el usuario / PASS_LOCAL

- **Alcance:** 64 productos de referencia nuevos (80 en total; los 16 originales no cambian), 17 tipos de producto y funciones de catálogo y carrito. Rama `claude/quirky-ramanujan-2wgd0r`.
- **Fuente:** la red del entorno bloquea `dipmecatronica.com`, así que no se extrajo nada del sitio. Se usó el análisis de `docs/grill_original.md` y la lista de categorías que muestra un buscador público. Textos, precios, existencias e ilustraciones son propios y de referencia, conforme a `PROJECT.md`.
- **Funciones:** filtros por tipo y rango de precio, favoritos guardados en el navegador (`electroshop-favorites`), vista de lista, unidades visibles cuando quedan cinco o menos, relacionados por tipo, y lista del carrito para copiar o descargar en CSV con el aviso de que no es una cotización.
- **Datos:** el tipo se resuelve por SKU en `web/src/data/catalog-extra.ts`; no hay migración. `supabase/seed.sql` se regeneró y **no se aplicó** a ninguna base. Con `PUBLIC_CATALOG_MODE=supabase`, los productos nuevos aparecen solo después de aplicar el seed.
- **Comandos:** check, lint, 193 Vitest, seed:check y build PASS. Smoke completo PASS en copia temporal con Chromium y la espera de 150 ms descrita en la entrada anterior. Axe sin infracciones en catálogo, ficha y carrito.
- **No ejecutado:** pgTAP, migraciones y smoke administrativo; requieren Docker y Supabase locales. Solo se actualizaron sus conteos de 16 a 80.

### 2026-12-29 — Segunda ampliación tras leer la tienda de referencia / PASS_LOCAL · BLOCKED_EXTERNAL para base de datos

- **Lectura del sitio:** el usuario autorizó el acceso de red. `robots.txt` permite las páginas públicas y excluye `/erp/`, `/api/` y `/privado/`, que no se consultaron. Se leyeron la portada, el sitemap (1,527 direcciones de producto), la página de guías y una ficha, solo para identificar familias y funciones. No se copiaron textos, precios, imágenes, código ni su base de datos.
- **Productos:** 340 fichas de referencia nuevas, 420 en total y 20 tipos. Siguen series normalizadas (E12, 74HC, 78xx) y modelos comunes, con SKU, textos, precios, existencias e ilustraciones propios. Rutas: `web/src/data/catalog-series.ts` y `web/src/components/product-drawings.tsx`.
- **Funciones:** `/calculadoras` (resistencia para LED y código de colores), sugerencias en el buscador y vistos recientemente con botón para borrar. El historial guarda hasta nueve SKU en `electroshop-recent`, solo en el navegador; `shopping-smoke.mjs` ahora verifica que contenga únicamente SKU.
- **Corrección:** a 320 px el selector de tema ya no tapa el logotipo.
- **Fuera de alcance:** cuentas de cliente, facturas, promociones y más vendidos requieren backend, datos reales o decisiones comerciales. El pedido por WhatsApp ya llegó desde `main`.
- **Comandos:** check, lint, 196 Vitest, seed:check y build PASS. Smoke completo PASS en copia temporal con Chromium y la espera de 150 ms ya descrita. Axe sin infracciones en las vistas nuevas.
- **No ejecutado:** pgTAP, migraciones y smoke administrativo; requieren Docker y Supabase locales. Sus conteos pasaron a 420. El seed regenerado **no se aplicó** a ninguna base.

### 2026-12-29 — Caché breve del catálogo y orden en Supabase / PASS_LOCAL

- **Caché:** `web/src/data/catalog-cache.ts` guarda el catálogo público hasta cinco minutos en `sessionStorage`, por pestaña. La usan portada, catálogo, ficha y sugerencias. Carrito y checkout consultan siempre; las existencias comerciales no se guardan. Recargar o salir del panel obliga a consultar de nuevo, y los datos guardados se validan igual que una respuesta.
- **Orden:** en modo `supabase`, primero los productos propios y después las fichas de referencia en su orden editorial; antes era por SKU.
- **Comandos:** check, lint, 198 Vitest y build PASS. Smoke completo PASS en copia temporal con Chromium y la espera de 150 ms ya descrita. Modo `supabase` comprobado en Chromium con respuestas simuladas, sin tocar la base remota.
- **No ejecutado:** smoke administrativo y pruebas de base de datos; requieren Docker y Supabase locales. `admin-local-smoke.mjs` ahora recarga antes de contar.

### 2026-12-29 — Carga del catálogo preparada, sin aplicar / PASS_LOCAL · pendiente del operador

- **Estado remoto:** lectura pública del catálogo publicado: 16 productos de referencia. Solo difieren del repositorio en sus descripciones.
- **Archivos:** `supabase/cargar_catalogo.sql` y `supabase/revertir_catalogo.sql`, generados por `web/scripts/generate-seed.mjs` y verificados con `seed:check`. A diferencia de `seed.sql`, la carga no sobrescribe productos.
- **Ensayo:** PostgreSQL 16 desechable, con las 17 migraciones y un esquema `auth` mínimo. De 16 a 420 productos, repetible, los 16 originales intactos y visibles para `anon`. La reversión conserva las filas editadas. Tarda menos de un segundo.
- **Orden recomendado:** publicar primero el PR y después cargar, porque la versión publicada no tiene los filtros ni las ilustraciones nuevas.
- **No ejecutado:** SQL remoto y pgTAP (no disponible aquí).

### 2026-12-31 — Buscador junto al título del catálogo / PASS_LOCAL

- **Cambio:** a petición del titular, en `/catalogo` el buscador pasa del encabezado al lado del título; en pantallas de menos de 700 px queda debajo. En las demás páginas sigue en el encabezado.
- **Rutas:** `web/src/components/SiteSearch.astro`, `web/src/layouts/Layout.astro`, `web/src/pages/catalogo.astro` y `web/src/styles/global.css`.
- **Comandos:** check, lint, 212 Vitest, seed:check y build PASS. Smoke completo PASS en copia temporal con Chromium y la espera de 150 ms ya descrita. Axe sin infracciones a 320, 375, 768 y 1327 px.

### 2026-12-31 — Renovación visual negro y morado / PASS_LOCAL

- **Cambio:** a petición del titular, superficies neutras (`#0e0f12` / `#15171c` en oscuro), morado reservado para CTA, foco, estado activo, contador e isotipo; rayo sin caja junto al nombre; titulares entre -0.02em y -0.035em y `tabular-nums` en cifras. La PCB conserva su dibujo y toma sus colores de variables `--pcb-*`; las ilustraciones de producto usan `--art-*`.
- **Excepciones con hexadecimal:** `theme-color` en `Layout.astro` y `favicon.svg` no pueden leer variables CSS. `web/src/data/resistors.ts` conserva los colores normalizados de las bandas.
- **Rutas:** `web/src/styles/{global,shopping,admin}.css`, `Layout.astro`, `index.astro`, `ProductArt.tsx`, `product-drawings.tsx`, `Calculators.tsx`, `catalog-series.ts` y `favicon.svg`.
- **Comandos:** check, lint, 212 Vitest, seed:check y build PASS. Smoke completo PASS en copia temporal con Chromium y la espera de 150 ms ya descrita. Axe sin infracciones en inicio, catálogo, ficha, panel del carrito y calculadoras a 375, 768 y 1327 px en ambos temas.
- **Pendiente:** la tabla de `/admin` se revisó con filas de prueba y los estilos reales, no con una sesión iniciada. `test:admin:local` no se ejecutó (requiere Supabase local).

### 2027-01-02 — Publicación de políticas desde el repositorio / PASS_LOCAL · BLOCKED_EXTERNAL para aprobarlas

- **Cambio:** los siete textos no cabían en las variables de Netlify. Ahora `BUSINESS_PROFILE_JSON` lleva solo los datos del titular y la versión aprobada; los textos se leen del repositorio. Se agregó el horario de atención opcional y se retiraron las frases que remitían a "la versión aprobada". Siguen mostrándose como borrador.
- **Rutas:** `web/src/data/business.ts`, `web/src/data/policy-drafts.ts`, `web/src/pages/[politica].astro`, `web/src/launch.test.ts` y `docs/POLITICAS_REVISION.md`.
- **Comandos:** check, lint, 213 Vitest y build PASS, más un build con datos sintéticos que publicó las siete páginas sin la leyenda de borrador.
- **Pendiente:** datos y aprobación del titular, y revisión legal de los textos.
