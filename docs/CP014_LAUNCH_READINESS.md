# CP-014 · Preparación para lanzamiento

El módulo Lanzamiento consulta configuración del servidor y datos actuales en PostgreSQL. Las revisiones de catálogo cuentan fichas activas verificadas, precios positivos, inventario físico registrado y fotos asociadas. Las filas de proveedores reflejan configuración reconocida. Los indicadores de pruebas locales proceden de operaciones sintéticas guardadas y los de verificación externa requieren evidencia vigente en `electroshop_private.launch_verifications`.

| Control | Evidencia requerida para aceptación externa |
| --- | --- |
| Catálogo, precios, existencias y fotos | Inventario comprobado, especificaciones y medios autorizados, revisión de importes y cobertura de fichas comerciales |
| Mercado Pago | Vendedor y proyecto asignados, prueba alojada de aprobación y reversión, retorno, conciliación y webhook firmados y verificados |
| Skydropx, entrega manual y recolección | Validación de origen, paquete, Carta Porte, tarifa, etiqueta, conciliación, excepciones y rastreo en sandbox autorizado |
| Resend y Meta | Dominio, remitente, firmas, entregabilidad de prueba, control de duplicados y plantillas transaccionales aprobadas cuando aplique |
| Identidad, soporte, privacidad y términos | Configuración verificada, versiones publicables, revisión legal y fiscal y procedimiento de contacto y ARCO |
| Origen y operación | Origen único TLS, redirecciones, backups restaurables, alertas, retención y responsable operativo definidos |

El panel conserva separados los estados de configuración, prueba local y evidencia externa. No entrega secretos ni cambia las banderas de operación. La base registra una referencia documental y vencimiento para cada verificación externa aprobada. [Acciones previas al siguiente checkpoint](ELECTROSHOP_CP015_READINESS.md)
