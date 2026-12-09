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
  // actor (opcional): {pin, as} de quien se identificó en la tablet del mostrador para esta acción
  async function call(action, data, actor) {
    if (!URL) throw new Error('Falta conectar la planilla de Google.');
    const cred = actor ? { pin: actor.pin, as: actor.as, by: actor.as } : { pin: pin.get(), by: who.get() };
    const body = JSON.stringify(Object.assign({ action: action }, cred, data || {}));
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 25000);
    let r;
    try { r = await fetch(URL, { method: 'POST', body: body, signal: ctrl.signal }); }
    catch (e) { throw new Error(e.name === 'AbortError' ? 'La planilla tardó demasiado. Probá de nuevo.' : 'Sin conexión. Revisá la señal y probá de nuevo.'); }
    finally { clearTimeout(timer); }
    let j;
    try { j = await r.json(); } catch (e) { throw new Error('La planilla respondió algo raro. Probá de nuevo.'); }
    if (!j.ok) {
      const err = new Error(j.error || 'Error');
      err.auth = j.auth === true || (!(j.v >= 3) && /PIN/.test(j.error || ''));   // PIN mal o faltante
      err.pin = err.auth && !actor;                                              // el PIN de este equipo: hay que volver a entrar
      throw err;
    }
    if (j.who && !actor) who.set(j.who);   // el nombre sale del PIN de cada uno (hoja Equipo)
    return j;
  }
  const nonce = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
  return { call: call, pin: pin, who: who, nonce: nonce, ready: !!URL };
})();
