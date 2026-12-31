/* Desenho do pet a partir da descrição (sem foto e sem IA).
   Monta um bichinho em SVG com espécie, porte, cores, manchas, pelo e orelhas. */
'use strict';

const APARENCIA_PADRAO = {
  porte: 'medio', pelo: 'curto', orelhas: 'auto', manchas: 'focinho',
  cor2: '#f5e6d3', olhos: '#3b2a1a',
};

function clarear(hex, f) {
  const n = parseInt((hex || '#c9906b').replace('#', ''), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const m = (c) => Math.round(c + (255 - c) * f);
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}
function escurecer(hex, f) {
  const n = parseInt((hex || '#c9906b').replace('#', ''), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const m = (c) => Math.round(c * (1 - f));
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}

function desenhoSvg(p) {
  const a = Object.assign({}, APARENCIA_PADRAO, p.aparencia || {});
  const gato = p.especie === 'gato';
  const cor = p.cor || '#c9906b';
  const cor2 = a.cor2 || clarear(cor, 0.6);
  const contorno = escurecer(cor, 0.35);
  const orelhas = a.orelhas === 'auto' ? (gato ? 'pontudas' : 'caidas') : a.orelhas;
  // Porte muda a proporção: filhote/pequeno tem cabeça mais redonda e olhos maiores.
  const P = { pequeno: { rx: 58, ry: 56, olho: 13, foc: 0.9 }, medio: { rx: 62, ry: 55, olho: 11.5, foc: 1 }, grande: { rx: 66, ry: 56, olho: 10.5, foc: 1.15 } }[a.porte] || { rx: 62, ry: 55, olho: 11.5, foc: 1 };
  const cx = 100, cy = 110;
  const partes = [];

  // Orelhas (atrás da cabeça)
  if (orelhas === 'caidas') {
    partes.push(`<ellipse cx="${cx - P.rx + 6}" cy="${cy - 5}" rx="20" ry="42" fill="${a.manchas === 'orelhas' ? cor2 : escurecer(cor, 0.15)}" stroke="${contorno}" stroke-width="3" transform="rotate(18 ${cx - P.rx + 6} ${cy - 5})"/>`);
    partes.push(`<ellipse cx="${cx + P.rx - 6}" cy="${cy - 5}" rx="20" ry="42" fill="${a.manchas === 'orelhas' ? cor2 : escurecer(cor, 0.15)}" stroke="${contorno}" stroke-width="3" transform="rotate(-18 ${cx + P.rx - 6} ${cy - 5})"/>`);
  } else {
    const alta = orelhas === 'pontudas' ? 62 : 52;
    const lado = (s) => {
      const bx = cx + s * 38, topoX = cx + s * 50, topoY = cy - P.ry - alta + 30;
      return `<path d="M ${bx - s * 24} ${cy - 30} Q ${topoX - s * 4} ${topoY - 6} ${topoX} ${topoY} Q ${topoX + s * 10} ${topoY + 20} ${bx + s * 22} ${cy - 22} Z" fill="${cor}" stroke="${contorno}" stroke-width="3" stroke-linejoin="round"/>
        <path d="M ${bx - s * 12} ${cy - 34} Q ${topoX - s * 2} ${topoY + 14} ${topoX + s * 1} ${topoY + 16} Q ${topoX + s * 6} ${topoY + 26} ${bx + s * 12} ${cy - 30} Z" fill="#f4b6b6" opacity=".85"/>`;
    };
    partes.push(lado(-1), lado(1));
  }

  // Pelo longo ou encaracolado: tufos em volta da cabeça
  if (a.pelo === 'longo' || a.pelo === 'encaracolado') {
    const n = a.pelo === 'longo' ? 22 : 30, r = a.pelo === 'longo' ? 13 : 10;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2;
      const x = cx + Math.cos(ang) * (P.rx - 2), y = cy + Math.sin(ang) * (P.ry - 2);
      partes.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${cor}" stroke="${contorno}" stroke-width="2.5"/>`);
    }
  }

  // Cabeça
  partes.push(`<ellipse cx="${cx}" cy="${cy}" rx="${P.rx}" ry="${P.ry}" fill="${cor}" stroke="${a.pelo === 'curto' ? contorno : 'none'}" stroke-width="3"/>`);

  // Manchas
  if (a.manchas === 'olho') partes.push(`<ellipse cx="${cx - 24}" cy="${cy - 8}" rx="24" ry="22" fill="${cor2}"/>`);
  if (a.manchas === 'malhado') {
    partes.push(`<ellipse cx="${cx + 30}" cy="${cy - 30}" rx="20" ry="15" fill="${cor2}" transform="rotate(-20 ${cx + 30} ${cy - 30})"/>`);
    partes.push(`<ellipse cx="${cx - 34}" cy="${cy + 18}" rx="15" ry="11" fill="${cor2}"/>`);
    partes.push(`<ellipse cx="${cx - 8}" cy="${cy - 46}" rx="11" ry="7" fill="${cor2}"/>`);
  }
  if (a.manchas === 'mascara') partes.push(`<path d="M ${cx - 50} ${cy - 18} Q ${cx} ${cy - 40} ${cx + 50} ${cy - 18} Q ${cx + 40} ${cy + 8} ${cx} ${cy + 2} Q ${cx - 40} ${cy + 8} ${cx - 50} ${cy - 18} Z" fill="${cor2}"/>`);
  if (a.manchas === 'listras') for (let i = -1; i <= 1; i++) partes.push(`<path d="M ${cx + i * 14 - 5} ${cy - P.ry + 4} Q ${cx + i * 14} ${cy - P.ry + 20} ${cx + i * 14 + 5} ${cy - P.ry + 34}" stroke="${cor2}" stroke-width="7" fill="none" stroke-linecap="round"/>`);
  if (a.manchas === 'testa') partes.push(`<path d="M ${cx - 10} ${cy - P.ry + 6} Q ${cx} ${cy - 20} ${cx + 10} ${cy - P.ry + 6} Q ${cx + 18} ${cy + 10} ${cx} ${cy + 14} Q ${cx - 18} ${cy + 10} ${cx - 10} ${cy - P.ry + 6} Z" fill="${cor2}"/>`);

  // Focinho
  const fw = (gato ? 24 : 30) * P.foc, fh = (gato ? 18 : 23) * P.foc, fy = cy + 22;
  const focinhoDaMancha = ['focinho', 'testa', 'mascara'].includes(a.manchas);
  partes.push(`<ellipse cx="${cx}" cy="${fy}" rx="${fw}" ry="${fh}" fill="${focinhoDaMancha ? cor2 : clarear(cor, 0.3)}"/>`);

  // Olhos
  const ox = gato ? 25 : 24, oy = cy - 8;
  for (const s of [-1, 1]) {
    if (gato) {
      partes.push(`<ellipse cx="${cx + s * ox}" cy="${oy}" rx="${P.olho}" ry="${P.olho + 2}" fill="${a.olhos || '#7bbf4a'}" stroke="#2b1d14" stroke-width="2"/>`);
      partes.push(`<ellipse cx="${cx + s * ox}" cy="${oy}" rx="3" ry="${P.olho}" fill="#1b130d"/>`);
    } else {
      partes.push(`<circle cx="${cx + s * ox}" cy="${oy}" r="${P.olho}" fill="${a.olhos || '#2b1d14'}"/>`);
      partes.push(`<circle cx="${cx + s * ox}" cy="${oy}" r="${P.olho * 0.55}" fill="#1b130d"/>`);
    }
    partes.push(`<circle cx="${cx + s * ox + 3.5}" cy="${oy - 4}" r="${P.olho * 0.32}" fill="#fff"/>`);
  }

  // Bochechas
  partes.push(`<ellipse cx="${cx - 42}" cy="${cy + 18}" rx="9" ry="6" fill="#f49a9a" opacity=".45"/>`);
  partes.push(`<ellipse cx="${cx + 42}" cy="${cy + 18}" rx="9" ry="6" fill="#f49a9a" opacity=".45"/>`);

  // Nariz e boca
  const ny = fy - fh * 0.45;
  partes.push(gato
    ? `<path d="M ${cx - 6} ${ny} L ${cx + 6} ${ny} L ${cx} ${ny + 6} Z" fill="#e58a9a" stroke="#b5606f" stroke-width="1.5" stroke-linejoin="round"/>`
    : `<ellipse cx="${cx}" cy="${ny + 2}" rx="11" ry="8" fill="#2b1d14"/><ellipse cx="${cx - 3}" cy="${ny - 1}" rx="3.5" ry="2" fill="#fff" opacity=".6"/>`);
  const by = ny + (gato ? 7 : 10);
  partes.push(`<path d="M ${cx} ${by} L ${cx} ${by + 6} M ${cx - 12} ${by + 4} Q ${cx - 6} ${by + 12} ${cx} ${by + 6} Q ${cx + 6} ${by + 12} ${cx + 12} ${by + 4}" stroke="#2b1d14" stroke-width="2.5" fill="none" stroke-linecap="round"/>`);
  if (!gato) partes.push(`<path d="M ${cx - 6} ${by + 9} Q ${cx} ${by + 22} ${cx + 6} ${by + 9} Z" fill="#ef7f8f"/>`);
  if (gato) for (const s of [-1, 1]) for (const d of [-4, 4]) partes.push(`<path d="M ${cx + s * 18} ${by + d / 2} L ${cx + s * 46} ${by + d * 1.6 - 2}" stroke="#5a4636" stroke-width="1.6" opacity=".7"/>`);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">${partes.join('')}</svg>`;
}

function desenhoUrl(p) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(desenhoSvg(p));
}
