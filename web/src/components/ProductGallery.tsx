import { useRef, useState } from 'react';
import type { Product } from '../data/catalog';
import ProductImage, { productImages } from './ProductImage';

export default function ProductGallery({ product }: { product: Product }) {
  const images = productImages(product);
  const [selected, setSelected] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const active = images[selected];
  return <div className="product-gallery">
    <figure>
      <ProductImage product={product} asset={images[selected]} sizes="(min-width: 721px) 50vw, 100vw" eager />
      {images.length === 0 && <figcaption>Ilustración de referencia · Fotografía pendiente</figcaption>}
    </figure>
    {active?.enlarged && <>
      <button type="button" className="text-button" onClick={() => dialog.current?.showModal()}>Ampliar fotografía</button>
      <dialog ref={dialog} className="gallery-dialog" aria-label="Fotografía ampliada">
        <button type="button" className="button secondary" onClick={() => dialog.current?.close()}>Cerrar</button>
        <ProductImage product={product} asset={{ ...active, src: active.enlarged, srcSet: undefined }} sizes="90vw" />
      </dialog>
    </>}
    {images.length > 1 && <ul className="gallery-thumbnails" aria-label="Vistas del producto">
      {images.map((asset, index) => <li key={asset.src}>
        <button type="button" aria-label={asset.alt} aria-pressed={selected === index} onClick={() => setSelected(index)}>
          <ProductImage product={product} asset={{ ...asset, alt: '' }} sizes="72px" />
        </button>
      </li>)}
    </ul>}
  </div>;
}
