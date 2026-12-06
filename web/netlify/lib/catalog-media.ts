import { cloudPattern, imageTypes, maxImageBytes, maxMedia, uuid, validMetadata } from '../../src/data/commercial.ts';

type Fields = Record<string, unknown>;
type Config = { origin: string; supabaseUrl: string; publicKey: string; serverKey: string; cloud: string;
  apiKey: string; secret: string; environment: 'development' | 'staging' | 'production' };
class Rejection extends Error {
  readonly status: number;
  constructor(status: number, message: string) { super(message); this.status=status; }
}
const bad = () => new Rejection(400, 'Revisa los datos de la operación.');
const unavailable = () => new Rejection(503, 'El servicio de fotografías no está disponible.');
const object = (value: unknown): Fields => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw bad();
  return value as Fields;
};
function id(value: unknown): string {
  if (typeof value !== 'string' || !uuid.test(value) || value !== value.toLowerCase()) throw bad();
  return value;
}
function alt(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || [...value.trim()].length > 180) throw bad();
  return value.trim();
}
export function readMediaConfig(env: Record<string, string | undefined>): Config | undefined {
  const { MEDIA_APP_ORIGIN: origin, MEDIA_SUPABASE_URL: supabaseUrl, MEDIA_SUPABASE_PUBLISHABLE_KEY: publicKey,
    MEDIA_SUPABASE_SERVER_KEY: serverKey, CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: apiKey,
    CLOUDINARY_API_SECRET: secret, CLOUDINARY_MEDIA_ENV: environment } = env;
  if (!origin || !supabaseUrl || !publicKey || !serverKey || !cloud || !apiKey || !secret
    || !/^[a-zA-Z0-9_-]+$/.test(apiKey) || !/^[!-~]+$/.test(secret)
    || !cloudPattern.test(cloud) || !/^sb_publishable_[a-zA-Z0-9_-]+$/.test(publicKey)
    || !/^(?:sb_secret_[a-zA-Z0-9_-]+|eyJ[a-zA-Z0-9_.-]+)$/.test(serverKey)
    || (environment !== 'development' && environment !== 'staging' && environment !== 'production')) return;
  try {
    for (const input of [origin, supabaseUrl]) {
      const url = new URL(input);
      const loopback = ['127.0.0.1','localhost','[::1]'].includes(url.hostname);
      if (url.origin !== input || (url.protocol !== 'https:' && !(environment === 'development' && loopback && url.protocol === 'http:'))) return;
    }
  } catch { return; }
  return { origin, supabaseUrl, publicKey, serverKey, cloud, apiKey, secret, environment };
}

async function boundedBody(request: Request, limit: number): Promise<ArrayBuffer> {
  if (!request.body || Number(request.headers.get('content-length')) > limit) throw new Rejection(413, 'El archivo excede el límite permitido.');
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > limit) { await reader.cancel(); throw new Rejection(413, 'El archivo excede el límite permitido.'); }
    chunks.push(value);
  }
  if (length === 0) throw bad();
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return bytes.buffer;
}

export function detectImage(input: ArrayBuffer): 'jpg' | 'png' | 'webp' | undefined {
  const bytes = new Uint8Array(input);
  const matches = (at: number, signature: number[]) => signature.every((byte, index) => bytes[at + index] === byte);
  if (matches(0, [255,216,255])) return 'jpg';
  if (matches(0, [137,80,78,71,13,10,26,10])) return 'png';
  if (matches(0, [82,73,70,70]) && matches(8, [87,69,66,80])) return 'webp';
}

export async function signCloudinary(values: Record<string, string>, secret: string) {
  const canonical = Object.keys(values).sort().map(key => `${key}=${values[key]}`).join('&');
  const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical+secret));
  return [...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
}

export function createMediaHandler(config: Config | undefined, request: typeof fetch = globalThis.fetch, now = Date.now) {
  const json = (body: unknown, status: number) => Response.json(body, { status, headers: {
    'cache-control':'no-store', 'x-content-type-options':'nosniff', vary:'Origin',
  } });
  return async (incoming: Request): Promise<Response> => {
    try {
      if (incoming.method !== 'POST') return new Response(null,{ status:405, headers:{ allow:'POST' } });
      if (!config) throw unavailable();
      if (incoming.headers.get('origin') !== config.origin) throw new Rejection(403, 'Origen no autorizado.');
      const auth = incoming.headers.get('authorization') ?? '';
      if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth) || auth.length > 8192) throw new Rejection(401, 'La sesión no está disponible.');
      const outgoing = (url: string, init: RequestInit) => request(url, {...init, signal:AbortSignal.timeout(15000), redirect:'error'});
      const userHeaders = { apikey: config.publicKey, authorization:auth };
      const verifiedUser = async () => {
        const user = await outgoing(config.supabaseUrl+'/auth/v1/user',{ headers:userHeaders });
        if (user.status === 401 || user.status === 403) throw new Rejection(401, 'La sesión expiró o no es válida.');
        if (!user.ok) throw unavailable();
        const identity = id(object(await user.json()).id);
        const membership = await outgoing(config.supabaseUrl+'/rest/v1/rpc/current_user_is_admin',{ method:'POST',
          headers:{...userHeaders,'content-type':'application/json'}, body:'{}' });
        if (membership.status === 401) throw new Rejection(401, 'La sesión expiró.');
        if (!membership.ok) throw unavailable();
        if (await membership.json() !== true) throw new Rejection(403, 'El permiso de administración no está activo.');
        return identity;
      };
      const actor = await verifiedUser();
      const input = new URL(incoming.url).searchParams;
      const product = id(input.get('product'));
      const action = input.get('action');
      const transition = async (step:string, fields:Fields = {}) => {
        const serverHeaders: Record<string,string> = { apikey:config.serverKey, 'content-type':'application/json' };
        if (config.serverKey.startsWith('eyJ')) serverHeaders.authorization = 'Bearer ' + config.serverKey;
        const response = await outgoing(config.supabaseUrl+'/rest/v1/rpc/catalog_media_transition',{ method:'POST', headers:serverHeaders,
          body:JSON.stringify({p_actor:actor,p_product:product,p_action:step,p_args:fields}) });
        if (response.ok) return object(await response.json());
        const code = await response.json().then(data => data.code).catch(() => '');
        if (code === '42501') throw new Rejection(403, 'El permiso dejó de estar disponible.');
        if (code === 'P0002') throw new Rejection(404, 'El producto o la operación ya no está disponible.');
        if (['23505','23514'].includes(code)) throw new Rejection(409, 'La galería cambió, alcanzó su límite o tiene una carga pendiente. Actualiza e inténtalo de nuevo.');
        throw unavailable();
      };
      const namespace = `electroshop/${config.environment}/${product}/`;
      const cloudBase = `https://api.cloudinary.com/v1_1/${config.cloud}`;
      const signed = async (operation: 'upload' | 'destroy', fields: Record<string,string>, file?: Blob) => {
        const params = {...fields, timestamp: String(Math.floor(now()/1000))};
        const body = new FormData();
        for (const [name,value] of Object.entries(params)) body.set(name,value);
        body.set('api_key',config.apiKey);
        body.set('signature',await signCloudinary(params,config.secret));
        if (file) body.set('file',file,'photo.'+imageTypes[file.type as keyof typeof imageTypes]);
        const response = await outgoing(cloudBase+'/image/'+operation,{method:'POST',body});
        if (!response.ok) throw unavailable();
        return object(await response.json());
      };
      const cleanup = async (mediaId:string) => {
        const pending = await transition('recover',{id:mediaId});
        if (pending.public_id !== namespace+mediaId || pending.cloud_name !== config.cloud) throw unavailable();
        const result = await signed('destroy',{public_id:namespace+mediaId, invalidate:'true',type:'upload'});
        if (result.result !== 'ok' && result.result !== 'not found') throw unavailable();
        await transition('cleaned',{id:mediaId});
      };
      if (action === 'list') return json(await transition('list'),200);
      if (action === 'upload') {
        const mediaId = id(input.get('id'));
        const replaces = input.has('replaces') ? id(input.get('replaces')) : undefined;
        const mime = incoming.headers.get('content-type') ?? '';
        if (!Object.hasOwn(imageTypes,mime)) throw new Rejection(415, 'Usa JPEG, PNG o WebP.');
        let description: string;
        try { description = alt(decodeURIComponent(incoming.headers.get('x-photo-alt') ?? '')); } catch { throw bad(); }
        const bytes = await boundedBody(incoming,maxImageBytes);
        const format = detectImage(bytes);
        if (!format || format !== imageTypes[mime as keyof typeof imageTypes]) throw new Rejection(415,'El contenido del archivo no coincide con su formato.');
        const publicId = namespace+mediaId;
        await transition('reserve',{id:mediaId, public_id:publicId, cloud_name:config.cloud, alt_text:description,replaces});
        const uploaded = await signed('upload',{ public_id:publicId, overwrite:'false', type:'upload', allowed_formats:format },new Blob([bytes],{type:mime}));
        if (uploaded.public_id !== publicId || uploaded.type !== 'upload' || !validMetadata(uploaded) || uploaded.format !== format || uploaded.bytes !== bytes.byteLength) {
          throw new Rejection(422,'El proveedor devolvió metadatos no válidos. Recupera la operación pendiente.');
        }
        // Read back the asset from the authenticated provider before making the association public.
        const lookup = await outgoing(cloudBase+'/resources/image/upload/'+encodeURIComponent(publicId),{
          headers:{authorization:'Basic '+btoa(config.apiKey+':'+config.secret)},
        });
        if (!lookup.ok) throw unavailable();
        const asset = object(await lookup.json());
        if (asset.public_id !== publicId || asset.type !== 'upload' || !validMetadata(asset)
          || !['asset_id','version','format','width','height','bytes'].every(field => asset[field] === uploaded[field])) {
          throw new Rejection(422,'No se pudo verificar la fotografía. Recupera la operación pendiente.');
        }
        if (await verifiedUser() !== actor) throw new Rejection(401,'La sesión cambió durante la carga.');
        await transition('attach',{...asset,id:mediaId});
        if (replaces) {
          try { await cleanup(replaces); } catch { return json({cleanupPending:true},202); }
        }
        return json({ok:true},201);
      }
      if (action === 'recover' || action === 'remove') {
        const mediaId = id(input.get('id'));
        if (action === 'remove') {
          await transition('remove',{id:mediaId});
          try { await cleanup(mediaId); } catch { return json({cleanupPending:true},202); }
        } else await cleanup(mediaId);
        return json({ok:true},200);
      }
      if (action === 'edit' || action === 'order') {
        let fields: Fields;
        const bytes = await boundedBody(incoming,4096);
        try { fields = object(JSON.parse(new TextDecoder().decode(bytes))); } catch { throw bad(); }
        if (action === 'edit') await transition('edit',{id:id(input.get('id')),alt_text:alt(fields.alt_text)});
        else {
          if (!Array.isArray(fields.ids) || fields.ids.length > maxMedia) throw bad();
          const ids = fields.ids.map(id);
          if (new Set(ids).size !== ids.length) throw bad();
          await transition('order',{ids});
        }
        return json({ok:true},200);
      }
      throw bad();
    } catch (error) {
      const failure = error instanceof Rejection ? error : unavailable();
      return json({error:failure.message},failure.status);
    }
  };
}
