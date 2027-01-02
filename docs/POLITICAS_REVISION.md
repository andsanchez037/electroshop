# Políticas y aviso de privacidad · revisión del titular

**Estado:** versión `2027-01-02`, sin aprobar. Textos en `web/src/data/policy-drafts.ts`. El sitio los muestra con la leyenda "Borrador pendiente de aprobación".

> No se cotejaron con el texto oficial. `www.diputados.gob.mx` y `dof.gob.mx` están bloqueados en el entorno donde se redactaron; la investigación usó extractos de búsqueda de copias de la ley, prensa y despachos. Esto no sustituye una asesoría legal.

## Datos que faltan
- Nombre completo o razón social y RFC.
- Domicilio en México (lo piden la ley de datos y la de consumidor; un correo no lo sustituye).
- Correo de atención y correo de privacidad (puede ser el mismo).
- Horario de atención.

## Compromisos por aprobar
| Tema | Lo que promete el borrador | Origen |
|---|---|---|
| Cancelación | 5 días hábiles desde que se recibe | LFPC 56; su aplicación a ventas por WhatsApp con envío es interpretación prudente |
| Envío si el cliente se arrepiente | Lo paga el cliente | LFPC 56 |
| Envío si hay error o defecto | Lo paga la tienda | Decisión comercial |
| Garantía | 90 días en todos los productos | LFPC 77 fija ese mínimo cuando se ofrece garantía; extenderla a todos es decisión comercial |
| Envío por garantía | Lo paga la tienda | Decisión comercial; LFPC 79 cubre gastos necesarios en ciertos casos |
| Reclamación por producto distinto o defectuoso | 2 meses para reclamar, 15 días para responder | LFPC 92 y 93 |
| Reembolso | Máximo 10 días hábiles | Decisión comercial |
| Conservación de chats y domicilios | 12 meses; hay que borrarlos a mano | Decisión operativa |
| Solicitudes ARCO | 20 días hábiles para responder y 15 para cumplir | LFPDPPP 31, por confirmar en el texto oficial |
| Publicidad | No se envía | Decisión comercial |
| Recolección | En Mazatlán, en lugar público acordado | Decisión operativa |

## Por confirmar en el texto oficial o con asesoría
1. LFPDPPP (DOF 20-03-2025, última reforma localizada 14-11-2025): contenido del aviso (art. 15), aviso simplificado (16), plazos ARCO (31) y transferencias (35 y 36). Las fuentes difieren sobre si el aviso debe informar transferencias; el borrador las informa.
2. LFPC: 7, 7 BIS, 42, 51, 56, 76 BIS, 76 BIS 1, 77 a 84, 90 y 92 a 93.
3. Reforma al 76 BIS sobre precio total desde el inicio: aprobada por Diputados el 8-12-2026 y pendiente en el Senado según prensa.
4. Teléfonos de Profeco, tomados de notas de prensa.
5. Que el precio total incluya IVA según el régimen fiscal del titular.
6. Normas aplicables a fuentes y multímetros (NOM-001-SCFI, NOM-024-SCFI y otras). No publicar "cumple NOM" sin certificado.
7. Política de WhatsApp Business: una copia consultada prohíbe compartir o pedir números completos de tarjeta, cuentas financieras e identificaciones. Revisar cómo compartir la cuenta para transferencias.

## Para publicar la versión aprobada
- En Netlify, el titular define `BUSINESS_POLICIES_APPROVED=true` y `BUSINESS_PROFILE_JSON` solo con sus datos. Los textos se leen del repositorio porque exceden el límite aproximado de 4 KB de las variables:

```json
{"legalName":"NOMBRE COMPLETO","rfc":"RFC","address":"DOMICILIO COMPLETO","supportEmail":"CORREO","privacyEmail":"CORREO","supportPhone":"+526692455483","supportHours":"HORARIO","policyVersion":"2027-01-02"}
```

- `policyVersion` debe coincidir con `policyTextVersion` en `policy-drafts.ts`. Al cambiar un texto hay que cambiar esa versión; mientras el titular no apruebe la nueva, vuelve la leyenda de borrador.
- `supportHours` es opcional. Nombre, RFC, domicilio, correo y teléfono quedan públicos en el sitio.
- El aviso ya describe el registro en Supabase y los avisos por Telegram, que solo operan cuando el formulario pide teléfono. El borrado a los 12 meses es manual en WhatsApp, en Telegram y en la tabla `electroshop_private.chat_orders`.
- Al activar cobro en línea, Skydropx o correos, actualizar los textos y su versión.

## Fuentes consultadas mediante búsqueda
- LFPDPPP: https://www.diputados.gob.mx/LeyesBiblio/pdf/LFPDPPP.pdf · https://dgesui.ses.sep.gob.mx/sites/default/files/2026-01/LFPDPPP.pdf
- LFPC: https://www.diputados.gob.mx/LeyesBiblio/pdf/LFPC.pdf · https://mley.mx/LFPC/articulo/56/ · https://mley.mx/LFPC/articulo/77/ · https://mley.mx/LFPC/articulo/79/ · https://mley.mx/LFPC/articulo/92/
- Comercio electrónico: https://leyes-mx.com/ley_federal_de_proteccion_al_consumidor/76%20BIS%201.htm · https://platiica.economia.gob.mx/normalizacion/nmx-coe-001-scfi-2018/
- Entrega y riesgo (Código de Comercio 377 y 378): https://mexico.justia.com/federales/codigos/codigo-de-comercio/libro-segundo/titulo-sexto/capitulo-i/
- WhatsApp Business: https://business.whatsapp.com/policy · https://whatsappbusiness.com/policy/
- Prácticas del giro (sin copiar textos): Steren, 330ohms, UNIT Electronics, Geek Factory, Sandorobotics, AG Electrónica.
