# AGENTS.md — Electro Shop / guía persistente para Codex

## Contexto y fuentes
Electro Shop es un comercio especializado en electrónica en preparación. El MVP académico hasta CP-006 queda como historial. Lee `PROJECT.md`, `docs/ESTADO.md` y el checkpoint de la tarea vigente antes de modificar archivos. `REQUISITOS_EXTERNOS.md` separa las tareas del operador. `docs/grill_original.md`, el HTML CP-001 y el PROJECT histórico son antecedentes.

## Tu papel
Eres el implementador: escribes, pruebas, documentas y corriges código. ChatGPT es el orquestador externo que revisa cambios. Trabaja **solo el checkpoint autorizado** por el prompt. No avances a otra fase de forma autónoma. Si un servicio externo/credencial falta, deja el código preparado y registra `BLOCKED_EXTERNAL`, no inventes resultados.

## Reglas técnicas
- Arquitectura actual: `web/` Astro estático + islas React + TypeScript estricto + Tailwind compilado, con Supabase PostgreSQL/Auth/RLS y Netlify. CP-008 acota Netlify Functions a las fotografías del catálogo. Los flujos transaccionales corresponden a fases posteriores autorizadas.
- Mantener identidad original, textos en español de México y diseño claro con los tokens de `web/src/styles/global.css`. Usar únicamente recursos originales o autorizados.
- Responsive desde móvil, HTML semántico, teclado, contraste, formularios accesibles, estados loading/empty/error y componentes reutilizables.
- Nada de login falso, roles cliente-editables, `alert()` como flujo principal, `innerHTML` de datos no confiables ni checkout real.
- Migraciones versionadas, pruebas y documentación actualizada. El navegador usa solamente la publishable key, protegida por RLS. Nunca exponer service-role/secret keys, contraseñas ni tokens en archivos, código, cliente, logs o salida.
- No ejecutar despliegues, adquirir dominios, activar facturación ni tocar servicios externos sin instrucción explícita del usuario.
- Preservar los datos y existencias de referencia. Identificar las ilustraciones y mantener el aviso de simulación en checkout. Habilitar compras reales solo tras implementar y aprobar infraestructura, seguridad y políticas comerciales. Publicar especificaciones, imágenes y condiciones comerciales únicamente con evidencia autorizada.
- Usar tokens semánticos para claro, oscuro y sistema. Las Functions validan la identidad y la membresía antes de administrar medios. Dejar las credenciales de Cloudinary y de Supabase servidor fuera de `PUBLIC_*` y del build del navegador.

## Definition of Done de cada checkpoint
1. Cumpliste exactamente sus criterios de aceptación.
2. Ejecutaste check/lint/test/build del `web/` cuando existan y anotaste resultado auténtico (PASS/FAIL/BLOCKED).
3. Explicaste cambios, problemas y cómo probarlos en el README.
4. Actualizaste `docs/ESTADO.md` con el CP, rutas afectadas, comandos y bloqueos.
5. No empezaste el siguiente CP. Entregaste reporte concreto para que el orquestador revise.
