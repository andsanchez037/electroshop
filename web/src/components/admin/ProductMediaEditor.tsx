import { useCallback, useEffect, useRef, useState } from 'react';
import type { AdminGateway } from '../../data/admin-source';
import type { MediaState } from '../../data/admin-media';
import { deliveryAsset, imageTypes, maxImageBytes, maxMedia, parseMedia, uuid } from '../../data/commercial';

type Draft = { id:string; file:File; text:string };
function Preview({file}:{file:File}) {
  const [url,setUrl]=useState('');
  useEffect(()=>{const source=URL.createObjectURL(file);setUrl(source);return ()=>URL.revokeObjectURL(source);},[file]);
  return url ? <img src={url} alt="" width="80" height="80" /> : null;
}
function stateFrom(input:unknown): MediaState {
  if (!input || typeof input!=='object') throw new Error('No pudimos consultar la galería.');
  const state=input as Partial<MediaState>;
  if (!Array.isArray(state.operations) || state.operations.some(op=>!op || typeof op.id!=='string' || !uuid.test(op.id)
    || !['upload','cleanup'].includes(op.kind) || typeof op.recoverable!=='boolean')) throw new Error('No pudimos consultar las operaciones.');
  return {media:parseMedia(state.media),operations:state.operations};
}
export default function ProductMediaEditor({product,manage}:{product:string;manage:NonNullable<AdminGateway['manageMedia']>}) {
  const [state,setState]=useState<MediaState>();
  const [drafts,setDrafts]=useState<Draft[]>([]);
  const [texts,setTexts]=useState<Record<string,string>>({});
  const [replace,setReplace]=useState<string>();
  const [remove,setRemove]=useState<string>();
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const [progress,setProgress]=useState<number>();
  const pending=useRef(false);
  const lifetime=useRef<AbortController | null>(null);
  const picker=useRef<HTMLInputElement>(null);
  const load=useCallback(async (signal:AbortSignal)=>{
    const next=stateFrom(await manage(product,{action:'list'},signal));
    if (!signal.aborted) { setState(next);setTexts(Object.fromEntries(next.media.map(item=>[item.id,item.alt_text]))); }
  },[manage,product]);
  useEffect(()=>{
    const controller=new AbortController();
    lifetime.current=controller;
    load(controller.signal).catch(()=>{ if(!controller.signal.aborted) setError('El servicio de fotografías no está disponible. Puedes guardar los datos de la ficha.'); });
    return ()=>controller.abort();
  },[load]);
  async function act(work:(signal:AbortSignal)=>Promise<void>,message:string) {
    const signal=lifetime.current?.signal;
    if (pending.current || !signal || signal.aborted) return;
    pending.current=true;
    setBusy(true);setError('');setNotice('');
    try {
      await work(signal);
      if (!signal.aborted && message) setNotice(message);
    } catch (failure) {
      if (!signal.aborted) setError(failure instanceof Error ? failure.message : 'No se pudo completar la operación.');
      if (!signal.aborted) { try { await load(signal); } catch { /* keep existing evidence */ } }
    } finally {
      pending.current=false;
      if (!signal.aborted) {setBusy(false);setProgress(undefined);}
    }
  }
  function addFiles(files:FileList | null) {
    if (!files || !state || pending.current) return;
    const slots=replace ? 1 : maxMedia-state.media.length;
    const next=[...drafts];
    let rejected=false;
    for (const file of files) {
      if (next.length>=slots || !Object.hasOwn(imageTypes,file.type) || file.size<1 || file.size>maxImageBytes
        || next.some(d=>d.file.name===file.name && d.file.size===file.size && d.file.lastModified===file.lastModified)) { rejected=true;continue; }
      next.push({id:crypto.randomUUID(),file,text:''});
    }
    setDrafts(next);
    setError(rejected ? 'Se omitieron archivos duplicados, incompatibles, sin espacio o mayores de 4 MiB.' : '');
    if (picker.current) picker.current.value='';
  }
  function order(index:number,target:number) {
    if (!state) return;
    const ids=state.media.map(item=>item.id);
    const [id]=ids.splice(index,1);
    if (!id) return;
    ids.splice(target,0,id);
    void act(async signal=>{await manage(product,{action:'order',ids},signal);await load(signal);},'Orden actualizado.');
  }
  return <section className="admin-panel" aria-labelledby="product-photos-title">
    <h2 id="product-photos-title">Fotografías</h2>
    <p>Hasta seis fotografías. Usa JPEG, PNG o WebP de hasta 4 MiB.</p>
    {error && <p role="alert" className="admin-error">{error}</p>}
    {notice && <p role="status" className="notice">{notice}</p>}
    <button type="button" className="button secondary" disabled={busy}
      onClick={()=>void act(load,'Galería actualizada.')}>Actualizar galería</button>
    {!state && !error && <p role="status">Consultando fotografías…</p>}
    {state && <>
      {state.operations.length>0 && <section className="notice" aria-label="Operaciones pendientes">
        <p>Operaciones pendientes. Actualiza después de dos minutos si una carga se interrumpió.</p>
        {state.operations.map(op=><button key={op.id} type="button" className="button secondary"
          disabled={busy || !op.recoverable} onClick={()=>void act(async signal=>{
            await manage(product,{action:'recover',id:op.id},signal);await load(signal);
          },'Operación recuperada.')}>{op.kind==='cleanup'?'Completar limpieza':'Recuperar carga'}</button>)}
      </section>}
      {state.media.length>0 && <ol className="admin-photo-list" aria-label="Fotografías del producto">
        {state.media.map((item,index)=>{
          const picture=deliveryAsset(item);
          return <li key={item.id} className="admin-photo">
            <img src={picture.src} srcSet={picture.srcSet} sizes="96px" loading="lazy" alt={item.alt_text} width="96" height="96" />
            <div>
              {index===0 && <strong>Fotografía principal</strong>}
              <label>Texto alternativo de foto {index+1}<input maxLength={180} value={texts[item.id]??''} disabled={busy}
                onChange={e=>setTexts(old=>({...old,[item.id]:e.target.value}))} /></label>
              <div className="admin-actions">
                <button type="button" className="button secondary" disabled={busy || !texts[item.id]?.trim() || texts[item.id]===item.alt_text}
                  onClick={()=>void act(async signal=>{
                    await manage(product,{action:'edit',id:item.id,alt:texts[item.id]??''},signal);await load(signal);
                  },'Texto alternativo guardado.')}>Guardar texto</button>
                {index>0 && <button type="button" className="text-button" disabled={busy} onClick={()=>order(index,0)}>Hacer principal</button>}
                <button type="button" className="text-button" aria-label={`Subir foto ${index+1}`} disabled={busy||index===0} onClick={()=>order(index,index-1)}>Subir</button>
                <button type="button" className="text-button" aria-label={`Bajar foto ${index+1}`} disabled={busy||index===state.media.length-1} onClick={()=>order(index,index+1)}>Bajar</button>
                <button type="button" className="text-button" disabled={busy} onClick={()=>{setReplace(item.id);setDrafts([]);}}>Reemplazar</button>
                <button type="button" className="text-button" disabled={busy} onClick={()=>setRemove(item.id)}>Retirar</button>
              </div>
              {remove===item.id && <div className="notice" role="group" aria-label="Confirmar retiro de foto">
                <p>¿Retirar esta fotografía del catálogo?</p>
                <button type="button" className="button secondary" disabled={busy} onClick={()=>setRemove(undefined)}>Cancelar retiro</button>
                <button type="button" className="button danger" disabled={busy} onClick={()=>void act(async signal=>{
                  await manage(product,{action:'remove',id:item.id},signal);setRemove(undefined);
                  if (replace===item.id) {setReplace(undefined);setDrafts([]);}
                  await load(signal);
                },'Fotografía retirada. Revisa si queda una limpieza pendiente.')}>Confirmar retiro</button>
              </div>}
            </div>
          </li>;
        })}
      </ol>}
      {state.media.length===0 && <p>El producto aún no tiene fotografías.</p>}
      {replace && <p className="notice">La foto actual se conservará hasta verificar la nueva. <button className="text-button" type="button" disabled={busy}
        onClick={()=>{setReplace(undefined);setDrafts([]);}}>Cancelar reemplazo</button></p>}
      <div className="admin-drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();addFiles(e.dataTransfer.files);}}>
        <label>Seleccionar fotografías<input type="file" accept="image/jpeg,image/png,image/webp" multiple={!replace}
          ref={picker} disabled={busy||(!replace&&state.media.length===maxMedia)} onChange={e=>addFiles(e.target.files)} /></label>
        <p>También puedes arrastrar archivos a esta zona.</p>
      </div>
      {drafts.map((draft,index)=><div className="admin-photo" key={draft.id}>
        <Preview file={draft.file}/><div><p>{draft.file.name}</p>
          <label>Texto alternativo de nueva foto {index+1}<input value={draft.text} maxLength={180} disabled={busy}
            onChange={e=>setDrafts(old=>old.map(item=>item.id===draft.id?{...item,text:e.target.value}:item))}/></label>
          <button className="text-button" type="button" disabled={busy} onClick={()=>setDrafts(old=>old.filter(item=>item.id!==draft.id))}>Quitar selección</button>
        </div>
      </div>)}
      {progress!==undefined && <div><label htmlFor="photo-progress">{progress===100?'Verificando fotografía':'Cargando fotografía'}</label><progress id="photo-progress" value={progress} max={100} /></div>}
      {drafts.length>0 && <button type="button" className="button" disabled={busy||drafts.some(item=>!item.text.trim())}
        onClick={()=>void act(async signal=>{
          for (const draft of drafts) {
            setProgress(0);
            await manage(product,{action:'upload',id:draft.id,file:draft.file,alt:draft.text,replaces:replace,progress:setProgress},signal);
            if (signal.aborted) return;
            setDrafts(old=>old.filter(item=>item.id!==draft.id));
          }
          setReplace(undefined);await load(signal);
        },'Fotografías verificadas y asociadas.')}>Cargar fotografías</button>}
    </>}
  </section>;
}
