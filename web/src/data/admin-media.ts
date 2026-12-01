import type { CatalogMedia } from './commercial';

export interface MediaState { media: CatalogMedia[]; operations: { id: string; kind: 'upload' | 'cleanup'; recoverable: boolean }[] }
export type MediaAction =
  | { action: 'list' }
  | { action: 'upload'; id: string; file: File; alt: string; replaces?: string; progress: (percent: number) => void }
  | { action: 'edit'; id: string; alt: string }
  | { action: 'remove' | 'recover'; id: string }
  | { action: 'order'; ids: string[] };

export async function requestMedia(product: string, operation: MediaAction, access: string, signal?: AbortSignal): Promise<unknown> {
  const endpoint = new URL('/.netlify/functions/catalog-media', window.location.origin);
  endpoint.searchParams.set('product',product);
  endpoint.searchParams.set('action',operation.action);
  if ('id' in operation) endpoint.searchParams.set('id',operation.id);
  if (operation.action !== 'upload') {
    const body = operation.action === 'order' ? { ids:operation.ids }
      : operation.action === 'edit' ? { alt_text:operation.alt } : undefined;
    return await mediaResponse(await fetch(endpoint,{method:'POST',credentials:'omit',redirect:'error',cache:'no-store',
      headers:{Authorization:'Bearer '+access,'Content-Type':'application/json'},body:body && JSON.stringify(body),
      signal:signal ? AbortSignal.any([signal,AbortSignal.timeout(30000)]) : AbortSignal.timeout(30000)}));
  }
  if (operation.replaces) endpoint.searchParams.set('replaces',operation.replaces);
  if (signal?.aborted) throw new DOMException('Carga cancelada.','AbortError');
  return new Promise((resolve,reject) => {
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    signal?.addEventListener('abort',abort,{once:true});
    xhr.open('POST',endpoint);
    xhr.timeout=59000;
    xhr.setRequestHeader('Authorization','Bearer '+access);
    xhr.setRequestHeader('Content-Type',operation.file.type);
    xhr.setRequestHeader('X-Photo-Alt',encodeURIComponent(operation.alt));
    xhr.upload.onprogress=event => { if (event.lengthComputable) operation.progress(Math.round(event.loaded/event.total*100)); };
    xhr.onload=() => { void mediaResponse({status:xhr.status,ok:xhr.status>=200&&xhr.status<300,json:async ()=>JSON.parse(xhr.responseText)}).then(resolve,reject); };
    xhr.ontimeout=xhr.onerror=()=>reject(new Error('Se interrumpió la carga. Actualiza para revisar operaciones pendientes.'));
    xhr.onabort=()=>reject(new DOMException('Carga cancelada.','AbortError'));
    xhr.onloadend=()=>signal?.removeEventListener('abort',abort);
    xhr.send(operation.file);
  });
}

async function mediaResponse(response: Pick<Response,'status'|'ok'|'json'>) {
  const content = await response.json().catch(()=>null);
  if (!response.ok || !content) {
    const message = typeof content?.error === 'string' ? content.error : 'El servicio de fotografías no está disponible.';
    throw new Error(message);
  }
  return content as unknown;
}
