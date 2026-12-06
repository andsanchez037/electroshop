export const trackingPage = '/pedido/';
export const paymentReturnPage = '/pedido/retorno/';
export const orderReferencePattern = /^ES-[A-F0-9]{16}$/;
export const preferenceIdPattern = /^[A-Za-z0-9_-]{1,150}$/;
export const paymentReturnPath = (reference: string) => paymentReturnPage + '?orden=' + encodeURIComponent(reference);
