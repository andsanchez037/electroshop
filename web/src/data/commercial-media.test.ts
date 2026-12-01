// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createMediaHandler, detectImage, readMediaConfig, signCloudinary } from '../../netlify/lib/catalog-media.ts';
import { deliveryAsset, maxImageBytes, parseMedia, parseSpecifications } from './commercial';

const product='a3333333-3333-4333-8333-333333333333';
const photo='a5555555-5555-4555-8555-555555555555';
const old='a6666666-6666-4666-8666-666666666666';
const owner='a1111111-1111-4111-8111-111111111111';
const origin='http://localhost:8888';
const prefix='electroshop/development/'+product+'/';
const bytes=new Uint8Array([137,80,78,71,13,10,26,10,1,2]);
const config=readMediaConfig({
  MEDIA_APP_ORIGIN:origin, MEDIA_SUPABASE_URL:'http://127.0.0.1:54321', MEDIA_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture',
  MEDIA_SUPABASE_SERVER_KEY:'sb_secret_fixture', CLOUDINARY_CLOUD_NAME:'fixture', CLOUDINARY_API_KEY:'fixture',
  CLOUDINARY_API_SECRET:'fixture', CLOUDINARY_MEDIA_ENV:'development',
});
const meta={ public_id:prefix+photo, asset_id:'fixture_asset_01', resource_type:'image', type:'upload',
  version:42, format:'png', width:80, height:80, bytes:bytes.byteLength };

function fixture(options:{member?:boolean; expired?:boolean; revoked?:boolean; asset?:object; reserveError?:string; destroyFails?:boolean}={}) {
  const events:string[]=[];
  let probes=0;
  let form:FormData | undefined;
  const fetcher:typeof fetch=async(input,init)=>{
    const url=new URL(String(input));
    if (url.pathname.endsWith('/auth/v1/user')) return options.expired ? Response.json({}, {status:401}) : Response.json({id:owner});
    if (url.pathname.endsWith('/current_user_is_admin')) return Response.json(options.member!==false && !(options.revoked && ++probes>1));
    if (url.pathname.endsWith('/catalog_media_transition')) {
      const body=JSON.parse(String(init?.body));
      expect(body.p_actor).toBe(owner);
      expect(body.p_product).toBe(product);
      events.push(body.p_action);
      if (body.p_action==='reserve' && options.reserveError) return Response.json({code:options.reserveError},{status:400});
      if (body.p_action==='recover') return Response.json({public_id:prefix+body.p_args.id,cloud_name:'fixture'});
      return Response.json({});
    }
    if (url.pathname.endsWith('/image/upload')) {
      events.push('provider-upload');
      form=init?.body as FormData;
      return Response.json({...meta,...options.asset});
    }
    if (url.pathname.includes('/resources/')) { events.push('provider-verify'); return Response.json(meta); }
    if (url.pathname.endsWith('/image/destroy')) {
      events.push('provider-destroy');
      return options.destroyFails?Response.json({}, {status:503}):Response.json({result:'ok'});
    }
    throw new Error('Unexpected outbound destination');
  };
  return {handler:createMediaHandler(config,fetcher,()=>1000),events,form:()=>form};
}

function request(action='upload',options:{mime?:string; body?:BodyInit; origin?:string; extra?:string; length?:number}={}) {
  return new Request(origin+'/.netlify/functions/catalog-media?product='+product+'&action='+action
    +(options.extra??'&id='+photo),{method:'POST',headers:{origin:options.origin??origin,authorization:'Bearer local.jwt.fixture',
      'content-type':options.mime??'image/png','x-photo-alt':'Vista%20frontal',...(options.length?{'content-length':String(options.length)}:{})},
    body:options.body??bytes});
}

describe('Función de medios con proveedor simulado',()=>{
  it('firma, verifica el asset y confirma la asociación',async()=>{
    const f=fixture();
    expect((await f.handler(request())).status).toBe(201);
    expect(f.events).toEqual(['reserve','provider-upload','provider-verify','attach']);
    expect(f.form()?.get('public_id')).toBe(prefix+photo);
    expect(f.form()?.get('overwrite')).toBe('false');
    expect(f.form()?.get('signature')).toBe(await signCloudinary({
      public_id:prefix+photo, overwrite:'false', type:'upload', allowed_formats:'png', timestamp:'1',
    },'fixture'));
  });
  it('valida los bytes, MIME y límite antes de reservar',async()=>{
    const f=fixture();
    expect((await f.handler(request('upload',{mime:'image/svg+xml'}))).status).toBe(415);
    expect((await f.handler(request('upload',{body:'not an image'}))).status).toBe(415);
    expect((await f.handler(request('upload',{length:maxImageBytes+1}))).status).toBe(413);
    expect(detectImage(new Uint8Array([255,216,255]).buffer)).toBe('jpg');
    expect(f.events).toEqual([]);
  });
  it('rechaza orígenes externos, sesión expirada y escrituras de quien no es admin',async()=>{
    const f=fixture({member:false});
    expect((await f.handler(request('upload',{origin:'https://untrusted.example'}))).status).toBe(403);
    expect((await f.handler(request('upload'))).status).toBe(403);
    expect((await f.handler(request('remove'))).status).toBe(403);
    expect((await fixture({expired:true}).handler(request())).status).toBe(401);
    expect(f.events).toEqual([]);
  });
  it('rechaza reserva repetida y asociación en un producto inexistente',async()=>{
    const repeated=fixture({reserveError:'23505'});
    expect((await repeated.handler(request())).status).toBe(409);
    expect(repeated.events).toEqual(['reserve']);
    expect((await fixture({reserveError:'P0002'}).handler(request())).status).toBe(404);
  });
  it('no publica metadata inválida ni una asociación después de revocación',async()=>{
    const bad=fixture({asset:{width:6001}});
    expect((await bad.handler(request())).status).toBe(422);
    expect(bad.events).toEqual(['reserve','provider-upload']);
    const revoked=fixture({revoked:true});
    expect((await revoked.handler(request())).status).toBe(403);
    expect(revoked.events).toEqual(['reserve','provider-upload','provider-verify']);
  });
  it('reemplaza antes de destruir y deja recuperable si falla la limpieza',async()=>{
    const f=fixture({destroyFails:true});
    expect((await f.handler(request('upload',{extra:'&id='+photo+'&replaces='+old}))).status).toBe(202);
    expect(f.events).toEqual(['reserve','provider-upload','provider-verify','attach','recover','provider-destroy']);
    const recovery=fixture();
    expect((await recovery.handler(request('recover',{extra:'&id='+old}))).status).toBe(200);
    expect(recovery.events).toEqual(['recover','provider-destroy','cleaned']);
  });
  it('rechaza IDs de orden duplicados y delega la portada a la primera posición',async()=>{
    const f=fixture();
    expect((await f.handler(request('order',{body:JSON.stringify({ids:[old,old]})}))).status).toBe(400);
    expect((await f.handler(request('order',{body:JSON.stringify({ids:[old,photo]})}))).status).toBe(200);
    expect(f.events).toEqual(['order']);
  });
});
it('normaliza identificadores visibles de especificaciones sin admitir duplicados',()=>{
  expect(parseSpecifications([{label:' Medida ',value:' 2 mm '}])).toEqual([{label:'Medida',value:'2 mm'}]);
  expect(()=>parseSpecifications([{label:'Medida',value:'1'},{label:'medida',value:'2'}])).toThrow(/únicos/);
});
it('sirve solo tamaños predeterminados y describe el ancho real en una foto pequeña',()=>{
  const [media] = parseMedia([{...meta,id:photo,position:0,cloud_name:'fixture',alt_text:'Imagen local'}]);
  const asset = deliveryAsset(media!);
  expect(asset.srcSet).toMatch(/w_240,f_auto,q_auto.* 80w$/);
  expect(asset.enlarged).toContain('/c_limit,w_1440,');
  expect(asset.src).toMatch(/^https:\/\/res\.cloudinary\.com\//);
});
