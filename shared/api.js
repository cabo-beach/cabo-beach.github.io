/* Cabo Beach · conexión con la planilla (servidor de Google Apps Script) */
window.CBAPI = (function () {
  const URL = window.CB_API || '';
  const store = {
    get: k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } },
    del: k => { try { localStorage.removeItem(k); } catch (e) { /* sin almacenamiento */ } }
  };
  const pin = { get: () => store.get('cb_pin'), set: v => store.set('cb_pin', v), clear: () => store.del('cb_pin') };
  const who = { get: () => store.get('cb_who'), set: v => store.set('cb_who', v) };
  async function call(action, data) {
    if (!URL) throw new Error('Falta conectar la planilla de Google.');
    const body = JSON.stringify(Object.assign({ action: action, pin: pin.get(), by: who.get() }, data || {}));
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 25000);
    let r;
    try { r = await fetch(URL, { method: 'POST', body: body, signal: ctrl.signal }); }
    catch (e) { throw new Error(e.name === 'AbortError' ? 'La planilla tardó demasiado. Probá de nuevo.' : 'Sin conexión. Revisá la señal y probá de nuevo.'); }
    finally { clearTimeout(timer); }
    let j;
    try { j = await r.json(); } catch (e) { throw new Error('La planilla respondió algo raro. Probá de nuevo.'); }
    if (!j.ok) { const err = new Error(j.error || 'Error'); err.pin = /PIN/.test(j.error || ''); throw err; }
    if (j.who) who.set(j.who);   // el nombre sale del PIN de cada uno (hoja Equipo)
    return j;
  }
  const nonce = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
  return { call: call, pin: pin, who: who, nonce: nonce, ready: !!URL };
})();
