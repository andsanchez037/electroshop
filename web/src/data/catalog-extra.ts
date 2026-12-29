import type { CategoryId, Product } from './catalog';
import { seriesProducts, seriesTypes } from './catalog-series.ts';

/** Tipos de producto del catálogo. La base de datos solo guarda la categoría; el tipo se resuelve por SKU. */
export const productTypes = [
  { id: 'pasivos', category: 'componentes', name: 'Resistencias y capacitores' },
  { id: 'led', category: 'componentes', name: 'LED e indicadores' },
  { id: 'semiconductores', category: 'componentes', name: 'Semiconductores' },
  { id: 'integrados', category: 'componentes', name: 'Circuitos integrados y cristales' },
  { id: 'potencia', category: 'componentes', name: 'Fusibles y relevadores' },
  { id: 'conectores', category: 'componentes', name: 'Interruptores y conectores' },
  { id: 'placas', category: 'desarrollo', name: 'Placas de desarrollo' },
  { id: 'sensores', category: 'desarrollo', name: 'Sensores' },
  { id: 'modulos', category: 'desarrollo', name: 'Módulos y comunicación' },
  { id: 'pantallas', category: 'desarrollo', name: 'Pantallas' },
  { id: 'motores', category: 'desarrollo', name: 'Motores y robótica' },
  { id: 'prototipado', category: 'desarrollo', name: 'Prototipado' },
  { id: 'medicion', category: 'herramientas', name: 'Medición' },
  { id: 'soldadura', category: 'herramientas', name: 'Soldadura' },
  { id: 'manual', category: 'herramientas', name: 'Herramienta manual' },
  { id: 'montaje', category: 'herramientas', name: 'Cajas y tornillería' },
  { id: 'fuentes', category: 'energia', name: 'Fuentes y eliminadores' },
  { id: 'reguladores', category: 'energia', name: 'Reguladores y cargadores' },
  { id: 'baterias', category: 'energia', name: 'Baterías y portapilas' },
  { id: 'cables', category: 'energia', name: 'Cables' },
] as const satisfies readonly { id: string; category: CategoryId; name: string }[];
export type ProductTypeId = typeof productTypes[number]['id'];

const letters: Readonly<Record<string, CategoryId>> = { C: 'componentes', D: 'desarrollo', H: 'herramientas', E: 'energia' };
type Row = readonly [code: string, type: ProductTypeId, name: string, description: string, pesos: number, stock: number];

// Textos, precios y existencias propios y de referencia. No provienen de otra tienda.
const rows: readonly Row[] = [
  ['C005', 'pasivos', 'Resistencias surtidas · kit', 'Surtido de resistencias en valores comunes para tener a la mano en el banco.', 89, 14],
  ['C006', 'pasivos', 'Potenciómetro 10 kΩ', 'Resistencia variable con perilla para ajustar volumen, brillo o una entrada analógica.', 18, 26],
  ['C007', 'pasivos', 'Fotorresistencia LDR', 'Cambia su resistencia con la luz. Útil para lámparas automáticas y seguidores de luz.', 12, 40],
  ['C008', 'pasivos', 'Termistor NTC 10 kΩ', 'Resistencia que varía con la temperatura, para mediciones sencillas y protección.', 14, 22],
  ['C009', 'pasivos', 'Capacitores electrolíticos · kit', 'Surtido de capacitores electrolíticos para filtrado y acoplamiento.', 95, 9],
  ['C010', 'pasivos', 'Capacitor electrolítico 1000 µF', 'Capacitor polarizado para suavizar la salida de una fuente.', 12, 35],
  ['C011', 'led', 'LED rojo · 10 piezas', 'Indicadores rojos para tableros, prácticas y señales de encendido.', 18, 30],
  ['C012', 'led', 'LED RGB · 5 piezas', 'Tres colores en un mismo encapsulado para mezclar tonos desde tu código.', 32, 17],
  ['C013', 'led', 'Display de 7 segmentos', 'Dígito luminoso para contadores, relojes y prácticas de lógica.', 22, 19],
  ['C014', 'semiconductores', 'Transistor 2N2222 · 10 piezas', 'Transistor NPN para conmutar cargas pequeñas y amplificar señales.', 25, 28],
  ['C015', 'semiconductores', 'MOSFET IRFZ44N', 'MOSFET de canal N para controlar cargas de mayor corriente.', 29, 16],
  ['C016', 'semiconductores', 'Diodo 1N4007 · 10 piezas', 'Diodo rectificador para fuentes y protección contra polaridad inversa.', 16, 33],
  ['C017', 'semiconductores', 'Temporizador NE555', 'Circuito integrado clásico para temporizadores, osciladores y pulsos.', 12, 42],
  ['C018', 'semiconductores', 'Optoacoplador PC817', 'Aísla la señal de control del circuito de potencia por medio de luz.', 14, 0],
  ['C019', 'conectores', 'Interruptor de palanca', 'Interruptor de dos posiciones para panel, con tuerca de montaje.', 24, 13],
  ['C020', 'conectores', 'Tira de pines macho · 40 pines', 'Tira recortable para llevar módulos y placas a la protoboard.', 10, 38],
  ['D005', 'placas', 'Placa compatible Uno R3', 'Placa para empezar a programar, compatible con el formato Uno y sus shields. Compatible con Arduino.', 219, 12],
  ['D006', 'placas', 'Placa compatible Nano', 'Formato compacto que se inserta en la protoboard. Compatible con Arduino.', 129, 15],
  ['D007', 'placas', 'Placa ESP32 DevKit', 'Placa con WiFi y Bluetooth para proyectos conectados.', 189, 10],
  ['D008', 'placas', 'Placa ESP8266 NodeMCU', 'Placa con WiFi para sensores remotos y automatización sencilla.', 139, 8],
  ['D009', 'placas', 'Placa RP2040 Pico', 'Placa con microcontrolador RP2040, programable en MicroPython o C.', 149, 5],
  ['D010', 'sensores', 'Sensor ultrasónico HC-SR04', 'Mide distancia por eco ultrasónico. Común en robots y medidores de nivel.', 49, 24],
  ['D011', 'sensores', 'Sensor DHT11', 'Lectura digital de temperatura y humedad ambiente.', 55, 18],
  ['D012', 'sensores', 'Sensor de movimiento PIR HC-SR501', 'Detecta presencia por infrarrojo para alarmas y luces automáticas.', 52, 11],
  ['D013', 'sensores', 'Sensor de gas MQ-2', 'Sensor para prácticas de detección de humo y gas. No sustituye una alarma certificada.', 65, 7],
  ['D014', 'sensores', 'Sensor de humedad de suelo', 'Sonda para saber cuándo regar una maceta o huerto.', 39, 20],
  ['D015', 'sensores', 'Acelerómetro y giroscopio MPU-6050', 'Mide inclinación y movimiento para robots, controles y estabilizadores.', 79, 3],
  ['D016', 'modulos', 'Módulo Bluetooth HC-05', 'Comunica tu placa con un teléfono o computadora por puerto serial.', 119, 9],
  ['D017', 'modulos', 'Módulo relevador de 1 canal', 'Relevador para encender cargas desde una salida digital.', 45, 25],
  ['D018', 'pantallas', 'Pantalla LCD 16×2 con I2C', 'Dos líneas de texto con solo dos cables de datos.', 109, 14],
  ['D019', 'motores', 'Micro servomotor SG90', 'Servomotor pequeño para brazos, compuertas y mecanismos ligeros.', 59, 21],
  ['D020', 'motores', 'Controlador de motores L298N', 'Controla velocidad y sentido de giro de dos motores de corriente directa.', 85, 6],
  ['D021', 'pantallas', 'Pantalla OLED 0.96 pulgadas', 'Pantalla gráfica compacta para mostrar texto, iconos y lecturas.', 105, 0],
  ['D022', 'motores', 'Motor a pasos 28BYJ-48', 'Motor a pasos para movimientos precisos a baja velocidad.', 75, 12],
  ['D023', 'motores', 'Motorreductor con llanta', 'Motor con reducción y llanta para armar un robot móvil.', 49, 23],
  ['D024', 'modulos', 'Lector RFID RC522', 'Lee tarjetas y llaveros sin contacto para control de acceso.', 69, 10],
  ['H005', 'soldadura', 'Cautín tipo lápiz', 'Cautín ligero para soldar componentes y cables delgados.', 149, 9],
  ['H006', 'soldadura', 'Soldadura en carrete', 'Alambre de soldadura para electrónica en presentación de carrete.', 119, 16],
  ['H007', 'soldadura', 'Bomba desoldadora', 'Succiona la soldadura fundida para retirar componentes.', 65, 13],
  ['H008', 'soldadura', 'Malla desoldadora', 'Trenza de cobre para limpiar excesos de soldadura.', 38, 18],
  ['H009', 'soldadura', 'Pasta para soldar', 'Ayuda a que la soldadura fluya y limpia la superficie de contacto.', 42, 0],
  ['H010', 'manual', 'Pinza pelacables', 'Retira el aislante de cables de varios calibres sin dañar el conductor.', 135, 7],
  ['H011', 'manual', 'Pinzas de precisión', 'Pinzas de punta fina para sujetar componentes pequeños.', 45, 20],
  ['H012', 'soldadura', 'Base de tercera mano con lupa', 'Sujeta la pieza y la amplía mientras sueldas con ambas manos.', 169, 4],
  ['H013', 'medicion', 'Puntas de prueba para multímetro', 'Par de puntas de repuesto, roja y negra, para mediciones.', 58, 15],
  ['H014', 'medicion', 'Probador de componentes', 'Identifica las terminales de transistores, diodos y otros componentes.', 239, 5],
  ['H015', 'medicion', 'Calibrador digital', 'Mide interiores, exteriores y profundidad con lectura en pantalla.', 259, 6],
  ['H016', 'soldadura', 'Tapete de silicón para banco', 'Protege la mesa y mantiene ordenados tornillos y piezas.', 129, 11],
  ['E005', 'reguladores', 'Regulador de voltaje 7805', 'Regulador lineal con salida fija de 5 V para circuitos digitales.', 14, 36],
  ['E006', 'reguladores', 'Regulador ajustable LM317', 'Regulador lineal con salida ajustable mediante resistencias.', 18, 27],
  ['E007', 'reguladores', 'Módulo reductor LM2596', 'Baja el voltaje de entrada a una salida ajustable con buen rendimiento.', 45, 19],
  ['E008', 'reguladores', 'Módulo elevador MT3608', 'Eleva el voltaje de una batería para alimentar tu proyecto.', 35, 14],
  ['E009', 'reguladores', 'Módulo cargador TP4056', 'Carga una celda de litio desde USB. Revisa la hoja de datos de tu celda antes de usarlo.', 25, 22],
  ['E010', 'baterias', 'Portapila para celda 18650', 'Soporte con terminales para una celda cilíndrica. No incluye la celda.', 28, 17],
  ['E011', 'baterias', 'Batería de 9 V', 'Batería rectangular para instrumentos y proyectos portátiles.', 48, 24],
  ['E012', 'baterias', 'Broche para batería de 9 V', 'Conector con cables rojo y negro para alimentar tu circuito.', 9, 45],
  ['E013', 'fuentes', 'Eliminador de 5 V', 'Adaptador de pared para placas y módulos de 5 V.', 99, 12],
  ['E014', 'fuentes', 'Eliminador de 12 V', 'Adaptador de pared para tiras LED, motores y reguladores.', 139, 9],
  ['E015', 'fuentes', 'Fuente para protoboard', 'Se conecta a los rieles de la protoboard y entrega 3.3 V o 5 V.', 42, 0],
  ['E016', 'cables', 'Cable USB-C', 'Cable para alimentar y programar placas con conector USB-C.', 65, 18],
  ['E017', 'cables', 'Cable micro USB', 'Cable para alimentar y programar placas con conector micro USB.', 45, 21],
  ['E018', 'fuentes', 'Panel solar de 6 V', 'Celda solar pequeña para cargar o alimentar proyectos al aire libre.', 95, 5],
  ['E019', 'cables', 'Cables con caimán · 10 piezas', 'Cables con pinzas para conexiones rápidas sin soldar.', 69, 16],
  ['E020', 'baterias', 'Portapilas para 4 pilas AA', 'Soporte con cables para proyectos móviles. No incluye pilas.', 29, 0],
];

export const extraProducts: readonly Product[] = [...rows.map(([code, , name, description, pesos, stock]) => ({
  sku: `ES-${code}`, name, category: letters[code[0]!]!, description, price_cents: pesos * 100, stock_demo: stock,
})), ...seriesProducts];

const typeBySku: Readonly<Record<string, ProductTypeId>> = {
  'ES-C001': 'pasivos', 'ES-C002': 'led', 'ES-C003': 'pasivos', 'ES-C004': 'conectores',
  'ES-D001': 'placas', 'ES-D002': 'prototipado', 'ES-D003': 'prototipado', 'ES-D004': 'sensores',
  'ES-H001': 'medicion', 'ES-H002': 'manual', 'ES-H003': 'soldadura', 'ES-H004': 'manual',
  'ES-E001': 'fuentes', 'ES-E002': 'baterias', 'ES-E003': 'reguladores', 'ES-E004': 'cables',
  ...Object.fromEntries(rows.map(([code, type]) => [`ES-${code}`, type])),
  ...seriesTypes,
};
export const productType = (sku: string) => Object.hasOwn(typeBySku, sku)
  ? productTypes.find(type => type.id === typeBySku[sku]) : undefined;
