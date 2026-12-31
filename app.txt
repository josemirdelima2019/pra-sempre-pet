/* Pra Sempre Pet, primeira versão (MVP).
   Tudo fica guardado no próprio celular (IndexedDB). Sem contas e sem servidor. */
'use strict';

// ---------- Banco no celular ----------
const DB_NOME = 'pra-sempre-pet';
let dbPromessa = null;
function abrirDb() {
  if (dbPromessa) return dbPromessa;
  dbPromessa = new Promise((ok, erro) => {
    const req = indexedDB.open(DB_NOME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('pets')) db.createObjectStore('pets', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('midias')) {
        const m = db.createObjectStore('midias', { keyPath: 'id' });
        m.createIndex('petId', 'petId');
      }
    };
    req.onsuccess = () => ok(req.result);
    req.onerror = () => erro(req.error);
  });
  return dbPromessa;
}
async function tx(loja, modo, fn) {
  const db = await abrirDb();
  return new Promise((ok, erro) => {
    const t = db.transaction(loja, modo);
    const store = t.objectStore(loja);
    let resultado;
    Promise.resolve(fn(store)).then((r) => { resultado = r; });
    t.oncomplete = () => ok(resultado);
    t.onerror = () => erro(t.error);
    t.onabort = () => erro(t.error);
  });
}
const pedir = (req) => new Promise((ok, erro) => { req.onsuccess = () => ok(req.result); req.onerror = () => erro(req.error); });
const db = {
  pets: () => tx('pets', 'readonly', (s) => pedir(s.getAll())),
  pet: (id) => tx('pets', 'readonly', (s) => pedir(s.get(id))),
  salvarPet: (p) => tx('pets', 'readwrite', (s) => pedir(s.put(p))),
  apagarPet: (id) => tx('pets', 'readwrite', (s) => pedir(s.delete(id))),
  midias: (petId) => tx('midias', 'readonly', (s) => pedir(s.index('petId').getAll(petId))),
  todasMidias: () => tx('midias', 'readonly', (s) => pedir(s.getAll())),
  midia: (id) => tx('midias', 'readonly', (s) => pedir(s.get(id))),
  salvarMidia: (m) => tx('midias', 'readwrite', (s) => pedir(s.put(m))),
  apagarMidia: (id) => tx('midias', 'readwrite', (s) => pedir(s.delete(id))),
};

// ---------- Ajudantes ----------
const $app = document.getElementById('app');
const $titulo = document.getElementById('titulo');
const $voltar = document.getElementById('voltar');
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hoje = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const dataBR = (iso) => { if (!iso) return ''; const [a, m, d] = iso.split('-'); return `${d}/${m}/${a}`; };
const emoji = (p) => ({ cao: '🐶', gato: '🐱', outro: '🐾' }[p?.especie] || '🐾');
const ele = (p) => (p?.sexo === 'femea' ? 'ela' : 'ele');
const Ele = (p) => (p?.sexo === 'femea' ? 'Ela' : 'Ele');
const urls = new Map();
function urlDe(m) {
  if (!m || !m.blob) return '';
  if (!urls.has(m.id)) urls.set(m.id, URL.createObjectURL(m.blob));
  return urls.get(m.id);
}
function aviso(texto) {
  const a = document.getElementById('aviso');
  a.textContent = texto; a.hidden = false;
  clearTimeout(aviso.t); aviso.t = setTimeout(() => { a.hidden = true; }, 2600);
}
function topo(titulo, voltarPara) {
  $titulo.textContent = titulo;
  $voltar.hidden = !voltarPara;
  $voltar.onclick = () => { location.hash = voltarPara; };
}
const usaDesenho = (p) => !p.fotoId || p.usarDesenho;
async function fotoDoPet(p) {
  if (!p) return '';
  if (usaDesenho(p)) return desenhoUrl(p);
  return urlDe(await db.midia(p.fotoId)) || desenhoUrl(p);
}
function avatarHtml(url, p, classe = '') {
  return url ? `<img class="avatar ${classe}" src="${url}" alt="">` : `<div class="avatar ${classe}">${emoji(p)}</div>`;
}
// Diminui fotos grandes para não lotar o celular.
function reduzirFoto(arquivo, max = 1600) {
  return new Promise((ok) => {
    if (!arquivo.type.startsWith('image/') || arquivo.type === 'image/gif') return ok(arquivo);
    const img = new Image();
    const u = URL.createObjectURL(arquivo);
    img.onload = () => {
      URL.revokeObjectURL(u);
      const esc2 = Math.min(1, max / Math.max(img.width, img.height));
      if (esc2 === 1 && arquivo.size < 1.5e6) return ok(arquivo);
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * esc2); c.height = Math.round(img.height * esc2);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => ok(b || arquivo), 'image/jpeg', 0.85);
    };
    img.onerror = () => { URL.revokeObjectURL(u); ok(arquivo); };
    img.src = u;
  });
}
// ---------- Aniversário ----------
const TIPOS_MOMENTO = { aniversario: '🎂 Aniversário', chegada: '🏠 Chegou em casa', festa: '🎉 Festa', passeio: '🌳 Passeio', conquista: '⭐ Conquista', outro: '💛 Outro' };
function aniversario(p) {
  if (!p?.nascimento) return null;
  const [a, m, d] = p.nascimento.split('-').map(Number);
  const agora = new Date(); agora.setHours(0, 0, 0, 0);
  let prox = new Date(agora.getFullYear(), m - 1, d);
  if (prox < agora) prox = new Date(agora.getFullYear() + 1, m - 1, d);
  const dias = Math.round((prox - agora) / 864e5);
  return { dias, idade: prox.getFullYear() - a, hoje: dias === 0 };
}
function textoAniversario(p) {
  const n = aniversario(p); if (!n) return '';
  const anos = n.idade === 1 ? '1 ano' : `${n.idade} anos`;
  if (p.partiu) return n.hoje ? `🎂 Hoje ${esc(p.nome)} faria ${anos} 💜` : '';
  if (n.hoje) return `🎂 Hoje é aniversário ${p.sexo === 'femea' ? 'da' : 'do'} ${esc(p.nome)}! ${anos}!`;
  if (n.dias <= 7) return `🎂 Aniversário ${p.sexo === 'femea' ? 'da' : 'do'} ${esc(p.nome)} em ${n.dias} ${n.dias === 1 ? 'dia' : 'dias'}`;
  return '';
}
// Cria um lembrete anual na agenda do celular (arquivo de calendário).
function baixarLembreteAniversario(p) {
  const [, m, d] = p.nascimento.split('-');
  const ano = new Date().getFullYear();
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Pra Sempre Pet//PT-BR', 'BEGIN:VEVENT',
    `UID:aniv-${p.id}@prasemprepet`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART;VALUE=DATE:${ano}${m}${d}`, 'RRULE:FREQ=YEARLY', `SUMMARY:🎂 Aniversário ${p.sexo === 'femea' ? 'da' : 'do'} ${p.nome}`,
    'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', `DESCRIPTION:Amanhã é aniversário ${p.sexo === 'femea' ? 'da' : 'do'} ${p.nome}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  a.download = `aniversario-${p.nome.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`;
  document.body.appendChild(a); a.click(); a.remove();
}

function petVazio() {
  return {
    id: novoId(), nome: '', especie: 'cao', sexo: 'macho', raca: '', nascimento: '', cor: '#c9906b', fotoId: null,
    aparencia: { ...APARENCIA_PADRAO }, usarDesenho: false,
    jeito: { energia: 'equilibrado', brinquedo: '', manias: '', lugar: '', comida: '' },
    rotina: [], checks: {}, momentos: [], cartas: [], partiu: null, velas: 0,
    vivo: { refeicoes: 0, carinhos: 0, brincadeiras: 0 }, criado: Date.now(),
  };
}

// ---------- Manias, humor da hora e lembranças ----------
const MANIAS = {
  rabo: 'Corre atrás do rabo', barriga: 'Dorme de barriga pra cima', rolar: 'Rola no chão', pular: 'Pula de alegria',
  janela: 'Fica olhando pela janela', porta: 'Faz barulho na porta', comida: 'Pede comida toda hora',
  carinho: 'Vive pedindo carinho', espreguica: 'Se espreguiça muito',
};
function humorDaHora(h = new Date().getHours()) {
  if (h >= 6 && h < 11) return { chave: 'manha', nome: 'Animado', icone: '☀️', ceu: 'manha', vel: 1.25, sono: 0.04, pulo: 0.16 };
  if (h >= 11 && h < 17) return { chave: 'tarde', nome: 'Tranquilo', icone: '🌤️', ceu: 'dia', vel: 1, sono: 0.1, pulo: 0.1 };
  if (h >= 17 && h < 21) return { chave: 'fim', nome: 'Brincalhão', icone: '🌇', ceu: 'tarde', vel: 1.15, sono: 0.07, pulo: 0.15 };
  return { chave: 'noite', nome: 'Sonolento', icone: '🌙', ceu: 'noite', vel: 0.8, sono: 0.2, pulo: 0.05 };
}
const pad2 = (n) => String(n).padStart(2, '0');
const anosAtras = (n) => (n === 1 ? 'Há 1 ano' : `Há ${n} anos`);
// "Neste dia": aniversário, chegada em casa, momentos e fotos de anos anteriores.
async function lembrancasDeHoje(p, midias) {
  const agora = new Date(), ano = agora.getFullYear();
  const md = `${pad2(agora.getMonth() + 1)}-${pad2(agora.getDate())}`;
  const anos = (iso) => ano - Number(String(iso).slice(0, 4));
  const foto = await fotoDoPet(p);
  const lista = [];
  if (p.nascimento && p.nascimento.slice(5) === md && anos(p.nascimento) > 0) {
    const n = anos(p.nascimento), t = n === 1 ? '1 ano' : `${n} anos`;
    lista.push({ icone: '🎂', titulo: p.partiu ? `Hoje ${p.nome} faria ${t}` : `Hoje ${p.nome} faz ${t}!`, texto: 'Que tal guardar uma foto deste dia?', midia: foto });
  }
  if (p.chegada && p.chegada.slice(5) === md && anos(p.chegada) > 0) {
    lista.push({ icone: '🏠', titulo: `${anosAtras(anos(p.chegada))}, ${p.nome} chegou em casa`, texto: 'O dia em que a família ficou maior.', midia: foto });
  }
  if (p.partiu && p.partiu.data.slice(5) === md && anos(p.partiu.data) > 0) {
    lista.push({ icone: '🕯️', titulo: `${anosAtras(anos(p.partiu.data))}, ${p.nome} partiu`, texto: 'Se quiser, acenda uma vela no memorial.', midia: foto });
  }
  const porId = new Map((midias || []).map((m) => [m.id, m]));
  for (const m of p.momentos || []) {
    if (m.data.slice(5) === md && anos(m.data) > 0) {
      const anexo = (m.midias || []).map((id) => porId.get(id)).find((x) => x && x.tipo === 'foto');
      lista.push({ icone: (TIPOS_MOMENTO[m.tipo] || '💛').split(' ')[0], titulo: anosAtras(anos(m.data)), texto: m.texto, midia: anexo ? urlDe(anexo) : foto });
    }
  }
  const fotosAntigas = (midias || []).filter((m) => {
    if (m.tipo !== 'foto' || m.momentoId) return false;
    const d = new Date(m.criado);
    return d.getFullYear() < ano && `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}` === md;
  });
  if (fotosAntigas.length) {
    const n = ano - new Date(fotosAntigas[0].criado).getFullYear();
    lista.push({ icone: '📸', titulo: `${anosAtras(n)}, neste dia`, texto: `${fotosAntigas.length} ${fotosAntigas.length === 1 ? 'foto' : 'fotos'} de ${p.nome}`, midia: urlDe(fotosAntigas[0]) });
  }
  return lista;
}
function cartaoLembranca(l) {
  return `<div class="lembranca">${l.midia ? `<img src="${l.midia}" alt="">` : `<div class="lembranca-icone">${l.icone}</div>`}
    <div><small>${l.icone} Neste dia</small><b>${esc(l.titulo)}</b>${l.texto ? `<p>${esc(l.texto)}</p>` : ''}</div></div>`;
}

// ---------- Ícone próprio de cada pet ----------
// Cada pet tem um endereço próprio (p/ID/), com nome, ícone e manifesto só dele.
// Assim o Chrome do Android instala o pet como um app de verdade, sem o selo do Chrome.
const CAMINHO_PET = (() => {
  const c = location.pathname; const i = c.lastIndexOf('/p/');
  if (i < 0) return null;
  const id = c.slice(i + 3).split('/')[0];
  return id ? { id, base: c.slice(0, i + 1) } : null;
})();
const PET_DO_ICONE = CAMINHO_PET ? CAMINHO_PET.id : new URLSearchParams(location.search).get('pet');
const BASE_APP = location.origin + (CAMINHO_PET ? CAMINHO_PET.base : location.pathname.replace(/[^/]*$/, ''));
const emModoApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ehIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const linkDoPet = (id) => `${BASE_APP}p/${encodeURIComponent(id)}/`;
function iconeDoPet(p, url, tam) {
  return new Promise((ok) => {
    const c = document.createElement('canvas'); c.width = c.height = tam;
    const g = c.getContext('2d');
    const desenho = usaDesenho(p);
    g.fillStyle = desenho ? '#fff3ec' : (p.cor || '#e8875a'); g.fillRect(0, 0, tam, tam);
    const fim = () => c.toBlob((b) => ok(b), 'image/png');
    if (!url) return fim();
    const img = new Image();
    img.onload = () => {
      if (desenho) {
        // O desenho fica no centro, com folga, para o Android poder recortar em círculo.
        const m = tam * 0.12; g.drawImage(img, m, m, tam - 2 * m, tam - 2 * m);
      } else {
        const lado = Math.min(img.width, img.height);
        g.drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, tam, tam);
      }
      fim();
    };
    img.onerror = fim; img.src = url;
  });
}
function trocarLink(rel, href) {
  let l = document.querySelector(`link[rel="${rel}"]`);
  if (!l) { l = document.createElement('link'); l.rel = rel; document.head.appendChild(l); }
  l.href = href;
}
const blobParaDataUrl = (b) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });
async function aplicarIdentidadeDoPet() {
  if (!PET_DO_ICONE) return;
  const p = await db.pet(PET_DO_ICONE);
  if (!p) return;
  // Aberto pelo endereço antigo (?pet=ID) com o app já guardado: vai para o endereço próprio do pet.
  if (!CAMINHO_PET && navigator.serviceWorker?.controller) { location.replace(linkDoPet(p.id) + location.hash); return; }
  const url = await fotoDoPet(p);
  const [i512, i192] = await Promise.all([iconeDoPet(p, url, 512), iconeDoPet(p, url, 192)]);
  document.title = p.nome;
  document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', p.nome);
  const d192 = await blobParaDataUrl(i192);
  trocarLink('apple-touch-icon', d192);
  trocarLink('icon', d192);
  if (CAMINHO_PET && 'caches' in window) {
    const pasta = linkDoPet(p.id);
    const manifesto = {
      id: pasta, name: p.nome, short_name: p.nome.slice(0, 12),
      start_url: pasta, scope: pasta, display: 'standalone',
      background_color: '#fff8f1', theme_color: '#e8875a', lang: 'pt-BR',
      icons: [
        { src: pasta + 'icone-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: pasta + 'icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: pasta + 'icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    };
    const c = await caches.open('pet-icones');
    await c.put(pasta + 'icone-192.png', new Response(i192, { headers: { 'Content-Type': 'image/png' } }));
    await c.put(pasta + 'icone-512.png', new Response(i512, { headers: { 'Content-Type': 'image/png' } }));
    await c.put(pasta + 'manifest.webmanifest', new Response(JSON.stringify(manifesto), { headers: { 'Content-Type': 'application/manifest+json' } }));
    trocarLink('manifest', pasta + 'manifest.webmanifest?v=' + Date.now());
  } else {
    // Sem o app guardado ainda: usa um manifesto provisório (pode sair como atalho com o selo do Chrome).
    const manifesto = { name: p.nome, short_name: p.nome.slice(0, 12), start_url: location.href.split('#')[0], display: 'standalone',
      icons: [{ src: d192, sizes: '192x192', type: 'image/png' }] };
    trocarLink('manifest', 'data:application/manifest+json,' + encodeURIComponent(JSON.stringify(manifesto)));
  }
}
// Primeira tela de quem abre pelo ícone do pet.
function telaDoIcone(p) {
  if (!p.partiu) return `#/pet/${p.id}`;
  return p.partiu.modo === 'vivo' ? `#/pet/${p.id}/vivo` : `#/pet/${p.id}/memorial`;
}
async function telaPetFaltando() {
  topo('Pra Sempre Pet', null);
  $app.innerHTML = `<div class="cartao centro">
      <div style="font-size:56px">🐾</div>
      <h2>Vamos trazer o seu pet para este ícone</h2>
      <p>No iPhone, cada ícone da tela inicial guarda os próprios dados. Para o pet aparecer aqui, restaure a cópia de segurança dele.</p>
      <p class="suave">No outro ícone do app, abra o pet e toque em "Baixar cópia deste pet". Depois volte aqui.</p>
      <label class="btn largo" for="imp">Restaurar a cópia do pet</label>
      <input id="imp" type="file" accept=".json,application/json" hidden>
      <p id="prog" class="suave"></p>
      <a class="btn claro largo" href="#/">Ir para o início do app</a>
    </div>`;
  document.getElementById('imp').onchange = (e) => importarCopia(e.target.files[0], document.getElementById('prog'));
}
async function abaIcone(p, c) {
  const link = linkDoPet(p.id);
  const aqui = PET_DO_ICONE === p.id && !emModoApp();
  let passos;
  if (aqui && ehIphone()) {
    passos = `<p>Agora toque em <b>Compartilhar</b> (o quadrado com a setinha para cima) e escolha <b>Adicionar à Tela de Início</b>. O nome e a foto ${p.sexo === 'femea' ? 'da' : 'do'} ${esc(p.nome)} já vão estar lá.</p>
      <p class="suave">No iPhone, esse ícone guarda os dados à parte. Na primeira vez que abrir, toque em "Restaurar a cópia do pet" e escolha a cópia que você baixar aqui embaixo.</p>`;
  } else if (aqui) {
    passos = `<p>Agora toque nos três pontinhos <b>⋮</b> do Chrome e escolha <b>Instalar app</b>. O ícone vai ter só o nome e a foto ${p.sexo === 'femea' ? 'da' : 'do'} ${esc(p.nome)}, sem o selo do Chrome.</p>
      <p class="suave">Se o menu mostrar só "Adicionar à tela inicial", espere alguns segundos com a página aberta e olhe de novo. Se você já tinha um ícone antigo ${p.sexo === 'femea' ? 'dela' : 'dele'} com o selo, pode apagar o antigo.</p>`;
  } else if (ehIphone()) {
    passos = `<p>No iPhone, o ícone precisa ser criado pelo <b>Safari</b>.</p>
      <p>1. Toque em <b>Copiar o link</b>.<br>2. Abra o Safari e cole o link.<br>3. Toque em Compartilhar e escolha <b>Adicionar à Tela de Início</b>.</p>
      <p class="suave">Esse ícone guarda os dados à parte. Baixe a cópia deste pet aqui embaixo e, quando abrir o ícone novo, toque em "Restaurar a cópia do pet".</p>
      <button id="copiar" class="btn largo">Copiar o link</button>`;
  } else {
    passos = `<p>Toque no botão abaixo. A página vai abrir com o nome e a foto ${p.sexo === 'femea' ? 'da' : 'do'} ${esc(p.nome)}, e aí é só usar o menu ⋮ do Chrome e escolher <b>Instalar app</b>.</p>
      <a class="btn largo" href="${esc(link)}" target="_self">Abrir a página ${p.sexo === 'femea' ? 'da' : 'do'} ${esc(p.nome)}</a>`;
  }
  c.innerHTML = `<div class="cartao">
      <h3 style="margin-top:0">📲 ${esc(p.nome)} como app no celular</h3>
      <p>${Ele(p)} pode ter um ícone só ${p.sexo === 'femea' ? 'dela' : 'dele'} na tela inicial, com o nome e a foto, que abre direto ${p.partiu ? (p.partiu.modo === 'vivo' ? 'no bichinho vivo' : 'no memorial') : 'na página ' + (p.sexo === 'femea' ? 'dela' : 'dele')}.</p>
      ${passos}
    </div>
    <button id="copiaPet" class="btn claro largo">💾 Baixar cópia deste pet</button>
    <p id="prog" class="suave centro"></p>`;
  const cp = document.getElementById('copiar');
  if (cp) cp.onclick = async () => {
    try { await navigator.clipboard.writeText(link); aviso('Link copiado. Cole no Safari.'); }
    catch { prompt('Copie este link e cole no Safari:', link); }
  };
  document.getElementById('copiaPet').onclick = () => exportarCopia(p.id, document.getElementById('prog'));
}

// ---------- Rotas ----------
const rotas = [
  [/^#?\/?$/, telaInicio],
  [/^#\/novo$/, () => telaEditar(null)],
  [/^#\/ajustes$/, telaAjustes],
  [/^#\/pet\/([\w]+)\/editar$/, (id) => telaEditar(id)],
  [/^#\/pet\/([\w]+)\/despedida$/, telaDespedida],
  [/^#\/pet\/([\w]+)\/vivo$/, telaVivo],
  [/^#\/pet\/([\w]+)\/memorial$/, telaMemorial],
  [/^#\/pet\/([\w]+)(?:\/(\w+))?$/, telaPet],
];
let limparTela = null;
async function rotear() {
  if (limparTela) { limparTela(); limparTela = null; }
  document.querySelectorAll('.bolha').forEach((b) => b.remove());
  let h = location.hash || '#/';
  if (PET_DO_ICONE && !rotear.jaAbriu) {
    rotear.jaAbriu = true;
    const p = await db.pet(PET_DO_ICONE);
    if (!p) { await telaPetFaltando(); return; }
    if (h === '#/' || h === '#') { history.replaceState(null, '', telaDoIcone(p)); h = location.hash; }
  }
  for (const [re, fn] of rotas) {
    const m = h.match(re);
    if (m) { window.scrollTo(0, 0); try { await fn(...m.slice(1)); } catch (e) { console.error(e); $app.innerHTML = `<p class="vazio">Algo deu errado: ${esc(e.message)}</p>`; } return; }
  }
  location.hash = '#/';
}
window.addEventListener('hashchange', rotear);

// ---------- Tela inicial ----------
function saudacao() { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; }
async function telaInicio() {
  topo('Pra Sempre Pet', null);
  const pets = (await db.pets()).sort((a, b) => a.criado - b.criado);
  if (!pets.length) {
    const exemplo = { id: 'exemplo', especie: 'cao', cor: '#e0a46e', aparencia: { manchas: 'focinho' } };
    $app.innerHTML = `
      <div class="boas-vindas">
        <div class="boas-vindas-pet">${personagemSvg(exemplo)}</div>
        <h2>Seu pet, pra sempre com você</h2>
        <p>Guarde as fotos, os vídeos, o latido, o jeito e a rotina do seu pet. Ele ganha vida no celular e fica com você pra sempre.</p>
        <p class="suave">Não tem foto? Descreva a aparência e o app monta um desenho parecido.</p>
        <a class="btn largo" href="#/novo">Cadastrar meu pet</a>
      </div>
      <p class="suave centro">Dica: instale o app na tela inicial. Veja como em ⚙︎ Ajustes.</p>`;
    return;
  }
  const lembr = [];
  const itens = await Promise.all(pets.map(async (p) => {
    const url = await fotoDoPet(p);
    (await lembrancasDeHoje(p, await db.midias(p.id))).forEach((l) => lembr.push(l));
    const selo = p.partiu
      ? `<span class="selo arco">🌈 ${p.partiu.modo === 'vivo' ? 'Vivo no celular' : 'Memorial'}</span>`
      : `<span class="selo">${esc(p.raca || ({ cao: 'Cachorro', gato: 'Gato', outro: 'Pet' }[p.especie]))}</span>`;
    const aniv = textoAniversario(p);
    return `<a class="cartao pet-item" href="#/pet/${p.id}" style="--cor-pet:${esc(p.cor || '#e8875a')}">${avatarHtml(url, p)}
      <div class="pet-item-txt"><b>${esc(p.nome)}</b>${selo}${aniv ? `<div class="selo festa">${aniv}</div>` : ''}</div><span class="seta">›</span></a>`;
  }));
  $app.innerHTML = `<section class="ola"><div><small>${saudacao()} 👋</small><h2>Seus pets</h2></div>
      <a class="btn redondo" href="#/novo" aria-label="Cadastrar pet">+</a></section>
    ${lembr.slice(0, 3).map(cartaoLembranca).join('')}
    <div class="lista-pets">${itens.join('')}</div>`;
  const vivo = pets.find((p) => p.partiu?.modo === 'vivo');
  if (vivo) bolhaFlutuante(vivo, await fotoDoPet(vivo));
}
function bolhaFlutuante(p, url) {
  const b = document.createElement('a');
  b.className = 'bolha'; b.href = `#/pet/${p.id}/vivo`; b.setAttribute('aria-label', `Visitar ${p.nome}`);
  b.innerHTML = url ? `<img src="${url}" alt="">` : emoji(p);
  b.style.left = (window.innerWidth - 90) + 'px'; b.style.top = (window.innerHeight - 160) + 'px';
  document.body.appendChild(b);
  const andar = () => {
    b.style.left = Math.round(10 + Math.random() * (window.innerWidth - 90)) + 'px';
    b.style.top = Math.round(90 + Math.random() * (window.innerHeight - 200)) + 'px';
  };
  const t = setInterval(andar, 4000); setTimeout(andar, 600);
  limparTela = () => { clearInterval(t); b.remove(); };
}

// ---------- Cadastro / edição ----------
async function telaEditar(id) {
  const p = id ? await db.pet(id) : petVazio();
  if (!p) { location.hash = '#/'; return; }
  topo(id ? `Editar ${p.nome}` : 'Novo pet', id ? `#/pet/${id}` : '#/');
  const url = await fotoDoPet(p);
  const j = p.jeito;
  p.aparencia = Object.assign({ ...APARENCIA_PADRAO }, p.aparencia || {});
  const a = p.aparencia;
  const opt = (v, atual, txt) => `<option value="${v}" ${v === atual ? 'selected' : ''}>${txt}</option>`;
  $app.innerHTML = `
    <form id="f" class="cartao">
      <div class="centro">
        <label for="foto" style="cursor:pointer">
          <div id="prevFoto">${avatarHtml(url, p, 'grande')}</div>
          <span class="suave">Toque para escolher a foto principal</span>
        </label>
        <input id="foto" type="file" accept="image/*" hidden>
      </div>
      <label>Nome</label><input name="nome" required value="${esc(p.nome)}" placeholder="Ex.: Thor">
      <div class="linha">
        <div><label>Espécie</label><select name="especie">${opt('cao', p.especie, 'Cachorro')}${opt('gato', p.especie, 'Gato')}${opt('outro', p.especie, 'Outro')}</select></div>
        <div><label>Sexo</label><select name="sexo">${opt('macho', p.sexo, 'Macho')}${opt('femea', p.sexo, 'Fêmea')}</select></div>
      </div>
      <div class="linha">
        <div><label>Raça</label><input name="raca" value="${esc(p.raca)}" placeholder="Ex.: Vira-lata"></div>
        <div><label>Nascimento</label><input name="nascimento" type="date" value="${esc(p.nascimento)}"></div>
      </div>
      <label>Dia que chegou em casa</label><input name="chegada" type="date" value="${esc(p.chegada || '')}">
      <h3>A aparência ${p.sexo === 'femea' ? 'dela' : 'dele'}</h3>
      <p class="suave" style="margin-top:0">Sem foto? Descreva a aparência e o app monta um desenho parecido, que vira o bichinho vivo e o ícone.</p>
      <div class="centro"><img id="prevDesenho" class="avatar grande" src="${desenhoUrl(p)}" alt="Desenho do pet"></div>
      <div class="linha">
        <div><label>Cor principal do pelo</label><input name="cor" type="color" value="${esc(p.cor || '#c9906b')}" style="height:46px"></div>
        <div><label>Cor das manchas</label><input name="cor2" type="color" value="${esc(a.cor2 || '#f5e6d3')}" style="height:46px"></div>
      </div>
      <div class="linha">
        <div><label>Manchas</label><select name="manchas">${opt('nenhuma', a.manchas, 'Sem manchas')}${opt('focinho', a.manchas, 'Focinho claro')}${opt('testa', a.manchas, 'Faixa na testa')}${opt('olho', a.manchas, 'Mancha no olho')}${opt('mascara', a.manchas, 'Máscara nos olhos')}${opt('malhado', a.manchas, 'Malhado')}${opt('listras', a.manchas, 'Listras na testa')}${opt('orelhas', a.manchas, 'Orelhas de outra cor')}</select></div>
        <div><label>Porte</label><select name="porte">${opt('pequeno', a.porte, 'Pequeno')}${opt('medio', a.porte, 'Médio')}${opt('grande', a.porte, 'Grande')}</select></div>
      </div>
      <div class="linha">
        <div><label>Pelo</label><select name="pelo">${opt('curto', a.pelo, 'Curto')}${opt('longo', a.pelo, 'Longo / peludo')}${opt('encaracolado', a.pelo, 'Encaracolado')}</select></div>
        <div><label>Orelhas</label><select name="orelhas">${opt('auto', a.orelhas, 'Padrão da espécie')}${opt('caidas', a.orelhas, 'Caídas')}${opt('empe', a.orelhas, 'Em pé')}${opt('pontudas', a.orelhas, 'Pontudas')}</select></div>
      </div>
      <div class="linha">
        <div><label>Cor dos olhos</label><input name="olhos" type="color" value="${esc(a.olhos || '#3b2a1a')}" style="height:46px"></div>
        <div id="campoOlho2" ${a.olhosDiferentes ? '' : 'hidden'}><label>Cor do outro olho</label><input name="olhos2" type="color" value="${esc(a.olhos2 || '#7fb6e8')}" style="height:46px"></div>
      </div>
      <label class="marcar"><input type="checkbox" name="olhosDiferentes" ${a.olhosDiferentes ? 'checked' : ''}> Um olho de cada cor</label>
      ${p.fotoId ? `<label style="display:flex;gap:8px;align-items:center;font-weight:400"><input type="checkbox" name="usarDesenho" style="width:auto" ${p.usarDesenho ? 'checked' : ''}> Usar o desenho no lugar da foto</label>` : ''}
      <h3>O jeito ${p.sexo === 'femea' ? 'dela' : 'dele'}</h3>
      <label>Como é a energia?</label>
      <select name="energia">${opt('brincalhao', j.energia, 'Brincalhão, não para quieto')}${opt('equilibrado', j.energia, 'Equilibrado')}${opt('calmo', j.energia, 'Calmo, adora dormir')}</select>
      <label>Brinquedo favorito</label><input name="brinquedo" value="${esc(j.brinquedo)}" placeholder="Ex.: bolinha amarela">
      <label>Comida preferida</label><input name="comida" value="${esc(j.comida)}" placeholder="Ex.: frango, petisco">
      <label>Lugar preferido da casa</label><input name="lugar" value="${esc(j.lugar)}" placeholder="Ex.: o sofá">
      <label>Manias (o bichinho vivo faz essas coisas)</label>
      <div class="manias">${Object.entries(MANIAS).map(([k, t]) => `<label class="mania"><input type="checkbox" name="mania_${k}" ${(j.maniasLista || []).includes(k) ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>
      <label>Outros jeitinhos</label><textarea name="manias" placeholder="Ex.: chora na porta quando eu saio, dorme de barriga pra cima">${esc(j.manias)}</textarea>
      <button class="btn largo" type="submit">Salvar</button>
    </form>
    ${id ? `<button id="apagar" class="btn claro largo">Apagar este pet do app</button>` : ''}`;
  let novaFoto = null;
  const formulario = document.getElementById('f');
  const lerAparencia = () => {
    const d = Object.fromEntries(new FormData(formulario));
    return { ...p, especie: d.especie, cor: d.cor, aparencia: { porte: d.porte, pelo: d.pelo, orelhas: d.orelhas, manchas: d.manchas, cor2: d.cor2, olhos: d.olhos, olhos2: d.olhos2, olhosDiferentes: d.olhosDiferentes === 'on' } };
  };
  formulario.addEventListener('input', () => { document.getElementById('prevDesenho').src = desenhoUrl(lerAparencia()); });
  formulario.addEventListener('change', () => {
    document.getElementById('prevDesenho').src = desenhoUrl(lerAparencia());
    document.getElementById('campoOlho2').hidden = !formulario.querySelector('[name=olhosDiferentes]').checked;
  });
  document.getElementById('foto').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    novaFoto = await reduzirFoto(f, 1200);
    document.getElementById('prevFoto').innerHTML = `<img class="avatar grande" src="${URL.createObjectURL(novaFoto)}" alt="">`;
  };
  document.getElementById('f').onsubmit = async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    Object.assign(p, { nome: d.nome.trim(), especie: d.especie, sexo: d.sexo, raca: d.raca.trim(), nascimento: d.nascimento, chegada: d.chegada || '', cor: d.cor });
    p.jeito.maniasLista = Object.keys(MANIAS).filter((k) => d['mania_' + k] === 'on');
    p.aparencia = lerAparencia().aparencia;
    p.usarDesenho = d.usarDesenho === 'on';
    Object.assign(p.jeito, { energia: d.energia, brinquedo: d.brinquedo.trim(), comida: d.comida.trim(), lugar: d.lugar.trim(), manias: d.manias.trim() });
    if (novaFoto) {
      const m = { id: novoId(), petId: p.id, tipo: 'foto', blob: novaFoto, nome: 'Foto principal', criado: Date.now() };
      await db.salvarMidia(m); p.fotoId = m.id;
    }
    await db.salvarPet(p);
    aviso('Salvo 💛');
    location.hash = `#/pet/${p.id}`;
  };
  const ap = document.getElementById('apagar');
  if (ap) ap.onclick = async () => {
    if (!confirm(`Apagar ${p.nome} e todas as fotos, vídeos e sons? Isso não tem volta.`)) return;
    for (const m of await db.midias(p.id)) await db.apagarMidia(m.id);
    await db.apagarPet(p.id);
    location.hash = '#/';
  };
}

// ---------- Página do pet ----------
async function telaPet(id, aba) {
  const p = await db.pet(id);
  if (!p) { location.hash = '#/'; return; }
  aba = aba || 'inicio';
  topo(p.nome, '#/');
  const url = await fotoDoPet(p);
  const abas = [['inicio', 'Início'], ['fotos', 'Fotos e vídeos'], ['sons', 'Sons'], ['rotina', 'Rotina'], ['momentos', 'Momentos'], ['icone', '📲 Ícone']]
    .filter(([k]) => !(p.partiu && k === 'rotina'))
    .map(([k, t]) => `<a href="#/pet/${id}/${k}" class="${k === aba ? 'ativa' : ''}">${t}</a>`).join('');
  $app.innerHTML = `<div class="hero" style="--cor-pet:${esc(p.cor || '#e8875a')}">${avatarHtml(url, p, 'grande')}
      <h2>${esc(p.nome)}</h2>
      ${p.partiu ? `<div class="selo arco">🌈 Partiu em ${dataBR(p.partiu.data)}</div>` : `<div class="hero-sub">${esc(p.raca)}${p.nascimento ? ' · nasceu em ' + dataBR(p.nascimento) : ''}</div>`}
      <a class="btn hero-btn" href="#/pet/${id}/vivo">🐾 Ver ${esc(p.nome)} ${p.partiu ? 'no celular' : 'ganhar vida'}</a>
    </div>
    <nav class="abas">${abas}</nav><section id="conteudo"></section>`;
  const c = document.getElementById('conteudo');
  const fn = { inicio: abaInicio, fotos: abaFotos, sons: abaSons, rotina: abaRotina, momentos: abaMomentos, icone: abaIcone }[aba] || abaInicio;
  await fn(p, c);
}

async function abaInicio(p, c) {
  const j = p.jeito;
  const energia = { brincalhao: 'Brincalhão', equilibrado: 'Equilibrado', calmo: 'Calmo' }[j.energia];
  const jeito = [
    ['Energia', energia], ['Brinquedo favorito', j.brinquedo], ['Comida preferida', j.comida], ['Lugar preferido', j.lugar], ['Manias', j.manias],
  ].filter(([, v]) => v).map(([k, v]) => `<p><b>${k}:</b> ${esc(v)}</p>`).join('');
  let acoes;
  if (p.partiu) {
    acoes = `
      <a class="btn largo" href="#/pet/${p.id}/vivo">🐾 Visitar ${esc(p.nome)} no celular</a>
      <a class="btn memoria largo" href="#/pet/${p.id}/memorial">🕯️ Ver o memorial</a>
      <p class="suave centro">Hoje a escolha é: <b>${p.partiu.modo === 'vivo' ? 'manter vivo no celular' : 'guardar só as memórias'}</b>.
      <a href="#/pet/${p.id}/despedida">Trocar a escolha</a></p>`;
  } else {
    const r = p.rotina.length, feitos = (p.checks[hoje()] || []).length;
    acoes = `
      ${r ? `<div class="cartao"><b>Rotina de hoje:</b> ${feitos} de ${r} cuidados feitos. <a href="#/pet/${p.id}/rotina">Abrir</a></div>` : ''}
      <a class="btn claro largo" href="#/pet/${p.id}/vivo">✨ Ver como fica o bichinho virtual</a>`;
  }
  const n = aniversario(p), aniv = textoAniversario(p);
  const cartaoAniv = n ? `<div class="cartao ${n.hoje ? 'festa-cartao' : ''}">
      <h3 style="margin-top:0">🎂 Aniversário</h3>
      <p>${aniv || `Faltam ${n.dias} dias para ${p.partiu ? 'a data em que ' + ele(p) + ' faria' : ele(p) + ' fazer'} ${n.idade} ${n.idade === 1 ? 'ano' : 'anos'} (${dataBR(p.nascimento).slice(0, 5)}).`}</p>
      ${p.partiu ? '' : `<button id="agenda" class="btn claro pequeno">📅 Pôr lembrete na agenda do celular</button>`}
      <a class="btn claro pequeno" href="#/pet/${p.id}/momentos" id="momAniv">📸 Guardar fotos do aniversário</a>
    </div>` : `<div class="cartao"><p style="margin:0">🎂 Quer lembrar do aniversário? <a href="#/pet/${p.id}/editar">Coloque a data de nascimento</a>.</p></div>`;
  const lembr = await lembrancasDeHoje(p, await db.midias(p.id));
  c.innerHTML = `${lembr.map(cartaoLembranca).join('')}${acoes}${cartaoAniv}
    <div class="cartao"><h3 style="margin-top:0">O jeito ${p.sexo === 'femea' ? 'dela' : 'dele'}</h3>${jeito || '<p class="suave">Conte como ' + ele(p) + ' é em Editar.</p>'}</div>
    <a class="btn claro largo" href="#/pet/${p.id}/icone">📲 Ter ${esc(p.nome)} como app na tela inicial</a>
    <a class="btn claro largo" href="#/pet/${p.id}/editar">✏️ Editar perfil e jeito</a>
    ${p.partiu ? '' : `<a class="btn claro largo" href="#/pet/${p.id}/despedida" style="margin-top:28px;color:var(--suave)">🌈 ${Ele(p)} partiu</a>`}`;
  const ag = document.getElementById('agenda');
  if (ag) ag.onclick = () => { baixarLembreteAniversario(p); aviso('Abra o arquivo para salvar na agenda 📅'); };
  const ma = document.getElementById('momAniv');
  if (ma) ma.onclick = () => sessionStorage.setItem('tipoMomento', 'aniversario');
}

async function abaFotos(p, c) {
  const midias = (await db.midias(p.id)).filter((m) => m.tipo === 'foto' || m.tipo === 'video').sort((a, b) => b.criado - a.criado);
  c.innerHTML = `
    <label class="btn largo" for="up">📷 Adicionar fotos e vídeos</label>
    <input id="up" type="file" accept="image/*,video/*" multiple hidden>
    <p class="suave centro">Ficam guardados só neste celular.</p>
    ${midias.length ? `<div class="galeria">${midias.map((m) => `
      <div class="item">${m.tipo === 'video' ? `<video src="${urlDe(m)}" controls playsinline preload="metadata"></video>` : `<img src="${urlDe(m)}" alt="" data-foto="${m.id}">`}
      <button class="apagar" data-apagar="${m.id}" aria-label="Apagar">✕</button></div>`).join('')}</div>`
      : `<p class="vazio">Nenhuma foto ainda.</p>`}`;
  document.getElementById('up').onchange = async (e) => {
    const arquivos = [...e.target.files];
    for (const f of arquivos) {
      const ehVideo = f.type.startsWith('video/');
      if (ehVideo && f.size > 150e6) { aviso('Vídeo muito grande (mais de 150 MB). Escolha um menor.'); continue; }
      const blob = ehVideo ? f : await reduzirFoto(f);
      const m = { id: novoId(), petId: p.id, tipo: ehVideo ? 'video' : 'foto', blob, nome: f.name, criado: Date.now() };
      await db.salvarMidia(m);
      if (!p.fotoId && !ehVideo) { p.fotoId = m.id; await db.salvarPet(p); }
    }
    aviso(`${arquivos.length} item(ns) guardado(s) 💛`);
    rotear();
  };
  c.querySelectorAll('[data-apagar]').forEach((b) => b.onclick = async () => {
    if (!confirm('Apagar este item?')) return;
    await db.apagarMidia(b.dataset.apagar);
    if (p.fotoId === b.dataset.apagar) { p.fotoId = null; await db.salvarPet(p); }
    rotear();
  });
  c.querySelectorAll('[data-foto]').forEach((img) => img.onclick = async () => {
    if (img.dataset.foto === p.fotoId) return;
    if (confirm('Usar esta como foto principal?')) { p.fotoId = img.dataset.foto; await db.salvarPet(p); rotear(); }
  });
}

async function abaSons(p, c) {
  const sons = (await db.midias(p.id)).filter((m) => m.tipo === 'som').sort((a, b) => b.criado - a.criado);
  c.innerHTML = `
    <div class="cartao">
      <p style="margin-top:0">Grave o latido, o miado, o chorinho na porta. O bichinho virtual usa esses sons.</p>
      <label>Nome do som</label><input id="nomeSom" placeholder="Ex.: latido quando a campainha toca">
      <button id="gravar" class="btn largo">🎙️ Gravar agora</button>
      <p id="status" class="centro"></p>
      <label class="btn claro largo" for="upSom">📁 Ou escolher um áudio do celular</label>
      <input id="upSom" type="file" accept="audio/*" hidden>
    </div>
    ${sons.length ? sons.map((s) => `<div class="som"><span>🔊</span><div style="flex:1;min-width:0"><div>${esc(s.nome)}</div>
      <audio src="${urlDe(s)}" controls preload="metadata"></audio></div><button class="x" data-apagar="${s.id}" aria-label="Apagar">✕</button></div>`).join('')
      : '<p class="vazio">Nenhum som ainda.</p>'}`;
  const nome = () => document.getElementById('nomeSom').value.trim() || 'Som ' + (sons.length + 1);
  const salvar = async (blob) => { await db.salvarMidia({ id: novoId(), petId: p.id, tipo: 'som', blob, nome: nome(), criado: Date.now() }); aviso('Som guardado 💛'); rotear(); };
  document.getElementById('upSom').onchange = (e) => { if (e.target.files[0]) salvar(e.target.files[0]); };
  let rec = null, partes = [], stream = null;
  const btn = document.getElementById('gravar'), st = document.getElementById('status');
  btn.onclick = async () => {
    if (rec && rec.state === 'recording') { rec.stop(); return; }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { aviso('Este navegador não grava áudio. Use "escolher um áudio".'); return; }
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { aviso('Precisa permitir o microfone para gravar.'); return; }
    partes = []; rec = new MediaRecorder(stream);
    rec.ondataavailable = (e) => e.data.size && partes.push(e.data);
    rec.onstop = () => { stream.getTracks().forEach((t) => t.stop()); salvar(new Blob(partes, { type: rec.mimeType || 'audio/webm' })); };
    rec.start(); btn.textContent = '⏹️ Parar e guardar'; st.innerHTML = '<span class="gravando">● Gravando...</span>';
  };
  limparTela = () => { if (rec && rec.state === 'recording') { rec.onstop = null; rec.stop(); stream?.getTracks().forEach((t) => t.stop()); } };
  c.querySelectorAll('[data-apagar]').forEach((b) => b.onclick = async () => { if (confirm('Apagar este som?')) { await db.apagarMidia(b.dataset.apagar); rotear(); } });
}

async function abaRotina(p, c) {
  const feitos = p.checks[hoje()] || [];
  const tipos = { refeicao: '🍖 Refeição', passeio: '🦮 Passeio', remedio: '💊 Remédio', banho: '🛁 Banho', vacina: '💉 Vacina', outro: '⭐ Outro' };
  const itens = [...p.rotina].sort((a, b) => a.hora.localeCompare(b.hora));
  c.innerHTML = `
    <div class="cartao">
      ${itens.length ? itens.map((r) => `<div class="rotina-item">
        <button class="check ${feitos.includes(r.id) ? 'feito' : ''}" data-check="${r.id}" aria-label="Marcar como feito">${feitos.includes(r.id) ? '✓' : ''}</button>
        <span class="hora">${esc(r.hora)}</span><span class="txt">${tipos[r.tipo] || ''}<br><span class="suave">${esc(r.texto)}</span></span>
        <button class="x" data-apagar="${r.id}" aria-label="Apagar">✕</button></div>`).join('')
        : '<p class="vazio">Monte a rotina: refeições, passeios, remédios.</p>'}
    </div>
    <form id="nova" class="cartao">
      <h3 style="margin-top:0">Novo cuidado</h3>
      <div class="linha"><div><label>Hora</label><input name="hora" type="time" required value="08:00"></div>
      <div><label>Tipo</label><select name="tipo">${Object.entries(tipos).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div></div>
      <label>Detalhe</label><input name="texto" placeholder="Ex.: 1 xícara de ração Premium">
      <button class="btn largo">Adicionar</button>
    </form>
    <p class="suave centro">Os itens marcados zeram todo dia. Nesta primeira versão o app não manda notificação; abra o app para ver a rotina do dia.</p>`;
  document.getElementById('nova').onsubmit = async (e) => {
    e.preventDefault(); const d = Object.fromEntries(new FormData(e.target));
    p.rotina.push({ id: novoId(), hora: d.hora, tipo: d.tipo, texto: d.texto.trim() }); await db.salvarPet(p); rotear();
  };
  c.querySelectorAll('[data-check]').forEach((b) => b.onclick = async () => {
    const lista = new Set(p.checks[hoje()] || []); const idr = b.dataset.check;
    lista.has(idr) ? lista.delete(idr) : lista.add(idr);
    p.checks = { [hoje()]: [...lista] }; await db.salvarPet(p); rotear();
  });
  c.querySelectorAll('[data-apagar]').forEach((b) => b.onclick = async () => { p.rotina = p.rotina.filter((r) => r.id !== b.dataset.apagar); await db.salvarPet(p); rotear(); });
}

async function abaMomentos(p, c) {
  const ms = [...p.momentos].sort((a, b) => b.data.localeCompare(a.data));
  const midias = new Map((await db.midias(p.id)).map((m) => [m.id, m]));
  const tipoInicial = sessionStorage.getItem('tipoMomento') || 'outro';
  sessionStorage.removeItem('tipoMomento');
  const n = aniversario(p);
  const dataInicial = tipoInicial === 'aniversario' && n?.hoje ? hoje() : hoje();
  c.innerHTML = `
    <form id="novo" class="cartao">
      <h3 style="margin-top:0">Guardar um momento</h3>
      <div class="linha"><div><label>Tipo</label><select name="tipo">${Object.entries(TIPOS_MOMENTO).map(([k, v]) => `<option value="${k}" ${k === tipoInicial ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      <div><label>Data</label><input name="data" type="date" value="${dataInicial}" required></div></div>
      <label>O que aconteceu</label><textarea name="texto" required placeholder="${tipoInicial === 'aniversario' ? 'Ex.: fez 3 anos, ganhou bolo de frango e chapeuzinho' : 'Ex.: primeiro dia em casa, dormiu no meu pé'}"></textarea>
      <label class="btn claro largo" for="anexos">📷 Juntar fotos ou vídeos (opcional)</label>
      <input id="anexos" name="anexos" type="file" accept="image/*,video/*" multiple hidden>
      <p id="qtdAnexos" class="suave centro"></p>
      <button class="btn largo">Guardar</button>
    </form>
    ${ms.length ? ms.map((m) => momentoHtml(m, midias, true)).join('') : '<p class="vazio">Nenhum momento ainda.</p>'}`;
  const inp = document.getElementById('anexos');
  inp.onchange = () => { document.getElementById('qtdAnexos').textContent = inp.files.length ? `${inp.files.length} arquivo(s) escolhido(s)` : ''; };
  document.getElementById('novo').onsubmit = async (e) => {
    e.preventDefault(); const d = Object.fromEntries(new FormData(e.target));
    const momento = { id: novoId(), tipo: d.tipo, data: d.data, texto: d.texto.trim(), midias: [] };
    for (const f of [...inp.files]) {
      const ehVideo = f.type.startsWith('video/');
      if (ehVideo && f.size > 150e6) { aviso('Vídeo muito grande (mais de 150 MB).'); continue; }
      const m = { id: novoId(), petId: p.id, tipo: ehVideo ? 'video' : 'foto', blob: ehVideo ? f : await reduzirFoto(f), nome: f.name, momentoId: momento.id, criado: Date.now() };
      await db.salvarMidia(m); momento.midias.push(m.id);
    }
    p.momentos.push(momento); await db.salvarPet(p); aviso('Momento guardado 💛'); rotear();
  };
  c.querySelectorAll('[data-apagar]').forEach((b) => b.onclick = async () => { if (confirm('Apagar este momento? As fotos dele continuam na galeria.')) { p.momentos = p.momentos.filter((m) => m.id !== b.dataset.apagar); await db.salvarPet(p); rotear(); } });
}
function momentoHtml(m, midias, comApagar) {
  const anexos = (m.midias || []).map((id) => midias.get(id)).filter(Boolean);
  return `<div class="momento"><small>${dataBR(m.data)} · ${TIPOS_MOMENTO[m.tipo] || TIPOS_MOMENTO.outro}</small><div>${esc(m.texto)}</div>
    ${anexos.length ? `<div class="galeria" style="margin-top:8px">${anexos.map((a) => `<div class="item">${a.tipo === 'video' ? `<video src="${urlDe(a)}" controls playsinline preload="metadata"></video>` : `<img src="${urlDe(a)}" alt="">`}</div>`).join('')}</div>` : ''}
    ${comApagar ? `<button class="x" data-apagar="${m.id}" style="font-size:13px">apagar</button>` : ''}</div>`;
}

// ---------- Despedida ----------
async function telaDespedida(id) {
  const p = await db.pet(id);
  if (!p) { location.hash = '#/'; return; }
  topo(p.partiu ? 'Trocar a escolha' : 'Despedida', `#/pet/${id}`);
  const url = await fotoDoPet(p);
  let modo = p.partiu?.modo || null;
  $app.innerHTML = `
    <div class="centro">${avatarHtml(url, p, 'grande')}
      ${p.partiu ? `<h2>Como você quer lembrar ${p.sexo === 'femea' ? 'da' : 'do'} ${esc(p.nome)} agora?</h2>`
        : `<h2>Sentimos muito.</h2><p>Perder ${esc(p.nome)} dói, e não precisa ter pressa aqui. Tudo o que você guardou continua aqui.</p>`}
    </div>
    ${p.partiu ? '' : `<label>Quando ${ele(p)} partiu?</label><input id="data" type="date" value="${hoje()}">`}
    <h3>Como você quer lembrar ${p.sexo === 'femea' ? 'dela' : 'dele'}?</h3>
    <button class="escolha ${modo === 'vivo' ? 'marcada' : ''}" data-modo="vivo">
      <b>🐾 Manter ${ele(p)} vivo no celular</b>
      Um bichinho com a cara e o jeito ${p.sexo === 'femea' ? 'dela' : 'dele'}, que passeia pela tela, come, brinca e faz o som que você gravou. ${Ele(p)} nunca fica doente nem triste.
    </button>
    <button class="escolha ${modo === 'memorial' ? 'marcada' : ''}" data-modo="memorial">
      <b>🕯️ Guardar só as memórias</b>
      Um memorial calmo com as fotos, os vídeos, os sons, os momentos e as cartas que você quiser escrever.
    </button>
    <p class="suave centro">Você pode trocar essa escolha quando quiser.</p>
    <button id="ok" class="btn largo" ${modo ? '' : 'disabled style="opacity:.5"'}>Confirmar</button>
    ${p.partiu ? `<button id="desfazer" class="btn claro largo" style="margin-top:30px">Marquei por engano: ${ele(p)} ainda está aqui</button>` : ''}`;
  const ok = document.getElementById('ok');
  $app.querySelectorAll('.escolha').forEach((b) => b.onclick = () => {
    modo = b.dataset.modo;
    $app.querySelectorAll('.escolha').forEach((x) => x.classList.toggle('marcada', x === b));
    ok.disabled = false; ok.style.opacity = 1;
  });
  ok.onclick = async () => {
    if (!modo) return;
    p.partiu = { data: p.partiu?.data || document.getElementById('data')?.value || hoje(), modo };
    await db.salvarPet(p);
    location.hash = modo === 'vivo' ? `#/pet/${id}/vivo` : `#/pet/${id}/memorial`;
  };
  const d = document.getElementById('desfazer');
  if (d) d.onclick = async () => { p.partiu = null; await db.salvarPet(p); aviso('Pronto, voltou ao normal.'); location.hash = `#/pet/${id}`; };
}

// ---------- Bichinho vivo ----------
async function telaVivo(id) {
  const p = await db.pet(id);
  if (!p) { location.hash = '#/'; return; }
  topo(p.nome, `#/pet/${id}`);
  const midias = await db.midias(p.id);
  const sons = midias.filter((m) => m.tipo === 'som');
  const fotoUrl = usaDesenho(p) ? null : await fotoDoPet(p);
  const humor = humorDaHora();
  const j = p.jeito;
  const manias = (j.maniasLista && j.maniasLista.length) ? j.maniasLista : [];
  const gato = p.especie === 'gato';
  const brinquedo = gato ? '🧶' : '🎾';
  const comidaEmoji = gato ? '🐟' : '🍖';
  const lembr = (await lembrancasDeHoje(p, midias)).slice(0, 1);
  p.vivo = p.vivo || { refeicoes: 0, carinhos: 0, brincadeiras: 0 };
  $app.innerHTML = `
    ${lembr.map(cartaoLembranca).join('')}
    <div class="chips"><span class="chip">${humor.icone} ${humor.nome}</span><span class="chip" id="chipAcao">Chegando</span><span class="chip">💛 <b id="cCarinho">${p.vivo.carinhos}</b></span></div>
    <div id="mundo" class="mundo ceu-${humor.ceu}">
      ${humor.chave === 'noite' ? '<div class="estrelas"></div>' : '<div class="nuvem n1"></div><div class="nuvem n2"></div>'}
      <div class="astro"></div>
      <div class="janela"><i></i></div>
      <div class="quadro">${fotoUrl ? `<img src="${fotoUrl}" alt="">` : '🐾'}</div>
      <div class="chao"></div>
      <div class="tapete"></div>
      <div class="caminha" id="caminha"></div>
      <div class="pote" id="pote"><i class="racao"></i></div>
      <div id="pet" class="pet"><div class="pet-inner">${personagemSvg(p, fotoUrl)}</div>
        <div class="balao" id="balao"></div><div class="zzz"><span>z</span><span>z</span><span>z</span></div></div>
    </div>
    <div class="acoes">
      <button data-acao="comer"><span>${comidaEmoji}</span>Comida</button>
      <button data-acao="carinho"><span>🤲</span>Carinho</button>
      <button data-acao="brincar"><span>${brinquedo}</span>Brincar</button>
      <button data-acao="som"><span>🔊</span>Ouvir ${ele(p)}</button>
      <button data-acao="truque"><span>✨</span>Mania</button>
      <button data-acao="dormir"><span>🌙</span>Dormir</button>
    </div>
    <p class="dica">Toque em ${esc(p.nome)} para fazer carinho. Toque ou arraste o dedo no chão e ${ele(p)} vai atrás.</p>
    ${p.partiu ? `<a class="btn memoria largo" href="#/pet/${id}/memorial">🕯️ Ver o memorial</a>` : ''}
    <p class="suave centro">Este bichinho é uma lembrança animada feita com ${fotoUrl ? 'a foto' : 'o desenho'} e o jeito que você contou. ${Ele(p)} nunca fica doente nem triste, mesmo se você passar dias sem abrir o app.</p>`;

  const mundo = document.getElementById('mundo'), pet = document.getElementById('pet'), balao = document.getElementById('balao');
  const inner = pet.querySelector('.pet-inner'), chipAcao = document.getElementById('chipAcao');
  const pote = document.getElementById('pote'), caminha = document.getElementById('caminha');
  const LARG = 150, ALT = 175;
  const W = () => mundo.clientWidth || 360, H = () => mundo.clientHeight || 480;
  const chaoTopo = () => H() * 0.56;
  let x = W() / 2, y = H() * 0.84, alvo = null, chegou = null;
  const vel = 95 * humor.vel * ({ brincalhao: 1.25, equilibrado: 1, calmo: 0.8 }[j.energia] || 1);
  let ativo = true, geracao = 0, ultimaInteracao = 0, sonoLongo = false, rafId = 0, ultimoT = performance.now(), donoAcao = 0;
  const timers = new Set();
  const esperar = (ms) => new Promise((ok) => { const t = setTimeout(() => { timers.delete(t); ok(); }, ms); timers.add(t); });
  const sorteia = (lista) => lista[Math.floor(Math.random() * lista.length)];
  const classe = (c, on) => pet.classList.toggle(c, on);
  const POSES = ['deitado', 'dormindo', 'feliz', 'miando', 'pulando', 'espreguicando', 'girando', 'rolando', 'barriga', 'inclina-e', 'inclina-d', 'comendo', 'orelhinha', 'olhando-cima'];
  const limparPoses = () => POSES.forEach((c) => pet.classList.remove(c));
  const chip = (t) => { chipAcao.textContent = t; };

  function posicionar() {
    const t = Math.max(0, Math.min(1, (y - chaoTopo()) / (H() - chaoTopo())));
    pet.style.transform = `translate(${(x - LARG / 2).toFixed(1)}px, ${(y - ALT).toFixed(1)}px) scale(${(0.7 + 0.4 * t).toFixed(3)})`;
    pet.style.zIndex = String(10 + Math.round(t * 10));
  }
  const limitar = (px, py) => [Math.max(LARG / 2.4, Math.min(W() - LARG / 2.4, px)), Math.max(chaoTopo() + 12, Math.min(H() - 6, py))];
  function irPara(px, py, rapido = 1) {
    [px, py] = limitar(px, py);
    classe('deitado', false); classe('dormindo', false); classe('barriga', false);
    alvo = { x: px, y: py, rapido };
    return new Promise((ok) => { chegou = ok; });
  }
  function laco(t) {
    if (!ativo) return;
    const dt = Math.min(0.05, (t - ultimoT) / 1000); ultimoT = t;
    if (alvo) {
      const dx = alvo.x - x, dy = alvo.y - y, d = Math.hypot(dx, dy), passo = vel * alvo.rapido * dt;
      if (d <= passo || d < 1) {
        x = alvo.x; y = alvo.y; alvo = null; classe('andando', false); inner.style.transform = '';
        const r = chegou; chegou = null; if (r) r();
      } else {
        x += (dx / d) * passo; y += (dy / d) * passo;
        classe('andando', true); classe('correndo', alvo.rapido > 1.3);
        inner.style.transform = `rotate(${dx > 0 ? 4 : -4}deg)`;
      }
      posicionar();
    }
    rafId = requestAnimationFrame(laco);
  }
  // Começa uma ação nova e cancela a anterior.
  function nova() {
    geracao++; alvo = null; classe('andando', false); inner.style.transform = '';
    const r = chegou; chegou = null; if (r) r();
    limparPoses(); return geracao;
  }
  const valendo = (g) => ativo && g === geracao;

  function falar(texto, ms = 2200) {
    balao.textContent = texto; balao.classList.add('mostrar');
    clearTimeout(falar.t); falar.t = setTimeout(() => balao.classList.remove('mostrar'), ms);
  }
  function coracoes(n = 4, simbolo = '❤️') {
    for (let i = 0; i < n; i++) esperar(i * 160).then(() => {
      if (!ativo) return;
      const h = document.createElement('div'); h.className = 'coracao'; h.textContent = simbolo;
      h.style.left = (x - 20 + Math.random() * 40) + 'px'; h.style.top = (y - ALT * 0.85) + 'px';
      mundo.appendChild(h); esperar(1700).then(() => h.remove());
    });
  }
  function tocarSom() {
    classe('miando', true); esperar(900).then(() => classe('miando', false));
    if (!sons.length) { falar(gato ? 'Miau!' : 'Au au!'); return; }
    const a = new Audio(urlDe(sorteia(sons))); a.play().catch(() => {});
  }
  function olharPara(px, py) {
    const r = pet.getBoundingClientRect(); if (!r.width) return;
    const dx = px - (r.left + r.width / 2), dy = py - (r.top + r.height * 0.4), d = Math.hypot(dx, dy) || 1;
    const m = Math.min(4, d / 25);
    pet.querySelectorAll('.pupila').forEach((g) => { g.style.transform = `translate(${((dx / d) * m).toFixed(1)}px, ${((dy / d) * m).toFixed(1)}px)`; });
  }
  const posDe = (el, dy = 0) => [el.offsetLeft + el.offsetWidth / 2, el.offsetTop + el.offsetHeight + dy];

  // ----- Comportamentos sozinho -----
  async function explorar(g) { chip('Explorando'); await irPara(Math.random() * W(), chaoTopo() + Math.random() * (H() - chaoTopo()));
    if (valendo(g) && Math.random() < 0.4) await olharEmVolta(g); }
  async function olharEmVolta(g) { chip('Olhando em volta');
    classe('inclina-e', true); await esperar(800); if (!valendo(g)) return;
    classe('inclina-e', false); classe('inclina-d', true); await esperar(800); classe('inclina-d', false); }
  async function deitar(g) { chip('Descansando'); classe('deitado', true); await esperar(3500 + Math.random() * 3500); if (valendo(g)) classe('deitado', false); }
  async function cochilar(g) {
    chip('Indo cochilar'); await irPara(...posDe(caminha, -6)); if (!valendo(g)) return;
    chip('Cochilando'); classe('deitado', true); classe('dormindo', true);
    await esperar(5000 + Math.random() * 5000); if (!valendo(g)) return;
    limparPoses(); classe('espreguicando', true); falar('Que soninho bom 😌'); await esperar(1700); classe('espreguicando', false);
  }
  async function espreguicar(g) { chip('Se espreguiçando'); classe('espreguicando', true); await esperar(1700); if (valendo(g)) classe('espreguicando', false); }
  async function pular(g) { chip('Pulando de alegria'); for (let i = 0; i < 1 + Math.floor(Math.random() * 2); i++) {
    classe('pulando', true); await esperar(650); classe('pulando', false); if (!valendo(g)) return; await esperar(120); } }
  async function orelha(g) { chip('Coçando a orelha'); classe('orelhinha', true); await esperar(1000); if (valendo(g)) classe('orelhinha', false); }
  async function pedirComida(g) {
    chip('Pedindo comida'); await irPara(...posDe(pote, -4)); if (!valendo(g)) return;
    classe('olhando-cima', true); falar(gato ? 'Miau! Tô com fominha 🐟' : 'Au! Cadê a comidinha? 🍖', 2600);
    if (Math.random() < 0.5) tocarSom(); else { classe('miando', true); esperar(900).then(() => classe('miando', false)); }
    await esperar(2600); if (valendo(g)) classe('olhando-cima', false);
  }
  async function mania(g, k) {
    switch (k) {
      case 'rabo': chip('Correndo atrás do rabo'); classe('girando', true); falar('🌀'); await esperar(1900); if (valendo(g)) classe('girando', false); break;
      case 'barriga': chip('De barriga pra cima'); classe('deitado', true); classe('barriga', true); classe('feliz', true); falar('Coça a barriguinha? 😊'); await esperar(4000); if (valendo(g)) limparPoses(); break;
      case 'rolar': chip('Rolando no chão'); classe('rolando', true); await esperar(1300); if (valendo(g)) { classe('rolando', false); classe('feliz', true); await esperar(800); classe('feliz', false); } break;
      case 'pular': return pular(g);
      case 'janela': { chip('Olhando pela janela'); const jn = mundo.querySelector('.janela'); await irPara(jn.offsetLeft + jn.offsetWidth / 2, chaoTopo() + 14); if (!valendo(g)) return;
        classe('olhando-cima', true); falar('👀 Vigiando a rua...', 2600); await esperar(3200); if (valendo(g)) classe('olhando-cima', false); break; }
      case 'porta': chip('Fazendo barulho'); await irPara(W() - 40, chaoTopo() + 20); if (!valendo(g)) return;
        falar(gato ? 'Miaaau! Abre a porta!' : 'Au au! Tem alguém aí?', 2400); tocarSom(); await esperar(2400); break;
      case 'comida': return pedirComida(g);
      case 'carinho': chip('Pedindo carinho'); await irPara(W() / 2, H() - 20, 1.2); if (!valendo(g)) return;
        classe('inclina-d', true); falar('Me faz um carinho? 🥺', 2600); await esperar(2800); if (valendo(g)) classe('inclina-d', false); break;
      case 'espreguica': return espreguicar(g);
      default: return explorar(g);
    }
  }
  function escolherAcao() {
    const r = Math.random(), s = humor.sono;
    if (r < s) return cochilar;
    if (r < s + 0.34) return explorar;
    if (r < s + 0.45) return olharEmVolta;
    if (r < s + 0.52) return deitar;
    if (r < s + 0.59) return espreguicar;
    if (r < s + 0.59 + humor.pulo) return pular;
    if (manias.length && r < 0.92) { const k = sorteia(manias); return (g) => mania(g, k); }
    if (r < 0.95) return pedirComida;
    return orelha;
  }
  async function vida() {
    await esperar(900);
    while (ativo) {
      if (sonoLongo || (donoAcao && donoAcao === geracao) || Date.now() - ultimaInteracao < 3000) { await esperar(700); continue; }
      const g = nova();
      await escolherAcao()(g);
      await esperar(500 + Math.random() * 1500);
    }
  }
  async function piscar() {
    while (ativo) {
      await esperar(2200 + Math.random() * 4000); if (!ativo) return;
      classe('piscando', true); await esperar(130); classe('piscando', false);
      if (Math.random() < 0.25) { await esperar(170); classe('piscando', true); await esperar(120); classe('piscando', false); }
    }
  }

  // ----- O que a pessoa faz -----
  const acordou = () => { if (sonoLongo || pet.classList.contains('dormindo')) { sonoLongo = false; falar('Acordei! 😊'); } };
  // Ações da pessoa: o bichinho não é interrompido pela "vida própria" enquanto faz o que ela pediu.
  const doUsuario = () => { ultimaInteracao = Date.now(); acordou(); const g = nova(); donoAcao = g; return g; };
  const fimUsuario = (g) => { if (donoAcao === g) donoAcao = 0; ultimaInteracao = Date.now(); };
  async function carinho() {
    const g = doUsuario(); chip('Recebendo carinho');
    classe('feliz', true); classe(Math.random() < 0.5 ? 'inclina-e' : 'inclina-d', true); coracoes(5);
    if (Math.random() < 0.4) tocarSom();
    falar(sorteia(['Eu te amo! 💛', 'Mais carinho!', 'Que bom que você veio!', 'Hmmm, que gostoso 😌', 'Fica mais um pouquinho?']));
    p.vivo.carinhos++; document.getElementById('cCarinho').textContent = p.vivo.carinhos; db.salvarPet(p);
    await esperar(1700); if (valendo(g)) limparPoses(); fimUsuario(g);
  }
  async function comer() {
    const g = doUsuario(); chip('Indo comer'); pote.classList.add('cheio');
    await irPara(...posDe(pote, -4), 1.4); if (!valendo(g)) { pote.classList.remove('cheio'); return; }
    chip('Comendo'); classe('comendo', true); falar(j.comida ? `Nham! ${j.comida} 😋` : 'Nham nham 😋', 2400);
    await esperar(2600); pote.classList.remove('cheio'); if (!valendo(g)) return;
    classe('comendo', false); classe('feliz', true); coracoes(3);
    p.vivo.refeicoes++; db.salvarPet(p); ultimaInteracao = Date.now();
    await esperar(1200); if (valendo(g)) limparPoses(); fimUsuario(g);
  }
  async function brincar() {
    const g = doUsuario(); chip('Brincando');
    const bola = document.createElement('div'); bola.className = 'objeto'; bola.textContent = brinquedo;
    bola.style.left = x + 'px'; bola.style.top = (y - 60) + 'px'; mundo.appendChild(bola);
    const [bx, by] = limitar(Math.random() * W(), chaoTopo() + Math.random() * (H() - chaoTopo()));
    requestAnimationFrame(() => { bola.style.left = (bx - 20) + 'px'; bola.style.top = (by - 36) + 'px'; });
    classe('pulando', true); await esperar(450); classe('pulando', false);
    await irPara(bx, by, 2.1); bola.remove(); if (!valendo(g)) return;
    classe('pulando', true); falar(j.brinquedo ? `Minha ${j.brinquedo}! 🎉` : 'Peguei! 🎉'); coracoes(3, '⭐');
    p.vivo.brincadeiras++; db.salvarPet(p);
    await esperar(650); classe('pulando', false); classe('feliz', true); ultimaInteracao = Date.now();
    await esperar(900); if (valendo(g)) limparPoses(); fimUsuario(g);
  }
  async function dormir() {
    const g = doUsuario(); chip('Indo dormir');
    await irPara(...posDe(caminha, -6)); if (!valendo(g)) return;
    chip('Dormindo'); sonoLongo = true; classe('deitado', true); classe('dormindo', true); falar('Boa noite 😴', 2000); fimUsuario(g);
  }
  const acoes = {
    comer, carinho, brincar, dormir,
    som: () => { const g = doUsuario(); chip('Falando com você'); tocarSom(); classe('pulando', true); esperar(650).then(() => { if (valendo(g)) classe('pulando', false); fimUsuario(g); }); },
    truque: async () => { const g = doUsuario(); await mania(g, sorteia(manias.length ? manias : Object.keys(MANIAS))); fimUsuario(g); },
  };
  document.querySelectorAll('[data-acao]').forEach((b) => { b.onclick = () => acoes[b.dataset.acao](); });

  // Tocar no pet = carinho. Tocar ou arrastar no chão = ele vai atrás do dedo.
  pet.addEventListener('pointerdown', (e) => { e.stopPropagation(); carinho(); });
  let arrastando = false;
  const seguir = (e) => {
    const r = mundo.getBoundingClientRect();
    if (!alvo || !arrastando) { const g = doUsuario(); chip('Indo até você');
      irPara(e.clientX - r.left, e.clientY - r.top, 1.6).then(() => { if (valendo(g) && !arrastando) { classe('feliz', true); falar(sorteia(['Cheguei! 🐾', 'Oi! 💛', 'Tô aqui!'])); esperar(1200).then(() => { if (valendo(g)) classe('feliz', false); fimUsuario(g); }); } else fimUsuario(g); });
    } else { ultimaInteracao = Date.now(); const [px, py] = limitar(e.clientX - r.left, e.clientY - r.top); alvo.x = px; alvo.y = py; }
  };
  mundo.addEventListener('pointerdown', (e) => { if (e.target.closest('#pet')) return; arrastando = true; seguir(e); });
  mundo.addEventListener('pointermove', (e) => { olharPara(e.clientX, e.clientY); if (arrastando) seguir(e); });
  const soltar = () => { arrastando = false; };
  window.addEventListener('pointerup', soltar);
  window.addEventListener('pointercancel', soltar);

  posicionar();
  rafId = requestAnimationFrame(laco);
  if (aniversario(p)?.hoje) { falar(p.partiu ? 'Hoje é meu aniversário 🎂💜' : 'Hoje é meu aniversário! 🎂', 4000); coracoes(6, '🎉'); }
  else if (humor.chave === 'noite' && j.energia === 'calmo') { classe('deitado', true); classe('dormindo', true); falar('Zzz...', 2500); esperar(4000).then(() => { if (!sonoLongo) limparPoses(); }); }
  else falar(sorteia(['Oi! Senti sua falta 💛', 'Que bom te ver!', 'Você voltou! 🐾', humor.chave === 'manha' ? 'Bom dia! ☀️' : 'Oi, oi! 🐾']), 3000);
  vida(); piscar();
  limparTela = () => {
    ativo = false; cancelAnimationFrame(rafId); timers.forEach(clearTimeout); clearTimeout(falar.t);
    window.removeEventListener('pointerup', soltar); window.removeEventListener('pointercancel', soltar);
  };
}

// ---------- Memorial ----------
async function telaMemorial(id) {
  const p = await db.pet(id);
  if (!p) { location.hash = '#/'; return; }
  topo('Memorial', `#/pet/${id}`);
  const url = await fotoDoPet(p);
  const midias = (await db.midias(p.id)).sort((a, b) => a.criado - b.criado);
  const fotos = midias.filter((m) => m.tipo === 'foto' || m.tipo === 'video');
  const sons = midias.filter((m) => m.tipo === 'som');
  const ms = [...p.momentos].sort((a, b) => a.data.localeCompare(b.data));
  const cartas = [...p.cartas].sort((a, b) => b.criado - a.criado);
  const j = p.jeito;
  const lembr = await lembrancasDeHoje(p, midias);
  $app.innerHTML = `${lembr.map(cartaoLembranca).join('')}
    <div class="memorial-topo">${avatarHtml(url, p, 'grande')}
      <h2>${esc(p.nome)}</h2>
      <div class="suave">${p.nascimento ? dataBR(p.nascimento) : ''}${p.partiu ? ' 🌈 ' + dataBR(p.partiu.data) : ''}</div>
      ${j.manias ? `<p><i>"${esc(j.manias)}"</i></p>` : ''}
      ${textoAniversario(p) ? `<p><b>${textoAniversario(p)}</b></p>` : ''}
    </div>
    <div class="cartao centro">
      <div class="vela">🕯️</div>
      <p><b>${p.velas}</b> ${p.velas === 1 ? 'vela acesa' : 'velas acesas'} para ${p.sexo === 'femea' ? 'ela' : 'ele'}</p>
      <button id="vela" class="btn memoria">Acender uma vela</button>
    </div>
    ${fotos.length ? `<h3>Fotos e vídeos</h3><div class="galeria">${fotos.map((m) => `<div class="item">${m.tipo === 'video'
      ? `<video src="${urlDe(m)}" controls playsinline preload="metadata"></video>` : `<img src="${urlDe(m)}" alt="">`}</div>`).join('')}</div>` : ''}
    ${sons.length ? `<h3>A voz ${p.sexo === 'femea' ? 'dela' : 'dele'}</h3>${sons.map((s) => `<div class="som"><span>🔊</span><div style="flex:1;min-width:0"><div>${esc(s.nome)}</div><audio src="${urlDe(s)}" controls preload="metadata"></audio></div></div>`).join('')}` : ''}
    ${ms.length ? `<h3>Momentos</h3>${ms.map((m) => momentoHtml(m, new Map(midias.map((x) => [x.id, x])), false)).join('')}` : ''}
    <h3>Cartas para ${esc(p.nome)}</h3>
    <form id="carta" class="cartao">
      <textarea name="texto" required placeholder="Escreva o que ficou por dizer..."></textarea>
      <button class="btn memoria largo">Guardar carta</button>
    </form>
    ${cartas.map((c) => `<div class="cartao"><small class="suave">${new Date(c.criado).toLocaleDateString('pt-BR')}</small><p style="white-space:pre-wrap">${esc(c.texto)}</p>
      <button class="x" data-apagar="${c.id}" style="font-size:13px">apagar</button></div>`).join('')}
    <a class="btn claro largo" href="#/pet/${id}/vivo">🐾 Visitar ${esc(p.nome)} no celular</a>
    <div class="cartao apoio" style="margin-top:18px">
      <b>Se a saudade apertar muito</b>
      <p style="margin-bottom:0">O luto por um pet é real. Converse com alguém de confiança. Se precisar, o CVV atende de graça, 24 horas, pelo telefone 188.</p>
    </div>`;
  document.getElementById('vela').onclick = async () => { p.velas++; await db.salvarPet(p); aviso('Vela acesa 🕯️'); rotear(); };
  document.getElementById('carta').onsubmit = async (e) => {
    e.preventDefault(); const t = new FormData(e.target).get('texto').trim(); if (!t) return;
    p.cartas.push({ id: novoId(), texto: t, criado: Date.now() }); await db.salvarPet(p); aviso('Carta guardada 💜'); rotear();
  };
  $app.querySelectorAll('[data-apagar]').forEach((b) => b.onclick = async () => { if (confirm('Apagar esta carta?')) { p.cartas = p.cartas.filter((c) => c.id !== b.dataset.apagar); await db.salvarPet(p); rotear(); } });
}

// ---------- Ajustes: instalar, cópia de segurança ----------
let pedidoInstalar = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pedidoInstalar = e; });
const blobParaTexto = (b) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });
const textoParaBlob = async (t) => (await fetch(t)).blob();

async function telaAjustes() {
  topo('Ajustes', '#/');
  let uso = '';
  if (navigator.storage?.estimate) {
    const e = await navigator.storage.estimate();
    uso = `<p class="suave">Espaço usado pelo app: ${(e.usage / 1e6).toFixed(1)} MB.</p>`;
  }
  const instalado = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  $app.innerHTML = `
    <div class="cartao">
      <h3 style="margin-top:0">📲 Instalar na tela inicial</h3>
      ${instalado ? '<p>O app já está instalado. 🎉</p>' : `
      ${pedidoInstalar ? '<button id="instalar" class="btn largo">Instalar agora</button>' : ''}
      <p><b>Android (Chrome):</b> toque nos três pontinhos ⋮ no canto e escolha <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</p>
      <p><b>iPhone (Safari):</b> toque no botão Compartilhar (o quadrado com a setinha para cima) e escolha <b>Adicionar à Tela de Início</b>.</p>`}
    </div>
    <div class="cartao">
      <h3 style="margin-top:0">💾 Cópia de segurança</h3>
      <p>Nesta primeira versão, tudo fica guardado só neste celular. Se o app for apagado ou o celular trocar, os dados se perdem. Faça uma cópia de vez em quando e guarde no Google Drive ou no WhatsApp.</p>
      ${uso}
      <button id="exportar" class="btn largo">Baixar cópia de segurança</button>
      <label class="btn claro largo" for="importar">Restaurar uma cópia</label>
      <input id="importar" type="file" accept=".json,application/json" hidden>
      <p id="prog" class="suave centro"></p>
    </div>
    <div class="cartao"><h3 style="margin-top:0">🔒 Privacidade</h3>
      <p>As fotos, vídeos e sons ficam só no seu celular. O app não tem conta, não envia nada para a internet e não mostra propaganda.</p></div>
    <p class="suave centro">Pra Sempre Pet · versão 0.6</p>`;
  const ins = document.getElementById('instalar');
  if (ins) ins.onclick = async () => { pedidoInstalar.prompt(); await pedidoInstalar.userChoice; pedidoInstalar = null; rotear(); };
  const prog = document.getElementById('prog');
  document.getElementById('exportar').onclick = () => exportarCopia(null, prog);
  document.getElementById('importar').onchange = (e) => importarCopia(e.target.files[0], prog);
}
async function exportarCopia(petId, prog) {
  prog.textContent = 'Preparando a cópia...';
  const pets = (await db.pets()).filter((p) => !petId || p.id === petId);
  const midias = [];
  for (const m of await db.todasMidias()) if (!petId || m.petId === petId) midias.push({ ...m, blob: await blobParaTexto(m.blob) });
  const arq = new Blob([JSON.stringify({ app: 'pra-sempre-pet', versao: 1, criado: new Date().toISOString(), pets, midias })], { type: 'application/json' });
  const nome = petId && pets[0] ? pets[0].nome.toLowerCase().replace(/[^a-z0-9]+/g, '-') : 'todos';
  const a = document.createElement('a'); a.href = URL.createObjectURL(arq); a.download = `pra-sempre-pet-${nome}-${hoje()}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  prog.textContent = `Cópia pronta (${(arq.size / 1e6).toFixed(1)} MB). Guarde o arquivo num lugar seguro.`;
}
async function importarCopia(f, prog) {
  if (!f) return;
  try {
    prog.textContent = 'Restaurando...';
    const d = JSON.parse(await f.text());
    if (d.app !== 'pra-sempre-pet') throw new Error('Este arquivo não é uma cópia do Pra Sempre Pet.');
    for (const p of d.pets) await db.salvarPet(p);
    for (const m of d.midias) await db.salvarMidia({ ...m, blob: await textoParaBlob(m.blob) });
    aviso('Cópia restaurada 💛');
    if (PET_DO_ICONE) { await aplicarIdentidadeDoPet(); const p = await db.pet(PET_DO_ICONE); location.hash = p ? telaDoIcone(p) : '#/'; rotear(); }
    else location.hash = '#/';
  } catch (err) { prog.textContent = 'Não deu certo: ' + err.message; }
}

// ---------- Início ----------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register(BASE_APP + 'sw.js', { scope: BASE_APP }).catch(() => {}));
}
if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
aplicarIdentidadeDoPet().catch(() => {});
rotear();
