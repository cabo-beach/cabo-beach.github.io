/**
 * Cabo Beach · servidor de las tarjetas de temporada de licuados.
 *
 * Va pegado en la planilla "Cabo Beach · Tarjetas": Extensiones → Apps Script.
 *   1) Ejecutá setup() una vez: arma las hojas, carga las tarjetas a importar y crea los PIN.
 *   2) Implementar → Nueva implementación → Aplicación web
 *      Ejecutar como: Yo · Quién tiene acceso: Cualquier usuario.
 *   Para actualizar el código: pegalo, guardá y en Implementar → Administrar implementaciones
 *   tocá el lápiz → Versión: Nueva versión → Implementar (la URL no cambia).
 *
 * La planilla es la base de datos: cada fila de "Tarjetas" es un cliente y cada fila de
 * "Canjes" es un licuado entregado. En "Equipo" cada persona tiene su PIN: así queda
 * registrado quién vendió y quién quemó cada licuado. Un PIN con rol "Mostrador" es para la
 * tablet compartida: solo mira, y para quemar o vender cada uno elige su nombre y pone su PIN.
 */
const VERSION = 3;
const HOJA_T = 'Tarjetas', HOJA_C = 'Canjes', HOJA_A = 'Ajustes', HOJA_E = 'Equipo';
const COLS = ['Código', 'Nombre', 'WhatsApp', 'Pago', 'Precio', 'Licuados', 'Usados', 'Quedan', 'Vendida', 'Vence', 'Temporada', 'Canjes', 'Vendió'];
const COL_TEXTO = [1, 2, 3, 4, 10, 11, 12, 13];   // columnas guardadas como texto (el WhatsApp con + no se rompe)
const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const DESHACER_MIN = 30;                            // el equipo puede deshacer un canje hasta 30 min después
const MAX_FALLOS_PIN = 15;                          // después, 10 minutos de espera

/* ---------- entrada web ---------- */
function doGet(e) { return salida_((e && e.parameter) || {}); }
function doPost(e) {
  let p = {};
  try { p = JSON.parse(e.postData.contents); } catch (err) { /* cuerpo inválido */ }
  return salida_(p);
}
function salida_(p) {
  let r;
  try { r = Object.assign({ ok: true, v: VERSION }, ruta_(p)); }
  catch (err) { r = { ok: false, v: VERSION, error: String((err && err.message) || err), auth: !!(err && err.auth) }; }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}

function ruta_(p) {
  const accion = String(p.action || '');
  if (accion === 'ping') return {};
  if (accion === 'get') {                                   // tarjeta del cliente: sin PIN, datos mínimos
    const f = buscar_(p.code);
    if (!f) throw new Error('Tarjeta no encontrada.');
    return { card: publica_(f.c) };
  }
  const cfg = ajustes_();
  const u = quien_(p.pin, cfg, p.as);
  const rol = u.role;
  const nombre = (u.name || String(p.by || '').trim() || (rol === 'owner' ? 'Dueño' : 'Equipo')).slice(0, 30);
  if (rol === 'counter' && ['login', 'list', 'card'].indexOf(accion) < 0) {
    throw new Error('En el mostrador, cada uno elige su nombre y pone su clave.');
  }
  if (accion === 'login') formatos_();
  const r = Object.assign({ role: rol, who: nombre }, accion_(accion, p, rol, nombre, cfg));
  if (rol === 'counter') r.team = equipoPublico_(cfg);              // nombres para el "¿Quién sos?" de la tablet
  if (p.as && r.card) { delete r.card.price; delete r.card.pay; delete r.card.by; }   // en la tablet no se ve la plata
  return r;
}
function accion_(accion, p, rol, nombre, cfg) {
  switch (accion) {
    case 'login': return { config: cfgPublica_(cfg) };
    case 'list': return { config: cfgPublica_(cfg), cards: filas_().map(x => vista_(x.c, rol)) };
    case 'card': {
      const f = buscar_(p.code);
      if (!f) throw new Error('No encontré la tarjeta ' + String(p.code || '') + '.');
      return { card: vista_(f.c, rol) };
    }
    case 'burn': return conLock_(() => quemar_(p, rol, nombre));
    case 'undo': return conLock_(() => deshacer_(p, rol, nombre));
    case 'sell': return conLock_(() => vender_(p, rol, cfg, nombre));
    case 'phone': return conLock_(() => telefono_(p, rol));
    case 'config':
      if (rol !== 'owner') throw new Error('Solo el dueño puede cambiar los ajustes.');
      return conLock_(() => guardarAjustes_(p.config || {}));
  }
  throw new Error('Acción desconocida.');
}

/* ---------- PIN: cada persona del equipo tiene el suyo ---------- */
// "como": en la tablet, el nombre que eligió la persona; el PIN tiene que ser de ese nombre.
function quien_(pin, cfg, como) {
  const cache = CacheService.getScriptCache();
  const fallos = Number(cache.get('fallos') || 0);
  if (fallos >= MAX_FALLOS_PIN) throw errAuth_('Demasiados PIN incorrectos. Esperá 10 minutos.');
  pin = String(pin || '').trim();
  const u = pin && equipo_(cfg).find(x => mismoPin_(x.pin, pin));
  if (!u) {
    cache.put('fallos', String(fallos + 1), 600);
    throw errAuth_(pin ? 'PIN incorrecto.' : 'Falta el PIN.');
  }
  if (como && normNombre_(como) !== normNombre_(u.name)) throw errAuth_('Ese PIN no es de ' + String(como).slice(0, 30) + '.');
  return u;
}
function rolDe_(v) { v = String(v || ''); return /due/i.test(v) ? 'owner' : /mostr/i.test(v) ? 'counter' : 'staff'; }
function errAuth_(m) { const e = new Error(m); e.auth = true; return e; }
function normNombre_(s) { return String(s || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
function equipoPublico_(cfg) {
  return equipo_(cfg).filter(x => x.role !== 'counter').map(x => ({ name: x.name, len: Math.max(4, String(x.pin).length) }));
}
// La columna PIN como texto, así un PIN que empieza con 0 no pierde el cero (una vez cada 6 horas).
function formatos_() {
  const cache = CacheService.getScriptCache();
  if (cache.get('fmt')) return;
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJA_E);
  if (sh) sh.getRange(1, 2, sh.getMaxRows(), 1).setNumberFormat('@');
  cache.put('fmt', '1', 21600);
}
// "0123" y 123 son el mismo PIN (Sheets a veces le saca el cero de adelante)
function mismoPin_(a, b) {
  a = String(a).trim(); b = String(b).trim();
  return a === b || (/^\d+$/.test(a) && /^\d+$/.test(b) && Number(a) === Number(b));
}
// Hoja "Equipo": Nombre | PIN | Rol (Dueño, Empleado o Mostrador). Sin esa hoja, los PIN viejos de "Ajustes".
function equipo_(cfg) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJA_E);
  if (!sh) {
    return [{ name: '', pin: cfg.pinOwner, role: 'owner' }, { name: '', pin: cfg.pinStaff, role: 'staff' }].filter(x => x.pin);
  }
  return sh.getDataRange().getValues().slice(1)
    .map(r => ({ name: String(r[0] || '').trim(), pin: String(r[1] || '').trim(), role: rolDe_(r[2]) }))
    .filter(x => x.name && x.pin);
}

/* ---------- acciones ---------- */
function quemar_(p, rol, nombre) {
  const cache = CacheService.getScriptCache();
  const f = buscar_(p.code);
  if (!f) throw new Error('Tarjeta no encontrada.');
  const nonce = p.nonce ? 'n:' + String(p.nonce).slice(0, 40) : '';
  if (nonce && cache.get(nonce)) return { card: vista_(f.c, rol), repetido: true };   // doble toque: no quema dos veces
  const c = f.c;
  if (c.used >= c.total) throw new Error('A ' + primerNombre_(c.name) + ' no le quedan licuados.');
  c.used += 1;
  c.log.push(Date.now());
  escribir_(f.fila, c);
  if (nonce) cache.put(nonce, '1', 600);
  registrar_(c, 'Canje', nombre);
  return { card: vista_(c, rol) };
}

function deshacer_(p, rol, nombre) {
  const f = buscar_(p.code);
  if (!f) throw new Error('Tarjeta no encontrada.');
  const c = f.c;
  if (c.used <= 0) throw new Error('Esta tarjeta no tiene canjes para deshacer.');
  const ultimo = c.log[c.log.length - 1] || 0;
  if (rol !== 'owner' && Date.now() - ultimo > DESHACER_MIN * 60000) {
    throw new Error('Solo se puede deshacer un canje de los últimos ' + DESHACER_MIN + ' minutos. Pedíselo al dueño.');
  }
  c.used -= 1;
  c.log.pop();
  escribir_(f.fila, c);
  registrar_(c, 'Deshecho', nombre);
  return { card: vista_(c, rol) };
}

function vender_(p, rol, cfg, quien) {
  const nombre = String(p.name || '').trim().slice(0, 60);
  if (!nombre) throw new Error('Falta el nombre del cliente.');
  const usados = new Set(filas_().map(x => x.c.code));
  let code;
  do {
    code = '';
    for (let i = 0; i < 6; i++) code += ALFABETO[Math.floor(Math.random() * ALFABETO.length)];
  } while (usados.has(code));
  const precio = Number(p.price);
  const total = Math.round(Number(p.total));
  const c = {
    code: code, name: nombre, phone: String(p.phone || '').trim().slice(0, 30),
    pay: String(p.pay || 'Efectivo').slice(0, 20),
    price: isFinite(precio) && precio >= 0 ? precio : cfg.price,
    total: total >= 1 && total <= 30 ? total : cfg.total,
    used: 0, sold: Date.now(), valid: cfg.valid, season: cfg.season, log: [],
    by: quien
  };
  agregar_(c);
  return { card: vista_(c, rol) };
}

function telefono_(p, rol) {
  const f = buscar_(p.code);
  if (!f) throw new Error('Tarjeta no encontrada.');
  f.c.phone = String(p.phone || '').trim().slice(0, 30);
  escribir_(f.fila, f.c);
  return { card: vista_(f.c, rol) };
}

function guardarAjustes_(n) {
  const sh = hoja_(HOJA_A);
  const v = sh.getDataRange().getValues();
  const poner = (clave, valor) => {
    for (let i = 1; i < v.length; i++) {
      if (String(v[i][0]).trim() === clave) { sh.getRange(i + 1, 2).setValue(String(valor)); return; }
    }
  };
  if (n.price !== undefined && Number(n.price) >= 0) poner('precio', Math.round(Number(n.price)));
  if (n.ref !== undefined && Number(n.ref) >= 0) poner('referencia', Math.round(Number(n.ref)));
  if (n.total !== undefined && Number(n.total) >= 1 && Number(n.total) <= 30) poner('licuados', Math.round(Number(n.total)));
  if (n.valid && /^\d{4}-\d{2}-\d{2}$/.test(String(n.valid))) poner('vence', n.valid);
  if (n.season) poner('temporada', String(n.season).slice(0, 12));
  return { config: cfgPublica_(ajustes_()) };
}

/* ---------- planilla ---------- */
function hoja_(nombre) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nombre);
  if (!sh) throw new Error('Falta la hoja "' + nombre + '": ejecutá setup() en Apps Script.');
  return sh;
}
function filas_() {
  const v = hoja_(HOJA_T).getDataRange().getValues();
  const out = [];
  for (let i = 1; i < v.length; i++) {
    const c = aTarjeta_(v[i]);
    if (c.code) out.push({ fila: i + 1, c: c });
  }
  return out;
}
function buscar_(code) {
  code = String(code || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) return null;
  return filas_().find(x => x.c.code === code) || null;
}
function aTarjeta_(r) {
  const vendida = r[8];
  return {
    code: String(r[0] || '').trim().toUpperCase(),
    name: String(r[1] || '').trim(),
    phone: String(r[2] || '').trim(),
    pay: String(r[3] || ''),
    price: Number(r[4]) || 0,
    total: Number(r[5]) || 10,
    used: Number(r[6]) || 0,
    sold: vendida instanceof Date ? vendida.getTime() : (Number(vendida) || Date.parse(vendida) || 0),
    valid: fechaISO_(r[9]),
    season: String(r[10] || ''),
    log: String(r[11] || '').split(',').map(Number).filter(Boolean),
    by: String(r[12] || '')
  };
}
function aFila_(c) {
  return [c.code, c.name, c.phone, c.pay, c.price, c.total, c.used, Math.max(0, c.total - c.used),
    new Date(c.sold || Date.now()), c.valid, c.season, c.log.join(','), c.by || ''];
}
function escribir_(fila, c) { hoja_(HOJA_T).getRange(fila, 1, 1, COLS.length).setValues([aFila_(c)]); }
function agregar_(c) {
  const sh = hoja_(HOJA_T);
  sh.getRange(sh.getLastRow() + 1, 1, 1, COLS.length).setValues([aFila_(c)]);
}
function registrar_(c, que, quien) {
  const sh = hoja_(HOJA_C);
  sh.getRange(sh.getLastRow() + 1, 1, 1, 6).setValues([[new Date(), c.code, c.name, que, Math.max(0, c.total - c.used), String(quien || '').slice(0, 30)]]);
}
function conLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try { const r = fn(); SpreadsheetApp.flush(); return r; }
  finally { lock.releaseLock(); }
}
function ajustes_() {
  const v = hoja_(HOJA_A).getDataRange().getValues();
  const o = {};
  for (let i = 1; i < v.length; i++) if (v[i][0]) o[String(v[i][0]).trim()] = v[i][1];
  return {
    price: Number(o.precio) || 60000, ref: Number(o.referencia) || 80000, total: Number(o.licuados) || 10,
    valid: fechaISO_(o.vence) || '2027-03-31', season: String(o.temporada || '2026'),
    pinStaff: String(o.pin_equipo || '').trim(), pinOwner: String(o.pin_dueno || '').trim()
  };
}
function cfgPublica_(cfg) { return { price: cfg.price, ref: cfg.ref, total: cfg.total, valid: cfg.valid, season: cfg.season }; }
function vista_(c, rol) {
  const v = { code: c.code, name: c.name, phone: c.phone, total: c.total, used: c.used, valid: c.valid, season: c.season, log: c.log, sold: c.sold };
  if (rol === 'owner') { v.price = c.price; v.pay = c.pay; v.by = c.by; }   // la plata solo la ve el dueño
  return v;
}
function publica_(c) {
  return { code: c.code, name: primerNombre_(c.name), total: c.total, used: c.used, valid: c.valid, season: c.season, log: c.log };
}
function primerNombre_(n) { return String(n || '').trim().split(/\s+/)[0] || ''; }
function fechaISO_(v) {
  if (v instanceof Date) {
    const p2 = n => (n < 10 ? '0' : '') + n;
    return v.getFullYear() + '-' + p2(v.getMonth() + 1) + '-' + p2(v.getDate());
  }
  const s = String(v || '').trim();
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '';
}

/* ---------- instalación (ejecutar una vez) ---------- */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone('America/Argentina/Buenos_Aires');   // fechas en hora de Argentina
  let t = ss.getSheetByName(HOJA_T);
  if (!t) t = ss.insertSheet(HOJA_T);
  COL_TEXTO.forEach(col => t.getRange(1, col, t.getMaxRows(), 1).setNumberFormat('@'));
  t.getRange(2, 9, t.getMaxRows() - 1, 1).setNumberFormat('dd/mm/yyyy hh:mm');
  t.getRange(1, 1, 1, COLS.length).setValues([COLS]).setFontWeight('bold');
  t.setFrozenRows(1);

  let c = ss.getSheetByName(HOJA_C);
  if (!c) c = ss.insertSheet(HOJA_C);
  c.getRange(1, 2, c.getMaxRows(), 1).setNumberFormat('@');
  c.getRange(2, 1, c.getMaxRows() - 1, 1).setNumberFormat('dd/mm/yyyy hh:mm');
  c.getRange(1, 1, 1, 6).setValues([['Fecha', 'Código', 'Nombre', 'Qué', 'Quedan', 'Quién']]).setFontWeight('bold');
  c.setFrozenRows(1);

  let a = ss.getSheetByName(HOJA_A);
  if (!a) {
    a = ss.insertSheet(HOJA_A);
    a.getRange(1, 1, a.getMaxRows(), 2).setNumberFormat('@');
    a.getRange(1, 1, 6, 3).setValues([
      ['Clave', 'Valor', 'Para qué'],
      ['precio', '60000', 'Precio de la tarjeta para nuevas ventas'],
      ['referencia', '80000', 'Precio de 10 licuados sueltos (solo informativo)'],
      ['licuados', '10', 'Licuados por tarjeta'],
      ['vence', '2027-03-31', 'Vencimiento de las tarjetas nuevas (AAAA-MM-DD)'],
      ['temporada', '2026', 'Temporada']
    ]);
    a.getRange(1, 1, 1, 3).setFontWeight('bold');
    a.setFrozenRows(1);
  }

  // Equipo: una fila por persona con su PIN. Si había PIN viejos en Ajustes, arranca con esos.
  let e = ss.getSheetByName(HOJA_E);
  if (!e) {
    const viejo = ajustes_();
    const pin = n => { let s = String(1 + Math.floor(Math.random() * 9)); while (s.length < n) s += Math.floor(Math.random() * 10); return s; };
    e = ss.insertSheet(HOJA_E);
    e.getRange(1, 2, e.getMaxRows(), 1).setNumberFormat('@');
    e.getRange(1, 1, 3, 3).setValues([
      ['Nombre', 'PIN', 'Rol'],
      ['Dueño', viejo.pinOwner || pin(6), 'Dueño'],
      ['Empleado', viejo.pinStaff || pin(4), 'Empleado']
    ]);
    e.getRange(1, 1, 1, 3).setFontWeight('bold');
    e.setFrozenRows(1);
  }

  // Tarjetas a importar: una hoja cuya celda A1 dice "importar" y cada fila tiene una tarjeta en JSON.
  ss.getSheets().forEach(sh => {
    if (String(sh.getRange(1, 1).getValue()).trim().toLowerCase() !== 'importar') return;
    const ya = new Set(filas_().map(x => x.c.code));
    sh.getDataRange().getValues().slice(1).forEach(r => {
      let d;
      try { d = JSON.parse(String(r[0])); } catch (err) { return; }
      const code = String(d.code || '').toUpperCase();
      if (!/^[A-Z0-9]{6}$/.test(code) || ya.has(code)) return;
      agregar_({
        code: code, name: String(d.name || ''), phone: String(d.phone || ''), pay: String(d.pay || ''),
        price: Number(d.price) || 0, total: Number(d.total) || 10, used: Number(d.used) || 0,
        sold: Number(d.sold) || Date.now(), valid: String(d.valid || ''), season: String(d.season || ''),
        log: (d.log || []).map(Number).filter(Boolean), by: String(d.by || '')
      });
      ya.add(code);
    });
    ss.deleteSheet(sh);
  });
  // Hojas vacías que vienen por defecto ("Hoja 1")
  ss.getSheets().forEach(sh => {
    if ([HOJA_T, HOJA_C, HOJA_A, HOJA_E].indexOf(sh.getName()) < 0 && sh.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(sh);
  });
  ss.setActiveSheet(t);
  const gente = equipo_(ajustes_()).map(x => x.name + ' (' + ({ owner: 'dueño', counter: 'mostrador' }[x.role] || 'empleado') + '): ' + x.pin);
  Logger.log('Listo. ' + filas_().length + ' tarjetas. Equipo → ' + gente.join(' · '));
}
