/* Cabo Beach · links de la tarjeta del cliente y de WhatsApp */
window.CBWA = (function () {
  const CARD_URL = 'https://cabo-beach.github.io/';
  /* Argentina: 549 + código de área sin 0 + número sin 15 (10 dígitos). Con + y otro país: tal cual. */
  function number(p) {
    const raw = String(p || '').trim();
    let d = raw.replace(/\D/g, '');
    if (!d) return '';
    if (/^(\+|00)/.test(raw)) { d = d.replace(/^00/, ''); if (!d.startsWith('54')) return d; }
    if (d.startsWith('54')) { d = d.slice(2); if (d.startsWith('9')) d = d.slice(1); }
    if (d.startsWith('0')) d = d.slice(1);
    if (d.length === 12) for (const i of [2, 3, 4]) if (d.substr(i, 2) === '15') { d = d.slice(0, i) + d.slice(i + 2); break; }
    return '549' + d;
  }
  const ok = n => n.startsWith('549') ? /^549(11|2|3)\d{8,9}$/.test(n) && n.length === 13 : n.length >= 8 && n.length <= 15;
  const pretty = n => n.startsWith('549') ? `+54 9 ${n.slice(3, -4)}-${n.slice(-4)}` : '+' + n;
  const first = n => String(n || '').trim().split(/\s+/)[0] || '';
  const cardLink = c => CARD_URL + '#' + CB.hash(c);
  const to = (c, text) => { const n = number(c.phone); return n && ok(n) ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : ''; };
  const any = text => `https://wa.me/?text=${encodeURIComponent(text)}`;
  const burnMsg = c => `¡Disfrutá tu licuado, ${first(c.name)}! Te quedan ${Math.max(0, c.total - c.used)} de ${c.total}. Tu tarjeta: ${cardLink(c)}`;
  const saleMsg = c => `¡Hola ${first(c.name)}! Esta es tu tarjeta de temporada Cabo Beach: ${c.total} licuados. Guardá este link y mostrá el QR en la barra cada vez que quieras uno: ${cardLink(c)}`;
  return { CARD_URL, number, ok, pretty, first, cardLink, to, any, burnMsg, saleMsg };
})();
