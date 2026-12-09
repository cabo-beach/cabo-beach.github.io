/* Cabo Beach · dibujo compartido de la tarjeta (frente, sellos, QR) */
window.CB = (function () {
  /* Raíz del sitio (este archivo vive en shared/): así las imágenes cargan desde cualquier página */
  const BASE = (() => { try { return new URL('../', document.currentScript.src).href; } catch (e) { return ''; } })();
  const SAGE = '#6f7c6c', SAGE_D = '#4f5a4d', CREAM = '#ebe1d1';
  const f = n => n.toFixed(1);

  function spiral(cx, cy, R, turns) {
    const max = turns * 2 * Math.PI; let d = '';
    for (let t = 0; t <= max; t += 0.18) {
      const r = R * t / max;
      d += (d ? 'L' : 'M') + f(cx + r * Math.cos(t)) + ' ' + f(cy + r * Math.sin(t));
    }
    return d;
  }
  function rays(cx, cy, r1, r2, n) {
    let d = '';
    for (let i = 0; i < n; i++) {
      const a = i / n * 2 * Math.PI;
      d += 'M' + f(cx + r1 * Math.cos(a)) + ' ' + f(cy + r1 * Math.sin(a)) +
           'L' + f(cx + r2 * Math.cos(a)) + ' ' + f(cy + r2 * Math.sin(a));
    }
    return d;
  }
  function sun(color, cls) {
    return `<img class="${cls || ''}" src="${BASE}brand/sun.png" alt="">`;
    return `<svg class="${cls || ''}" viewBox="0 0 100 100" aria-hidden="true"><g fill="none" stroke="${color}" stroke-linecap="round"><path d="${spiral(50, 50, 31, 3.3)}" stroke-width="5.5"/><path d="${rays(50, 50, 39, 46, 24)}" stroke-width="4.5"/></g></svg>`;
  }
  function wobble(seed, R) {
    let d = '';
    for (let i = 0; i <= 48; i++) {
      const a = i / 48 * 2 * Math.PI;
      const r = R * (1 + 0.03 * Math.sin(a * 3 + seed) + 0.015 * Math.sin(a * 7 + seed * 2));
      d += (d ? 'L' : 'M') + f(50 + r * Math.cos(a)) + ' ' + f(50 + r * Math.sin(a));
    }
    return d + 'Z';
  }

  /* Patrón de caracoles y estrellas, como el fondo del ticket impreso */
  function star(x, y, s, rot) {
    let d = '';
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * 2 * Math.PI - Math.PI / 2, r = i % 2 ? s * .38 : s;
      d += (d ? 'L' : 'M') + f(x + r * Math.cos(a)) + ' ' + f(y + r * Math.sin(a));
    }
    return `<path d="${d}Z" transform="rotate(${rot} ${x} ${y})"/>`;
  }
  function scallop(x, y, s, rot) {
    let ribs = '';
    for (let i = 1; i < 6; i++) { const a = Math.PI + i / 6 * Math.PI; ribs += `M0 0L${f(Math.cos(a) * s)} ${f(Math.sin(a) * s * .9)}`; }
    return `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="M0 0L${-s} ${-s * .2}A${s} ${s * .9} 0 0 1 ${s} ${-s * .2}Z${ribs}"/><path d="M${-s * .3} ${s * .1}h${s * .6}"/></g>`;
  }
  function snail(x, y, s, rot) {
    return `<g transform="rotate(${rot} ${x} ${y})"><path d="${spiral(x, y, s, 2.4)}"/></g>`;
  }
  function cone(x, y, s, rot) {
    return `<g transform="translate(${x} ${y}) rotate(${rot})"><ellipse rx="${s * .4}" ry="${s}"/><path d="M${-s * .38} ${-s * .3}q${s * .4} ${s * .2} ${s * .76} 0M${-s * .4} ${s * .1}q${s * .4} ${s * .2} ${s * .8} 0M${-s * .3} ${s * .5}q${s * .3} ${s * .15} ${s * .6} 0"/></g>`;
  }
  const PATTERN = (() => {
    const shapes = star(30, 34, 20, 8) + scallop(98, 28, 16, -15) + snail(146, 60, 11, 0) +
      cone(70, 86, 13, 40) + scallop(24, 120, 13, 20) + star(118, 120, 15, -20) + snail(64, 150, 8, 90) +
      cone(160, 150, 10, -30) + snail(16, 72, 6, 0);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="0 0 180 180"><g fill="none" stroke="#2f382e" stroke-opacity=".42" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${shapes}</g></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  })();

  function fmtDate(iso) {
    const [y, m, d] = String(iso || '').split('-');
    return y && m && d ? `${d}/${m}/${y}` : '';
  }
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  /* Frente de la tarjeta: el diseño original (brand/front.jpg) con la fecha al día */
  function front(o) {
    o = o || {};
    const line = (o.name ? esc(o.name) + ' · ' : '') + 'Válido hasta ' + esc(fmtDate(o.valid));
    return `<div class="cbf"><img src="${BASE}brand/front.jpg" alt="Cabo Beach · Ticket de temporada licuados 2026" width="1154" height="433"><span class="cbf-v">${line}</span></div>`;
  }

  /* Dorso: los 10 círculos originales dibujados a mano. used = ya quemados */
  function stamps(total, used, log) {
    let h = '';
    for (let i = 0; i < total; i++) {
      const on = i < used, k = i % 10;
      const when = on && log && log[i] ? new Date(log[i]).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' }) : '';
      h += `<div class="st${on ? ' on' : ''}" aria-label="Licuado ${i + 1}: ${on ? 'canjeado' : 'disponible'}"><img src="${BASE}brand/s${k}${on ? 'on' : ''}.png" alt="">${when ? `<span class="burn">${when}</span>` : ''}</div>`;
    }
    return `<div class="stamps">${h}</div>`;
  }

  /* QR como SVG con qrcode-generator */
  function qr(text) {
    const q = window.qrcode(0, 'M'); q.addData(text); q.make();
    const n = q.getModuleCount(), m = 4; let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
    return `<svg class="qr" viewBox="0 0 ${n + 2 * m} ${n + 2 * m}" shape-rendering="crispEdges" role="img" aria-label="Código QR de la tarjeta"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#1f241e"/></svg>`;
  }

  /* Link de la tarjeta del cliente: #CODIGO-USADOS-TOTAL-AAAAMMDD-Nombre */
  function asciiName(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24);
  }
  function hash(c) {
    return [c.code, c.used, c.total, String(c.valid || '').replace(/-/g, ''), asciiName(c.name)].filter(x => x !== '').join('-');
  }
  function parseHash(h) {
    const p = String(h || '').replace(/^#/, '').split('-');
    if (!/^[A-Z0-9]{6}$/.test(p[0] || '')) return null;
    const v = p[3] || '';
    return {
      code: p[0], used: Math.max(0, +p[1] || 0), total: Math.max(1, +p[2] || 10),
      valid: /^\d{8}$/.test(v) ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6)}` : '',
      name: p.slice(4).join(' ')
    };
  }
  /* El QR de la tarjeta es un link a cabo-beach.github.io/c/#CODIGO: la cámara del celu lo abre en el
     navegador y esa página salta a la caja (privada, solo el dueño) con la tarjeta elegida. */
  const SCAN_URL = 'https://cabo-beach.github.io/c/';
  const qrText = code => SCAN_URL + '#' + code;

  return { sun, front, stamps, qr, hash, parseHash, qrText, fmtDate, esc, SAGE, SAGE_D, CREAM };
})();
