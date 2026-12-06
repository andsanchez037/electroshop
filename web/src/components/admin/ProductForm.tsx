import { useRef, useState, type SubmitEvent } from 'react';
import { blankFields, fieldsFor, validateProduct, type AdminCategory, type AdminProduct, type ProductDraft, type ProductErrors, type ProductFields } from '../../data/admin-product';
import { parseSpecifications, type CatalogStatus } from '../../data/commercial';

export default function ProductForm({ product, categories, busy, commercial, onSave, onCancel }: {
  product?: AdminProduct; categories: AdminCategory[]; busy: boolean; commercial?: boolean;
  onSave: (value: ProductDraft) => Promise<void>; onCancel: () => void;
}) {
  const [fields, setFields] = useState<ProductFields>(() => product ? fieldsFor(product) : blankFields());
  const [errors, setErrors] = useState<ProductErrors>({});
  const [specError,setSpecError] = useState('');
  const [brand,setBrand] = useState(product?.commercial?.brand ?? '');
  const [model,setModel] = useState(product?.commercial?.manufacturer_model ?? '');
  const [status,setStatus] = useState<CatalogStatus>(product?.commercial?.catalog_status ?? 'reference');
  const [specs,setSpecs] = useState(() => (product?.commercial?.specifications ?? []).map((item,id) => ({ ...item,id })));
  const nextSpec = useRef(specs.length);
  const form = useRef<HTMLFormElement>(null);
  const specAlert = useRef<HTMLParagraphElement>(null);
  const change = (key: keyof ProductFields, value: string) => setFields(old => ({ ...old, [key]: value }));
  function move(index:number,delta:number) {
    setSpecs(old => { const copy=[...old]; const [item]=copy.splice(index,1); if (item) copy.splice(index+delta,0,item); return copy; });
  }
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validateProduct(fields);
    if (!categories.some(c => c.id === fields.category_id)) result.errors.category_id = 'Selecciona una categoría existente.';
    setErrors(result.errors);
    if (!result.value || Object.keys(result.errors).length) {
      queueMicrotask(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    if (commercial) {
      try {
        if ([...brand.trim()].length > 100 || [...model.trim()].length > 120) throw new Error('Revisa la longitud de marca y modelo.');
        result.value.commercial = {catalog_status:status, brand:brand.trim() || null, manufacturer_model:model.trim() || null,
          specifications:parseSpecifications(specs)};
      } catch (error) {
        setSpecError(error instanceof Error ? error.message : 'Revisa la ficha.');
        requestAnimationFrame(() => specAlert.current?.focus());
        return;
      }
    }
    setSpecError('');
    await onSave(result.value);
  }
  const attrs = (key: keyof ProductFields) => ({ id: `admin-${key}`, 'aria-invalid': errors[key] ? true as const : undefined,
    'aria-describedby': errors[key] ? `error-${key}` : undefined });
  const error = (key: keyof ProductFields) => errors[key] ? <p className="field-error" id={`error-${key}`}>{errors[key]}</p> : null;
  return <section className="admin-panel" aria-labelledby="product-form-title">
    <h2 id="product-form-title">{product ? 'Editar producto' : 'Nuevo producto'}</h2>
    <form ref={form} onSubmit={submit} noValidate>
      {specError && <p className="admin-error" role="alert" tabIndex={-1} ref={specAlert}>{specError}</p>}
      <fieldset disabled={busy} className="admin-fields">
        <legend>Información general</legend>
        <div><label htmlFor="admin-sku">SKU</label><input {...attrs('sku')} value={fields.sku} onChange={e => change('sku', e.target.value)} maxLength={50} autoComplete="off" required />{error('sku')}</div>
        <div><label htmlFor="admin-name">Nombre</label><input {...attrs('name')} value={fields.name} onChange={e => change('name', e.target.value)} maxLength={150} required />{error('name')}</div>
        <div className="admin-full"><label htmlFor="admin-description">Descripción</label><textarea {...attrs('description')} value={fields.description} onChange={e => change('description', e.target.value)} maxLength={4000} rows={4} required />{error('description')}</div>
        <div><label htmlFor="admin-category_id">Categoría del producto</label><select {...attrs('category_id')} value={fields.category_id} onChange={e => change('category_id', e.target.value)}>
          {categories.map(c => <option key={c.id} value={c.id}>{c.name}{c.is_active ? '' : ' (categoría oculta)'}</option>)}
        </select>{error('category_id')}</div>
        {commercial && <>
          <label>Marca<input maxLength={100} value={brand} onChange={e=>setBrand(e.target.value)} /></label>
          <label>Modelo del fabricante<input maxLength={120} value={model} onChange={e=>setModel(e.target.value)} /></label>
        </>}
      </fieldset>
      <fieldset disabled={busy} className="admin-fields">
        <legend>Precio y disponibilidad</legend>
        <div><label htmlFor="admin-price_cents">Precio en centavos MXN</label><input {...attrs('price_cents')} inputMode="numeric" value={fields.price_cents} onChange={e => change('price_cents', e.target.value)} required />{error('price_cents')}</div>
        <div><label htmlFor="admin-stock_demo">Stock demo</label><input {...attrs('stock_demo')} inputMode="numeric" value={fields.stock_demo} onChange={e => change('stock_demo', e.target.value)} required />{error('stock_demo')}<p>Existencias de referencia.</p></div>
      </fieldset>
      {commercial && <fieldset disabled={busy} className="admin-fields">
        <legend>Especificaciones técnicas</legend>
        {specs.length === 0 && <p className="admin-full">Agrega los datos técnicos que hayas verificado.</p>}
        {specs.map((item,index) => <div className="admin-specification admin-full" key={item.id}>
          <label>Nombre de especificación {index+1}<input maxLength={80} value={item.label}
            onChange={event=>setSpecs(old=>old.map(row=>row.id===item.id ? {...row,label:event.target.value} : row))} /></label>
          <label>Valor de especificación {index+1}<input maxLength={300} value={item.value}
            onChange={event=>setSpecs(old=>old.map(row=>row.id===item.id ? {...row,value:event.target.value} : row))} /></label>
          <div className="admin-actions">
            <button type="button" className="button secondary" disabled={index===0} onClick={()=>move(index,-1)} aria-label={`Subir especificación ${index+1}`}>Subir</button>
            <button type="button" className="button secondary" disabled={index===specs.length-1} onClick={()=>move(index,1)} aria-label={`Bajar especificación ${index+1}`}>Bajar</button>
            <button type="button" className="text-button" onClick={()=>setSpecs(old=>old.filter(row=>row.id!==item.id))} aria-label={`Quitar especificación ${index+1}`}>Quitar</button>
          </div>
        </div>)}
        <button type="button" className="button secondary" disabled={specs.length===24}
          onClick={()=>{ const id=nextSpec.current++; setSpecs(old=>[...old,{id,label:'',value:''}]); }}>Agregar especificación</button>
      </fieldset>}
      <fieldset disabled={busy} className="admin-fields">
        <legend>Visibilidad y publicación</legend>
        <div><label htmlFor="admin-is_active">Visibilidad del producto</label><select {...attrs('is_active')} value={fields.is_active} onChange={e => change('is_active', e.target.value)}><option value="true">Activo</option><option value="false">Oculto</option></select>{error('is_active')}</div>
        {commercial && <label>Estado de la ficha<select value={status} onChange={e=>setStatus(e.target.value==='verified'?'verified':'reference')}>
          <option value="reference">Referencia</option><option value="verified">Datos verificados</option>
        </select></label>}
      </fieldset>
      {commercial && !product && <p>Guarda el producto y vuelve a editarlo para cargar fotografías.</p>}
      <div className="admin-actions"><button className="button" type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar producto'}</button><button className="button secondary" type="button" disabled={busy} onClick={onCancel}>Cancelar edición</button></div>
    </form>
  </section>;
}
