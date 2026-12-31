import type { CategoryId, Product } from './catalog';

// Fichas de referencia propias. Los valores siguen series normalizadas (E12, 78xx, 74HC…);
// textos, precios y existencias son nuestros. El SKU se deriva del modelo: no reutilizar ni renombrar.
export type SeriesType = 'pasivos' | 'led' | 'semiconductores' | 'integrados' | 'potencia' | 'conectores' | 'placas' | 'sensores' | 'modulos'
  | 'pantallas' | 'motores' | 'prototipado' | 'medicion' | 'soldadura' | 'manual' | 'montaje' | 'fuentes' | 'reguladores' | 'baterias' | 'cables';
export interface Drawing { kind: string; label: string; color?: string; count?: number }
type Row = readonly [code: string, name: string, description: string, pesos: number, drawing: Drawing];

const d = (kind: string, label: string, color?: string, count?: number): Drawing => ({ kind, label, color, count });
const each = <T extends readonly unknown[]>(rows: readonly T[], build: (...row: T) => Row) => rows.map(row => build(...row));

const e12 = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82];
/** Valores E12 de 10 Ω a 1 MΩ; 220 Ω ya existe como kit. */
export const resistorValues = [...[1, 10, 100, 1000, 10000].flatMap(scale => e12.map(value => value * scale)), 1_000_000];
export const formatOhms = (ohms: number) => ohms >= 1e6 ? `${ohms / 1e6} MΩ` : ohms >= 1000 ? `${ohms / 1000} kΩ` : `${ohms} Ω`;
const codeOhms = (ohms: number) => {
  const [value, unit] = ohms >= 1e6 ? [ohms / 1e6, 'M'] : ohms >= 1000 ? [ohms / 1000, 'K'] : [ohms, 'R'];
  return String(value).includes('.') ? String(value).replace('.', unit) : `${value}${unit}`;
};

const series: readonly (readonly [CategoryId, SeriesType, readonly Row[]])[] = [
  ['componentes', 'pasivos', [
    ...resistorValues.filter(ohms => ohms !== 220).map((ohms): Row => [`RES-${codeOhms(ohms)}`, `Resistencia ${formatOhms(ohms)} · 10 piezas`,
      'Resistencias de 1/4 W para divisores, polarización y límite de corriente.', 8, d('resistor', codeOhms(ohms), undefined, ohms)]),
    ...each([['1', '1U'], ['4.7', '4U7'], ['10', '10U'], ['22', '22U'], ['47', '47U'], ['100', '100U'], ['220', '220U'], ['470', '470U'], ['2200', '2200U']] as const,
      (value, code) => [`CAP-${code}`, `Capacitor electrolítico ${value} µF`, 'Capacitor polarizado para filtrado. Respeta la polaridad y el voltaje marcado en la pieza.', Number(value) > 400 ? 14 : 4, d('canister', value)]),
    ...each([['22 pF', '22P', '22'], ['100 pF', '100P', '101'], ['1 nF', '1N', '102'], ['10 nF', '10N', '103'], ['100 nF', '100N', '104']] as const,
      (value, code, mark) => [`CER-${code}`, `Capacitor cerámico ${value} · 10 piezas`, `Capacitor no polarizado para desacoplo y filtrado. Código ${mark}.`, 10, d('disc', mark)]),
    ...each([['10 nF', '10N', '103'], ['47 nF', '47N', '473'], ['100 nF', '100NF', '104'], ['470 nF', '470N', '474']] as const,
      (value, code, mark) => [`POL-${code}`, `Capacitor de poliéster ${value}`, `Capacitor de película para audio y filtrado. Código ${mark}.`, 6, d('film', mark)]),
    ...each([['1 kΩ', '1K'], ['5 kΩ', '5K'], ['50 kΩ', '50K'], ['100 kΩ', '100K']] as const, (value, code) => [`POT-${code}`, `Potenciómetro ${value}`, 'Resistencia variable con eje para ajustes frecuentes.', 18, d('pot', code)]),
    ...each([['1 kΩ', '1K'], ['10 kΩ', '10K'], ['50 kΩ', '50K'], ['100 kΩ', '100K']] as const, (value, code) => [`TRIM-${code}`, `Trimpot multivuelta ${value}`, 'Ajuste fino con desarmador para calibrar un circuito.', 15, d('trimmer', code)]),
  ]],
  ['componentes', 'led', [
    ...each([['verde', 'VERDE', 'var(--art-green-bright)'], ['azul', 'AZUL', 'var(--art-blue)'], ['blanco', 'BLANCO', 'var(--art-white)'], ['amarillo', 'AMARILLO', 'var(--art-yellow)'], ['ámbar', 'AMBAR', 'var(--art-orange)']] as const,
      (color, code, hex) => [`LED-${code}`, `LED ${color} · 10 piezas`, `Indicadores de color ${color} para tableros y prácticas. Usa una resistencia en serie.`, 18, d('led', '5 mm', hex)]),
    ['LED-IR', 'LED emisor infrarrojo', 'Emite luz invisible para controles remotos y barreras ópticas.', 6, d('led', 'IR', 'var(--art-graphite)')],
    ['RX-IR', 'Receptor infrarrojo VS1838B', 'Recibe señales de control remoto infrarrojo.', 12, d('to92', '1838')],
    ...each([['rojo', 'ROJO', 'var(--art-red)'], ['verde', 'VERDE', 'var(--art-green-bright)'], ['ámbar', 'AMBAR', 'var(--art-orange)']] as const,
      (color, code, hex) => [`PILOTO-${code}`, `Indicador piloto ${color} de 12 V`, 'Luz de panel para señalar que un equipo está encendido.', 16, d('pilot', '12V', hex)]),
    ['TIRA-ROJA', 'Tira LED roja · 1 metro', 'Tira flexible con adhesivo para decoración y señalización a 12 V.', 45, d('strip', '12V', 'var(--art-red)')],
    ['TIRA-BLANCA', 'Tira LED blanca · 1 metro', 'Tira flexible con adhesivo para iluminar vitrinas y gabinetes a 12 V.', 45, d('strip', '12V', 'var(--art-white)')],
    ['BUZZER', 'Zumbador activo de 5 V', 'Emite un tono al recibir voltaje, para alarmas y avisos.', 12, d('pilot', '+', 'var(--art-dark)')],
  ]],
  ['componentes', 'semiconductores', [
    ...each([['BC547', 'NPN', 'to92'], ['BC557', 'PNP', 'to92'], ['2N3904', 'NPN', 'to92'], ['2N3906', 'PNP', 'to92'], ['2N2907', 'PNP', 'to92'], ['BD139', 'NPN', 'to220'], ['BD140', 'PNP', 'to220'],
      ['TIP31C', 'NPN', 'to220'], ['TIP32C', 'PNP', 'to220'], ['TIP41C', 'NPN', 'to220'], ['TIP120', 'NPN Darlington', 'to220'], ['TIP122', 'NPN Darlington', 'to220'], ['TIP127', 'PNP Darlington', 'to220']] as const,
      (part, kind, shape) => [part, `Transistor ${part}`, `Transistor ${kind} para ${shape === 'to92' ? 'señales y cargas pequeñas' : 'cargas de potencia media'}.`, shape === 'to92' ? 3 : 14, d(shape, part)]),
    ...each([['IRF540N', 'N', 'to220'], ['IRF9540N', 'P', 'to220'], ['2N7000', 'N', 'to92']] as const, (part, channel, shape) => [part, `MOSFET ${part}`, `MOSFET de canal ${channel} para conmutación.`, shape === 'to92' ? 6 : 28, d(shape, part)]),
    ...each([['BT136'], ['BTA16']] as const, part => [part, `Triac ${part}`, 'Controla cargas de corriente alterna. Requiere aislamiento y experiencia con voltaje de línea.', 18, d('to220', part)]),
    ['C106D', 'SCR C106D', 'Rectificador controlado para disparo y control de cargas.', 15, d('to220', 'C106D')],
    ...each([['1N4148', 'Diodo rápido para señales.', 'var(--art-amber)'], ['1N5819', 'Diodo Schottky con baja caída de voltaje.', 'var(--art-dark)'], ['1N5408', 'Diodo rectificador para mayor corriente.', 'var(--art-dark)']] as const,
      (part, text, color) => [part, `Diodo ${part}`, text, 4, d('diode', part, color)]),
    ...each([['1N4728A', '3.3 V'], ['1N4733A', '5.1 V'], ['1N4739A', '9.1 V'], ['1N4742A', '12 V']] as const, (part, volts) => [part, `Diodo zener ${part} · ${volts}`, `Zener de ${volts} para referencia y protección.`, 4, d('diode', volts, 'var(--art-red)')]),
    ['DB107', 'Puente rectificador DB107', 'Cuatro diodos en una pieza para convertir corriente alterna en directa.', 9, d('dip', 'DB107', undefined, 2)],
    ['MOC3021', 'Optoacoplador MOC3021', 'Aísla el control del disparo de un triac.', 14, d('dip', 'MOC3021', undefined, 3)],
  ]],
  ['componentes', 'integrados', [
    ...each([['00', '4 compuertas NAND', 7], ['02', '4 compuertas NOR', 7], ['04', '6 inversores', 7], ['08', '4 compuertas AND', 7], ['32', '4 compuertas OR', 7], ['74', '2 flip-flops tipo D', 7], ['86', '4 compuertas XOR', 7],
      ['138', 'decodificador de 3 a 8', 8], ['165', 'registro de entrada paralela', 8], ['595', 'registro de salida paralela', 8], ['245', 'transceptor de 8 bits', 10]] as const,
      (part, use, pins) => [`74HC${part}`, `Circuito lógico 74HC${part}`, `Lógica digital: ${use}.`, 12, d('dip', `74HC${part}`, undefined, pins)]),
    ...each([['CD4017', 'Contador de décadas para secuenciadores de luces.', 8], ['CD4093', 'Cuatro compuertas NAND con entrada Schmitt.', 7], ['LM358', 'Dos amplificadores operacionales para sensores y filtros.', 4], ['LM324', 'Cuatro amplificadores operacionales en un encapsulado.', 7],
      ['LM741', 'Amplificador operacional clásico para prácticas.', 4], ['LM393', 'Dos comparadores de voltaje.', 4], ['LM386', 'Amplificador de audio para bocinas pequeñas.', 4], ['ULN2003', 'Siete salidas Darlington para relevadores y motores a pasos.', 8],
      ['L293D', 'Puente H para dos motores pequeños.', 8], ['MAX232', 'Convierte niveles entre RS-232 y lógica TTL.', 8]] as const, (part, use, pins) => [part, `Circuito integrado ${part}`, use, 16, d('dip', part, undefined, pins)]),
    ...each([['ATMEGA328P', 'ATmega328P', 14, 95], ['ATTINY85', 'ATtiny85', 4, 65], ['PIC16F628A', 'PIC16F628A', 9, 85], ['PIC18F4550', 'PIC18F4550', 20, 170]] as const,
      (code, part, pins, price) => [code, `Microcontrolador ${part}`, 'Microcontrolador para montar tu propio circuito. Requiere programador.', price, d('dip', part, undefined, Math.min(pins, 14))]),
    ...[4, 8, 12, 16, 20].map((mhz): Row => [`XTAL-${mhz}M`, `Cristal de cuarzo ${mhz} MHz`, 'Referencia de frecuencia para microcontroladores.', 8, d('crystal', `${mhz}.000`)]),
  ]],
  ['componentes', 'potencia', [
    ...each([['0.5', '0A5'], ['1', '1A'], ['2', '2A'], ['3', '3A'], ['5', '5A'], ['10', '10A']] as const, (amps, code) => [`FUS-${code}`, `Fusible europeo ${amps} A · 5 piezas`, 'Fusible de vidrio de 5 × 20 mm. Sustitúyelo siempre por uno del mismo valor.', 12, d('fuse', `${amps} A`)]),
    ['PORTAFUS', 'Portafusible para panel', 'Soporte roscado para fusible de 5 × 20 mm.', 10, d('pilot', 'FUSE', 'var(--art-dark)')],
    ...[5, 12, 24].map((volts): Row => [`REL-${volts}V`, `Relevador de ${volts} V`, `Relevador electromecánico con bobina de ${volts} V.`, 18, d('relay', `${volts} VDC`)]),
    ['SSR-1', 'Relevador de estado sólido', 'Conmuta cargas sin partes móviles desde una señal de control.', 95, d('relay', 'SSR')],
    ['DISIPADOR', 'Disipador para TO-220', 'Aluminio con aletas para enfriar reguladores y transistores.', 9, d('heatsink', '')],
  ]],
  ['componentes', 'conectores', [
    ...[8, 14, 16, 28, 40].map((pins): Row => [`ZOC-${pins}`, `Base para integrado de ${pins} pines`, 'Permite cambiar el circuito integrado sin desoldar.', 5, d('socket', String(pins), undefined, pins)]),
    ['HEM-40', 'Tira de pines hembra · 40 pines', 'Tira para montar módulos y placas de forma removible.', 14, d('header', '', undefined, 1)],
    ['MAC-D40', 'Tira de pines macho doble · 2 × 40', 'Dos filas de pines para cables planos y configuraciones.', 18, d('header', '', undefined, 2)],
    ...[2, 3].map((ways): Row => [`BORNE-${ways}`, `Bornera de ${ways} terminales`, 'Conecta cables con tornillo a una placa.', 6, d('terminal', '', 'var(--art-green)', ways)]),
    ...[2, 3, 4].map((ways): Row => [`XH-${ways}`, `Conector JST-XH de ${ways} vías`, 'Par de conectores con seguro para baterías y sensores.', 7, d('terminal', 'XH', 'var(--art-white)', ways)]),
    ['JUMPER-10', 'Puentes para pines · 10 piezas', 'Unen dos pines para seleccionar una configuración.', 8, d('bag', 'JUMPER')],
    ['PLUG-DC', 'Plug de alimentación DC', 'Conector macho para cable de alimentación.', 9, d('plug', 'DC')],
    ['JACK-DC', 'Jack de alimentación DC', 'Conector hembra para montar en placa o panel.', 9, d('relay', 'DC')],
    ['BANANA-R', 'Plug banana rojo', 'Conector para fuentes de banco e instrumentos.', 10, d('plug', '4 mm', 'var(--art-red)')],
    ['BANANA-N', 'Plug banana negro', 'Conector para fuentes de banco e instrumentos.', 10, d('plug', '4 mm', 'var(--art-dark)')],
    ['RJ45-10', 'Plug RJ45 · 10 piezas', 'Conectores para armar cables de red.', 25, d('bag', 'RJ45')],
    ...[4, 8].map((ways): Row => [`DIPSW-${ways}`, `DIP switch de ${ways} posiciones`, 'Interruptores pequeños para configurar opciones en una placa.', 12, d('socket', `ON ${ways}`, 'var(--art-red)', ways * 2)]),
    ['LIMITE', 'Interruptor de límite', 'Detecta el final de recorrido de un mecanismo.', 9, d('relay', 'LIMIT')],
    ['BALANCIN', 'Interruptor de balancín', 'Interruptor de encendido para gabinetes y extensiones.', 10, d('relay', 'I / O')],
  ]],
  ['desarrollo', 'placas', [
    ...each([['MEGA2560', 'Placa compatible Mega 2560', 'Más entradas, salidas y memoria para proyectos grandes. Compatible con Arduino.', 329, 'var(--art-blue)', 'MEGA'], ['LEONARDO', 'Placa compatible Leonardo', 'Puede actuar como teclado o ratón USB. Compatible con Arduino.', 229, 'var(--art-blue)', 'LEONARDO'], ['PROMINI', 'Placa compatible Pro Mini', 'Versión mínima para dejar instalada en un proyecto. Compatible con Arduino.', 85, 'var(--art-green)', 'PRO MINI'],
      ['ESP32S3', 'Placa ESP32-S3', 'WiFi, Bluetooth de baja energía y USB nativo.', 239, 'var(--art-dark)', 'ESP32-S3'], ['ESP32C3', 'Placa ESP32-C3 Mini', 'WiFi y Bluetooth de baja energía en formato pequeño.', 119, 'var(--art-dark)', 'ESP32-C3'], ['ESP32CAM', 'Placa ESP32-CAM', 'Placa con cámara para fotografías y video por WiFi.', 189, 'var(--art-dark)', 'ESP32-CAM'],
      ['ESP01', 'Módulo ESP-01', 'Agrega WiFi a otra placa por puerto serial.', 59, 'var(--art-dark)', 'ESP-01'], ['STM32F103', 'Placa STM32F103', 'Microcontrolador ARM de 32 bits para proyectos exigentes.', 129, 'var(--art-blue)', 'STM32']] as const, (code, name, text, price, color, label) => [code, name, text, price, d('board', label, color)]),
  ]],
  ['desarrollo', 'sensores', [
    ...each([['DS18B20', 'Sensor de temperatura DS18B20', 'Sonda digital para medir temperatura en líquidos o a distancia.', 49], ['DHT22', 'Sensor DHT22', 'Temperatura y humedad con mejor resolución que el DHT11.', 109], ['BMP180', 'Sensor de presión BMP180', 'Presión atmosférica y altitud estimada.', 45], ['BH1750', 'Sensor de luz BH1750', 'Mide iluminación en luxes por I2C.', 45],
      ['FLAMA', 'Sensor de flama', 'Detecta la luz de una flama cercana en prácticas supervisadas.', 25], ['KY038', 'Sensor de sonido KY-038', 'Reacciona a aplausos y ruidos.', 28], ['SW420', 'Sensor de vibración SW-420', 'Detecta golpes y vibración.', 25], ['OBSTACULO', 'Sensor de obstáculos infrarrojo', 'Detecta objetos cercanos para robots móviles.', 22],
      ['TCRT5000', 'Sensor de línea TCRT5000', 'Distingue superficies claras y oscuras para seguir una línea.', 22], ['HALL', 'Sensor de efecto Hall', 'Detecta imanes para contar vueltas o abrir y cerrar.', 24], ['ACS712', 'Sensor de corriente ACS712', 'Mide corriente con salida analógica.', 59], ['VOLTAJE', 'Sensor de voltaje', 'Divisor para leer voltajes de corriente directa desde una placa.', 25],
      ['HX711', 'Amplificador HX711 para celda de carga', 'Lee celdas de carga para construir básculas.', 39], ['CELDA5K', 'Celda de carga de 5 kg', 'Barra que convierte peso en señal eléctrica.', 85], ['PULSO', 'Sensor de pulso', 'Lectura óptica con fines educativos; no es un dispositivo médico.', 65], ['LLUVIA', 'Sensor de lluvia', 'Detecta gotas sobre su placa.', 32],
      ['NIVEL', 'Sensor de nivel de agua', 'Lectura analógica para recipientes pequeños.', 22], ['MQ135', 'Sensor de calidad de aire MQ-135', 'Para prácticas con gases. No sustituye una alarma certificada.', 65], ['MQ3', 'Sensor de alcohol MQ-3', 'Para prácticas. No sirve para decidir si alguien puede conducir.', 59], ['TCS34725', 'Sensor de color TCS34725', 'Reconoce colores por I2C.', 99],
      ['VL53L0X', 'Sensor de distancia láser VL53L0X', 'Mide distancias cortas por tiempo de vuelo.', 95], ['TTP223', 'Sensor táctil TTP223', 'Botón capacitivo sin partes móviles.', 12], ['JOYSTICK', 'Módulo joystick', 'Dos ejes analógicos y botón para controles.', 32]] as const,
      (code, name, text, price) => [code, name, text, price, d('module', code, price % 2 ? 'var(--art-blue)' : 'var(--art-green)')]),
  ]],
  ['desarrollo', 'modulos', [
    ...each([['HC06', 'Módulo Bluetooth HC-06', 'Enlace serial inalámbrico en modo esclavo.', 105], ['NRF24', 'Módulo de radio NRF24L01', 'Comunica dos placas por radio de 2.4 GHz.', 39], ['LORA', 'Módulo LoRa SX1278', 'Radio de largo alcance para sensores remotos. Verifica la frecuencia permitida.', 149], ['NEO6M', 'Módulo GPS NEO-6M', 'Ubicación, velocidad y hora por satélite.', 169],
      ['DS3231', 'Reloj DS3231', 'Mantiene fecha y hora con respaldo de batería.', 65], ['MICROSD', 'Lector de microSD', 'Guarda lecturas y archivos desde tu placa.', 28], ['REL-2CH', 'Módulo relevador de 2 canales', 'Controla dos cargas desde salidas digitales.', 65], ['REL-4CH', 'Módulo relevador de 4 canales', 'Controla cuatro cargas desde salidas digitales.', 109], ['REL-8CH', 'Módulo relevador de 8 canales', 'Controla ocho cargas desde salidas digitales.', 179],
      ['CH340', 'Convertidor USB a TTL CH340', 'Programa y depura placas por puerto serial.', 45], ['CP2102', 'Convertidor USB a TTL CP2102', 'Puerto serial USB para placas y módulos.', 59], ['RS485', 'Módulo RS-485', 'Comunicación por cable a mayor distancia.', 29], ['DFPLAYER', 'Reproductor DFPlayer Mini', 'Reproduce audio desde una microSD.', 75], ['I2C-LCD', 'Adaptador I2C para LCD', 'Reduce los cables de una pantalla de caracteres.', 32],
      ['NIVELES', 'Convertidor de niveles lógicos', 'Conecta módulos de 3.3 V con placas de 5 V.', 18], ['PAM8403', 'Amplificador PAM8403', 'Amplificador estéreo compacto para bocinas pequeñas.', 25], ['TECLADO', 'Teclado matricial 4 × 4', 'Dieciséis teclas para claves y menús.', 39], ['SHIELD-CNC', 'Shield CNC', 'Monta controladores de motores a pasos para máquinas pequeñas.', 95], ['SHIELD-MOTOR', 'Shield para motores L293D', 'Conecta motores y servomotores a una placa tipo Uno.', 99], ['SHIELD-SENSOR', 'Shield para sensores', 'Lleva cada pin a un conector de tres vías.', 89]] as const,
      (code, name, text, price) => [code, name, text, price, d('module', code.replace('SHIELD-', 'SH-'), code.startsWith('REL') ? 'var(--art-blue)' : code.startsWith('SHIELD') ? 'var(--art-red)' : 'var(--art-navy)')]),
  ]],
  ['desarrollo', 'pantallas', [
    ...each([['LCD2004', 'Pantalla LCD 20×4', 'Cuatro líneas de texto para menús y lecturas.', 169, '20 × 4', 'var(--art-lcd-green)'], ['TM1637', 'Display de 4 dígitos TM1637', 'Reloj o contador con solo dos pines de control.', 45, '12:30', 'var(--art-signal)'], ['MAX7219', 'Matriz LED 8×8 MAX7219', 'Matriz de puntos para textos y figuras.', 69, '8 × 8', 'var(--art-signal)'], ['OLED13', 'Pantalla OLED 1.3 pulgadas', 'Pantalla gráfica con mayor tamaño de lectura.', 139, 'OLED', 'var(--art-blue-light)'], ['TFT18', 'Pantalla TFT a color 1.8 pulgadas', 'Pantalla a color para gráficos y menús.', 129, 'TFT', 'var(--art-yellow)']] as const,
      (code, name, text, price, label, color) => [code, name, text, price, d('screen', label, color)]),
  ]],
  ['desarrollo', 'motores', [
    ...each([['MG90S', 'Servomotor MG90S', 'Servomotor pequeño con engranes metálicos.', 85], ['MG995', 'Servomotor MG995', 'Servomotor de mayor fuerza para brazos y direcciones.', 135], ['MG996R', 'Servomotor MG996R', 'Servomotor con engranes metálicos para mecanismos pesados.', 149]] as const, (code, name, text, price) => [code, name, text, price, d('servo', code)]),
    ...each([['MOTOR-5V', 'Motor de corriente directa de 5 V', 'Motor pequeño para ventiladores y prácticas.', 18, '5V'], ['MOTOR-12V', 'Motor de corriente directa de 12 V', 'Motor para mecanismos y bombas sencillas.', 65, '12V'], ['N20', 'Micromotorreductor N20', 'Motor con reducción en formato muy pequeño.', 89, 'N20'], ['NEMA17', 'Motor a pasos NEMA 17', 'Motor de precisión para impresoras 3D y máquinas CNC.', 249, 'NEMA17']] as const, (code, name, text, price, label) => [code, name, text, price, d('motor', label)]),
    ...each([['A4988', 'Controlador A4988', 'Controla un motor a pasos bipolar con micropasos.', 39], ['DRV8825', 'Controlador DRV8825', 'Controlador de motor a pasos con micropasos finos.', 55], ['TB6612', 'Controlador TB6612FNG', 'Puente H eficiente para dos motores.', 59], ['PCA9685', 'Controlador de 16 servos PCA9685', 'Maneja varios servomotores por I2C.', 99]] as const, (code, name, text, price) => [code, name, text, price, d('module', code, 'var(--art-red)')]),
    ['CHASIS-2WD', 'Chasis para robot de 2 ruedas', 'Base, motores y llantas para un robot móvil. La placa se vende aparte.', 179, d('box', '2WD', 'var(--art-amber)')],
    ['CHASIS-4WD', 'Chasis para robot de 4 ruedas', 'Base con cuatro motores y llantas. La placa se vende aparte.', 289, d('box', '4WD', 'var(--art-amber)')],
    ['RUEDA-LOCA', 'Rueda loca', 'Tercer punto de apoyo para robots de dos ruedas.', 18, d('motor', 'LOCA')],
  ]],
  ['desarrollo', 'prototipado', [
    ['PROTO-830', 'Protoboard de 830 puntos', 'Más espacio para circuitos con varias etapas.', 75, d('proto', '830')],
    ['PROTO-170', 'Mini protoboard de 170 puntos', 'Formato pequeño con adhesivo para montar en un chasis.', 25, d('proto', '170', undefined, 9)],
    ...each([['MM', 'macho a macho'], ['MH', 'macho a hembra'], ['HH', 'hembra a hembra']] as const, (code, ends) => [`DUPONT-${code}`, `Cables Dupont ${ends} · 40 piezas`, `Cables de 20 cm, ${ends}, para unir módulos y placas.`, 45, d('ribbon', code)]),
    ['FENOL-5', 'Placa fenólica 5 × 5 cm', 'Placa con cobre en una cara para hacer tu propio circuito impreso.', 10, d('box', '5 × 5', 'var(--art-copper)')],
    ['FENOL-10', 'Placa fenólica 10 × 10 cm', 'Placa con cobre en una cara para hacer tu propio circuito impreso.', 22, d('box', '10 × 10', 'var(--art-copper)')],
    ['PERFORADA', 'Placa perforada', 'Placa con perforaciones para soldar circuitos definitivos.', 18, d('proto', 'PCB', 'var(--art-green)')],
    ['ALAMBRE-PB', 'Alambre para protoboard', 'Alambre rígido para conexiones limpias.', 39, d('spool', '22 AWG', 'var(--art-blue)')],
    ['CLORURO', 'Cloruro férrico', 'Solución para revelar placas fenólicas. Usa guantes, ventilación y desecha con cuidado.', 45, d('bottle', 'FeCl3', 'var(--art-brown)')],
  ]],
  ['herramientas', 'medicion', [
    ['MULTI-AUTO', 'Multímetro de rango automático', 'Selecciona la escala por ti. Consulta la categoría de seguridad del fabricante.', 429, d('meter', 'AUTO')],
    ['GANCHO', 'Amperímetro de gancho', 'Mide corriente sin abrir el circuito.', 489, d('meter', 'A~')],
    ['VOLT-PANEL', 'Voltímetro digital de panel', 'Muestra el voltaje de una fuente o batería.', 45, d('screen', '12.6 V', 'var(--art-signal)')],
    ['OSCILO', 'Osciloscopio de bolsillo', 'Visualiza señales de baja frecuencia en el banco.', 649, d('screen', '∿∿∿', 'var(--art-yellow)')],
  ]],
  ['herramientas', 'soldadura', [
    ['ESTACION', 'Estación de soldar', 'Temperatura ajustable y base para el cautín.', 799, d('box', '350 °C', 'var(--art-dark)')],
    ['CAUTIN-25', 'Cautín de 25 W', 'Para componentes sensibles y cables delgados.', 119, d('iron', '25 W')],
    ['CAUTIN-60', 'Cautín de 60 W', 'Para cables gruesos y conectores.', 179, d('iron', '60 W', 'var(--art-amber)')],
    ['PUNTAS-CAUTIN', 'Puntas de repuesto para cautín', 'Juego de formas para distintos trabajos.', 79, d('bag', 'PUNTAS')],
    ['LIMPIAPUNTAS', 'Limpiador de puntas', 'Fibra metálica que limpia sin enfriar la punta.', 69, d('bottle', 'FIBRA', 'var(--art-amber)')],
    ['SOLD-08', 'Soldadura de 0.8 mm', 'Alambre delgado para trabajos finos.', 139, d('spool', '0.8 mm', 'var(--art-metal)')],
    ['ISOPROP', 'Alcohol isopropílico', 'Limpia residuos de flux. Inflamable: úsalo con ventilación.', 65, d('bottle', 'ALCOHOL', 'var(--art-blue-soft)')],
    ['PISTOLA-CALOR', 'Pistola de calor', 'Aire caliente para termofit y desmontaje.', 389, d('iron', 'AIRE', 'var(--art-red)')],
  ]],
  ['herramientas', 'manual', [
    ['DESARM-CRUZ', 'Desarmador de cruz', 'Mango cómodo para tornillos de gabinete.', 45, d('driver', 'PH1', 'var(--art-blue)')],
    ['DESARM-PLANO', 'Desarmador plano', 'Para borneras y ajustes.', 42, d('driver', '3 mm', 'var(--art-red)')],
    ['PINZA-PUNTA', 'Pinza de punta', 'Sujeta y dobla terminales en espacios reducidos.', 89, d('plier', 'PUNTA', 'var(--art-blue)')],
    ['PINZA-PONCH', 'Pinza ponchadora', 'Fija terminales a presión en el cable.', 249, d('plier', 'CRIMP', 'var(--art-amber)')],
    ['CUTTER', 'Cutter de precisión', 'Corta cinta, aislante y pistas. Guarda la navaja al terminar.', 35, d('driver', 'CUT', 'var(--art-graphite)')],
    ['ALLEN', 'Llaves Allen · juego', 'Medidas comunes para impresoras 3D y chasis.', 69, d('bag', 'ALLEN')],
    ['BROCAS-PCB', 'Brocas para circuito impreso · juego', 'Brocas finas para perforar placas.', 79, d('bag', 'BROCAS')],
    ['MINITALADRO', 'Mini taladro', 'Perfora placas y pule piezas pequeñas. Usa lentes de seguridad.', 349, d('iron', 'TALADRO', 'var(--art-graphite)')],
    ['CINTA-AISL', 'Cinta de aislar negra', 'Aísla empalmes y agrupa cables.', 22, d('spool', '19 mm', 'var(--art-dark)')],
    ...each([['2.5', '25'], ['5', '50'], ['10', '100']] as const, (mm, code) => [`TERMO-${code}`, `Termofit de ${mm} mm · 1 metro`, 'Tubo que se contrae con calor para aislar uniones.', 9 + Number(mm), d('spool', `${mm} mm`, 'var(--art-graphite)')]),
    ['CINCHOS', 'Cinchos de plástico · 100 piezas', 'Ordena y sujeta cables.', 39, d('bag', 'CINCHOS')],
  ]],
  ['herramientas', 'montaje', [
    ...each([['CH', 'chica', 35], ['MD', 'mediana', 65], ['GD', 'grande', 119]] as const, (code, size, price) => [`CAJA-${code}`, `Caja ${size} para proyectos`, 'Gabinete de plástico para proteger tu circuito.', price, d('box', code, 'var(--art-graphite)')]),
    ['ORGANIZADOR', 'Organizador con divisiones', 'Separa componentes pequeños por valor.', 99, d('box', '24', 'var(--art-blue-soft)')],
    ['TORN-M3', 'Tornillos M3 · 50 piezas', 'Para placas, chasis e impresoras 3D.', 39, d('bag', 'M3 × 10')],
    ['TUERCA-M3', 'Tuercas M3 · 50 piezas', 'Complemento de los tornillos M3.', 25, d('bag', 'TUERCA')],
    ['ESPAC-M3', 'Espaciadores M3 · juego', 'Separan la placa del gabinete.', 69, d('bag', 'ESPAC.')],
    ['CARCASA-UNO', 'Carcasa para placa tipo Uno', 'Protege la placa y deja libres sus conectores.', 65, d('box', 'UNO', 'var(--art-blue)')],
    ['CARCASA-PI', 'Carcasa para Raspberry Pi 4', 'Cubierta con ranuras de ventilación. No incluye la computadora.', 119, d('box', 'PI 4', 'var(--art-red)')],
  ]],
  ['energia', 'reguladores', [
    ...each([['7806', '6 V'], ['7809', '9 V'], ['7812', '12 V'], ['7824', '24 V'], ['7905', '−5 V'], ['7912', '−12 V']] as const, (part, volts) => [part, `Regulador de voltaje ${part}`, `Regulador lineal con salida fija de ${volts}.`, 14, d('to220', part)]),
    ['AMS1117', 'Módulo regulador AMS1117 de 3.3 V', 'Alimenta sensores y radios de 3.3 V.', 15, d('module', 'AMS1117', 'var(--art-blue)')],
    ['XL4015', 'Módulo reductor XL4015', 'Baja el voltaje para cargas de mayor consumo.', 65, d('module', 'XL4015', 'var(--art-blue)')],
    ['XL6009', 'Módulo elevador XL6009', 'Eleva el voltaje con salida ajustable.', 55, d('module', 'XL6009', 'var(--art-navy)')],
    ['CARG-AA', 'Cargador para pilas AA y AAA', 'Solo para pilas recargables compatibles.', 149, d('adapter', 'AA')],
    ['CARG-18650', 'Cargador para celdas 18650', 'Cargador USB para celdas de litio. No incluye celdas.', 119, d('adapter', '18650')],
  ]],
  ['energia', 'baterias', [
    ...each([['PILA-AA', 'Pilas alcalinas AA · 4 piezas', 'Pilas para portapilas y equipos portátiles.', 59, 'AA', 'var(--art-amber)'], ['PILA-AAA', 'Pilas alcalinas AAA · 4 piezas', 'Pilas para controles e instrumentos.', 59, 'AAA', 'var(--art-amber)'], ['18650', 'Batería recargable 18650', 'Celda de litio. Usa cargador adecuado y no la perfores ni la pongas en corto.', 99, '18650', 'var(--art-blue)'],
      ['LIPO-1200', 'Batería LiPo de 3.7 V', 'Batería plana para proyectos portátiles. Requiere cargador para LiPo.', 135, 'LiPo', 'var(--art-metal)'], ['BAT-9VR', 'Batería recargable de 9 V', 'Alternativa reutilizable para instrumentos.', 129, '9V R', 'var(--art-green)'], ['BAT-12V', 'Batería sellada de 12 V', 'Respaldo para alarmas y sistemas pequeños.', 329, '12V', 'var(--art-dark)']] as const, (code, name, text, price, label, color) => [code, name, text, price, d('battery', label, color)]),
    ['CR2032', 'Pila de botón CR2032', 'Para relojes y memorias. Mantén fuera del alcance de los niños.', 15, d('pilot', 'CR2032', 'var(--art-metal)')],
    ['LR44', 'Pila de botón LR44 · 2 piezas', 'Para instrumentos pequeños. Mantén fuera del alcance de los niños.', 15, d('pilot', 'LR44', 'var(--art-metal)')],
    ['PORTA-2032', 'Portapila para CR2032', 'Soporte para soldar en placa. No incluye la pila.', 9, d('pilot', '+3V', 'var(--art-dark)')],
  ]],
  ['energia', 'fuentes', [
    ...each([['FUENTE-5V6A', 'Fuente conmutada de 5 V y 6 A', 'Para tiras LED y varias placas.', 189, '5V 6A'], ['FUENTE-12V5A', 'Fuente conmutada de 12 V y 5 A', 'Para tiras LED y motores.', 219, '12V 5A'], ['FUENTE-12V30A', 'Fuente conmutada de 12 V y 30 A', 'Para instalaciones de mayor consumo.', 549, '12V 30A'], ['FUENTE-VAR', 'Fuente de laboratorio variable', 'Voltaje y corriente ajustables para el banco.', 1490, '0-30 V']] as const,
      (code, name, text, price, label) => [code, name, text, price, d('box', label, 'var(--art-steel)')]),
    ['ELIM-9V', 'Eliminador de 9 V', 'Adaptador de pared para placas tipo Uno y efectos de audio.', 109, d('adapter', '9V')],
    ['TRAFO-12', 'Transformador de 12 V y 1 A', 'Reduce el voltaje de línea. Instálalo aislado y con fusible.', 129, d('relay', '12V~')],
    ['TRAFO-24', 'Transformador de 24 V y 1 A', 'Reduce el voltaje de línea. Instálalo aislado y con fusible.', 159, d('relay', '24V~')],
    ['INVERSOR', 'Inversor de 12 V a 120 V', 'Alimenta equipos pequeños desde una batería de auto.', 459, d('box', '120V~', 'var(--art-blue)')],
  ]],
  ['energia', 'cables', [
    ...each([['USB-AB', 'Cable USB A a B', 'Para placas tipo Uno e impresoras.', 39, 'A-B', 'var(--art-blue)'], ['USB-MINI', 'Cable mini USB', 'Para placas tipo Nano y cámaras.', 35, 'MINI', 'var(--art-dark)'], ['USB-CC', 'Cable USB-C a USB-C', 'Para carga y datos entre equipos USB-C.', 85, 'C-C', 'var(--art-graphite)'], ['HDMI', 'Cable HDMI', 'Conecta una computadora de placa única a un monitor.', 89, 'HDMI', 'var(--art-dark)']] as const, (code, name, text, price, label, color) => [code, name, text, price, d('ribbon', label, color)]),
    ...each([['R', 'rojo', 'var(--art-red)'], ['N', 'negro', 'var(--art-dark)']] as const, (code, color, hex) => [`CABLE-${code}`, `Cable ${color} calibre 22 · 5 metros`, 'Cable flexible para alimentación y señales.', 35, d('spool', '5 m', hex)]),
    ['BOCINA', 'Cable bicolor para bocina · 5 metros', 'Cable doble rojo y negro para audio y 12 V.', 55, d('spool', 'R/N', 'var(--art-amber)')],
  ]],
];

const rows = series.flatMap(([category, type, items]) => items.map(([code, name, description, pesos, drawing]) => ({ sku: `ES-${code}`, category, type, name, description, pesos, drawing })));
export const seriesProducts: readonly Product[] = rows.map(({ sku, category, name, description, pesos }, index) => ({
  sku, name, category, description, price_cents: pesos * 100, stock_demo: index % 17 === 9 ? 0 : 3 + (index * 7) % 38,
}));
export const seriesTypes: Readonly<Record<string, SeriesType>> = Object.fromEntries(rows.map(row => [row.sku, row.type]));
export const seriesDrawings: Readonly<Record<string, Drawing>> = Object.fromEntries(rows.map(row => [row.sku, row.drawing]));
