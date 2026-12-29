import type { PolicyDocument, PolicyName } from './business';

const page = (...sections: [string, string][]): PolicyDocument => ({ version: 'borrador-1', sections: sections.map(([heading, paragraph]) => ({ heading, paragraphs: [paragraph] })) });
export const drafts: Record<PolicyName, PolicyDocument> = {
  privacidad: page(
    ['Datos del pedido', 'Para operar una compra se prevé tratar el nombre, correo, teléfono y, para entregas a domicilio, la dirección. La plataforma de pago verifica el resultado de la transacción y Electro Shop conserva la referencia y el estado de la operación.'],
    ['Finalidades y proveedores', 'Se prevé usar los datos para verificar el pago, tramitar el pedido, asignar inventario, entregar el paquete, dar seguimiento y atender aclaraciones. En los pedidos por chat se guardan nombre, teléfono, código postal y ciudad, y el aviso interno se envía al titular por Telegram. La conversación continúa en WhatsApp. Identifica en la versión aprobada los proveedores, transferencias y finalidades adicionales aplicables.'],
    ['Derechos ARCO y revocación', 'La versión final indicará el responsable, su domicilio, el contacto para ejercer acceso, rectificación, cancelación u oposición y el procedimiento para acreditar la solicitud. También deberá indicar cómo se notifican los cambios al aviso.'],
    ['Conservación y seguridad', 'El operador debe confirmar los plazos por finalidad y las obligaciones de conservación. Las actualizaciones por WhatsApp requieren una opción separada por pedido. El proyecto no incluye publicidad dirigida.']),
  terminos: page(
    ['Información antes del pago', 'La revisión del pedido presenta los productos, sus cantidades, el importe en pesos mexicanos, la entrega y el total. Una cotización tiene vigencia limitada y el cliente revisa el importe antes de preparar el pago.'],
    ['Confirmación y seguimiento', 'El pedido queda asociado a un enlace privado. El estado de pago se confirma con el proveedor. El responsable comercial definirá la identidad del vendedor, los medios de contacto, las condiciones de contratación y el procedimiento de aclaración.'],
    ['Condiciones pendientes', 'La versión final deberá incluir las reglas de facturación, disponibilidad, medios de pago, entrega y el ejercicio de derechos del consumidor según la operación aprobada.']),
  envios: page(
    ['Modalidades de entrega', 'La compra mostrará las opciones disponibles para el pedido. Paquetería depende de cobertura, domicilio y medidas verificadas. La recolección se confirma después de la preparación, según las condiciones que se aprueben.'],
    ['Costos y plazos', 'El checkout informa el costo antes de solicitar el pago. Los plazos que devuelve una paquetería se presentan como estimados. El operador debe confirmar cobertura, horarios, excepciones y el procedimiento cuando una entrega no se complete.']),
  devoluciones: page(
    ['Solicitud y revisión', 'Conserva la referencia del pedido y la evidencia de compra. La versión aprobada indicará a dónde dirigir una solicitud, qué documentación se necesita y cómo se informa su resolución.'],
    ['Condiciones pendientes', 'El operador debe revisar las condiciones por tipo de producto, costos de devolución, plazos aplicables y derechos por producto defectuoso o distinto al solicitado.']),
  cancelaciones: page(
    ['Estado del pedido', 'Una solicitud de cancelación o reembolso se revisa según el estado del pago y de la entrega. La confirmación de un reembolso requiere una verificación con el proveedor de pago.'],
    ['Procedimiento pendiente', 'La versión final deberá informar cómo solicitar la cancelación, las condiciones de aplicación, los tiempos autorizados y el canal para aclarar un reembolso.']),
  garantias: page(
    ['Productos y cobertura', 'La cobertura se definirá por producto con la evidencia del fabricante, importador o responsable autorizado. Debe quedar disponible antes de la compra cuando corresponda.'],
    ['Solicitud de garantía', 'La versión aprobada indicará el responsable, los requisitos, la vigencia aplicable, los lugares y las opciones de atención en cumplimiento de las disposiciones vigentes.']),
  contacto: page(
    ['Atención a pedidos', 'Ten a la mano la referencia del pedido para consultas sobre pago, entrega, devoluciones o garantías. Resguarda el enlace privado y comparte solo la información necesaria con el canal de atención verificado.'],
    ['Canales pendientes de confirmación', 'El operador debe confirmar el domicilio comercial, los medios y horarios de atención, y el contacto específico para solicitudes de privacidad.']),
};
