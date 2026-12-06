-- Generado desde web/src/data/catalog.ts. DEMO; sin usuarios ni administradores.
-- Regenerar: cd web && npm run seed:generate. Revisar antes de aplicar SQL.
begin;
insert into public.categories (id, name, description, is_active) values
  ('componentes', 'Componentes', 'Pequeñas piezas, grandes posibilidades.', true),
  ('desarrollo', 'Desarrollo', 'Del primer circuito al siguiente prototipo.', true),
  ('herramientas', 'Herramientas', 'Mide, conecta y construye con precisión.', true),
  ('energia', 'Energía', 'El punto de partida de tus proyectos.', true)
on conflict (id) do update set name = excluded.name, description = excluded.description, is_active = excluded.is_active;

insert into public.products (sku, name, description, category_id, price_cents, stock_demo, is_active) values
  ('ES-C001', 'Kit de resistencias 220 Ω', 'Juego de 20 resistencias para armar divisores de voltaje.', 'componentes', 3500, 24, true),
  ('ES-C002', 'LED violeta · 10 piezas', 'Paquete de indicadores violetas de 5 mm para señales luminosas.', 'componentes', 2800, 18, true),
  ('ES-C003', 'Capacitor cerámico · kit', 'Selección de capacitores cerámicos para circuitos de filtrado y temporización.', 'componentes', 4200, 0, true),
  ('ES-C004', 'Pulsadores de práctica', 'Juego de diez pulsadores de montaje para entradas digitales.', 'componentes', 3200, 12, true),
  ('ES-D001', 'Placa de desarrollo Nova', 'Placa de referencia para prototipos con entradas y salidas digitales.', 'desarrollo', 24900, 8, true),
  ('ES-D002', 'Protoboard de laboratorio', 'Base de 400 puntos para organizar conexiones sin soldadura.', 'desarrollo', 7900, 20, true),
  ('ES-D003', 'Cables puente · 40 piezas', 'Juego de cables puente para distribuir conexiones en un prototipo.', 'desarrollo', 5900, 15, true),
  ('ES-D004', 'Sensor de luz Aurora', 'Módulo de referencia para proyectos de detección de luz.', 'desarrollo', 8900, 0, true),
  ('ES-H001', 'Multímetro de práctica', 'Instrumento de referencia para mediciones básicas. Consulta la ficha del fabricante antes de usar un equipo real.', 'herramientas', 31900, 6, true),
  ('ES-H002', 'Pinza de corte fino', 'Pinza de corte fino para el banco de trabajo.', 'herramientas', 11900, 9, true),
  ('ES-H003', 'Soporte de soldadura', 'Soporte de banco para mantener el área de soldadura organizada.', 'herramientas', 15900, 4, true),
  ('ES-H004', 'Destornilladores de precisión', 'Estuche de seis puntas para trabajos de precisión en electrónica.', 'herramientas', 17900, 0, true),
  ('ES-E001', 'Fuente de banco Mini', 'Fuente de banco de referencia para prototipos.', 'energia', 64900, 3, true),
  ('ES-E002', 'Portapilas de práctica', 'Soporte para dos pilas AA en montajes de alimentación portátil.', 'energia', 2500, 30, true),
  ('ES-E003', 'Módulo regulador Delta', 'Módulo de referencia para proyectos de regulación de tensión.', 'energia', 6900, 11, true),
  ('ES-E004', 'Cable de alimentación USB', 'Cable USB de un metro para conexiones de alimentación de baja tensión.', 'energia', 4900, 16, true)
on conflict (sku) do update set name = excluded.name, description = excluded.description,
  category_id = excluded.category_id, price_cents = excluded.price_cents,
  stock_demo = excluded.stock_demo, is_active = excluded.is_active
  where products.catalog_status = 'reference';
commit;
