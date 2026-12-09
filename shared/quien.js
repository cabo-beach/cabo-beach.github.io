/* Cabo Beach · "¿Quién sos?" para la tablet del mostrador.
   La tablet entra con el PIN de Mostrador (solo mira). Para quemar, vender o deshacer,
   cada uno toca su nombre y pone su PIN: la acción queda anotada a su nombre. */
window.CBQuien = (function () {
  let last = '';   // el último que se identificó en esta tablet: queda elegido para el próximo
  const css = `
.cbq{position:fixed;inset:0;z-index:30;background:rgba(20,24,19,.62);display:grid;place-items:center;padding:14px}
.cbq-p{width:min(520px,100%);max-height:100%;overflow:auto;background:var(--paper,#fffdf8);color:var(--ink,#252b23);border-radius:22px;padding:18px;box-shadow:0 20px 60px rgba(0,0,0,.35)}
.cbq h2{font:400 26px/1.15 Delius,system-ui,sans-serif;margin:0 0 12px;text-wrap:balance}
.cbq-n{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px}
.cbq-n button{min-height:56px;border-radius:14px;border:1.5px solid var(--line,#ddd3c2);background:var(--paper,#fffdf8);color:var(--ink,#252b23);font:800 18px Nunito,system-ui,sans-serif;cursor:pointer}
.cbq-n button[aria-pressed=true]{background:var(--sage,#687369);border-color:var(--sage,#687369);color:var(--cream,#e0d3c3)}
.cbq-d{display:flex;justify-content:center;gap:12px;margin:16px 0 4px;min-height:22px}
.cbq-d i{width:16px;height:16px;border-radius:50%;border:2px solid var(--soft,#6b7468)}
.cbq-d i.on{background:var(--ink,#252b23);border-color:var(--ink,#252b23)}
.cbq-m{text-align:center;font-weight:800;min-height:1.5em;margin:4px 0 10px;color:var(--soft,#6b7468)}
.cbq-m.err{color:light-dark(#9a3412,#ffb38f)}
.cbq-k{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.cbq-k button{min-height:60px;border-radius:14px;border:0;background:light-dark(#ece5d8,#323a30);color:var(--ink,#252b23);font:800 24px Nunito,system-ui,sans-serif;cursor:pointer}
.cbq-k button.ok{background:var(--sun,#c4552f);color:#fff}
.cbq-k button:disabled{opacity:.4;cursor:default}
.cbq-x{display:block;margin:12px auto 0;background:none;border:0;color:var(--ink,#252b23);font:700 16px Nunito,system-ui,sans-serif;text-decoration:underline;min-height:44px;cursor:pointer}
.cbq button:focus-visible{outline:3px solid var(--sun,#c4552f);outline-offset:2px}`;
  let styled = false;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* run(team, título, fn): abre la ventana; con nombre + PIN llama fn({pin, as}).
     Si el PIN no corresponde, avisa y deja probar de nuevo. Devuelve lo que devuelva fn, o null si cancelan. */
  function run(team, title, fn) {
    if (!styled) { const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st); styled = true; }
    return new Promise((resolve, reject) => {
      const people = (team || []).filter(t => t && t.name);
      let name = people.some(t => t.name === last) ? last : (people.length === 1 ? people[0].name : '');
      let digits = '', msg = '', bad = false, busy = false;
      const prevFocus = document.activeElement;
      const box = document.createElement('div');
      box.className = 'cbq'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', title);
      document.body.appendChild(box);
      const lenOf = () => ((people.find(t => t.name === name) || {}).len) || 4;

      function render() {
        const len = lenOf();
        const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'];
        box.innerHTML = `<div class="cbq-p">
          <h2>${esc(title)}</h2>
          ${people.length ? `<div class="cbq-n" role="group" aria-label="Quién sos">${people.map(t => `<button type="button" data-n="${esc(t.name)}" aria-pressed="${t.name === name}">${esc(t.name)}</button>`).join('')}</div>`
            : '<p class="cbq-m err">No hay nadie cargado en la hoja Equipo de la planilla.</p>'}
          <div class="cbq-d" aria-hidden="true">${name ? Array.from({ length: Math.max(len, digits.length) }, (_, i) => `<i class="${i < digits.length ? 'on' : ''}"></i>`).join('') : ''}</div>
          <p class="cbq-m${bad ? ' err' : ''}" role="status">${esc(busy ? 'Verificando…' : msg || (name ? 'PIN de ' + name : 'Tocá tu nombre'))}</p>
          <div class="cbq-k">${keys.map(k => k === 'del' ? '<button type="button" data-k="del" aria-label="Borrar">⌫</button>'
            : k === 'ok' ? `<button type="button" class="ok" data-k="ok" aria-label="Listo" ${digits && name ? '' : 'disabled'}>✓</button>`
            : `<button type="button" data-k="${k}" ${name ? '' : 'disabled'}>${k}</button>`).join('')}</div>
          <button type="button" class="cbq-x" data-x>Cancelar</button></div>`;
      }
      function close() { document.removeEventListener('keydown', onKey, true); box.remove(); if (prevFocus && prevFocus.focus) prevFocus.focus(); }
      async function submit() {
        if (busy || !name || !digits) return;
        busy = true; bad = false; render();
        try { const r = await fn({ pin: digits, as: name }); last = name; close(); resolve(r); }
        catch (e) {
          if (e && e.auth) { busy = false; digits = ''; msg = e.message; bad = true; render(); }
          else { close(); reject(e); }
        }
      }
      function press(k) {
        if (busy) return;
        if (k === 'del') digits = digits.slice(0, -1);
        else if (k === 'ok') { submit(); return; }
        else if (name && digits.length < 8) digits += k;
        msg = ''; bad = false; render();
        if (digits.length >= lenOf()) submit();   // con el último número ya entra, sin tocar nada más
      }
      function onKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); close(); resolve(null); }
        else if (/^\d$/.test(e.key)) { e.preventDefault(); press(e.key); }
        else if (e.key === 'Backspace') { e.preventDefault(); press('del'); }
        else if (e.key === 'Enter') { e.preventDefault(); press('ok'); }
      }
      box.addEventListener('click', e => {
        const n = e.target.closest('[data-n]'), k = e.target.closest('[data-k]');
        if (e.target.closest('[data-x]') || e.target === box) { if (!busy) { close(); resolve(null); } return; }
        if (n && !busy) { name = n.dataset.n; digits = ''; msg = ''; bad = false; render(); const f = box.querySelector('[data-k="1"]'); if (f) f.focus(); }
        else if (k && !k.disabled) press(k.dataset.k);
      });
      document.addEventListener('keydown', onKey, true);
      render();
      const f = box.querySelector(name ? '[data-k="1"]' : '[data-n]'); if (f) f.focus();
    });
  }
  return { run: run };
})();
