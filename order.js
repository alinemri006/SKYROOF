(() => {
const table = (() => {
  const q = +new URLSearchParams(location.search).get('t');
  if (q >= 1 && q <= TABLES) sessionStorage.setItem('skyTable', q);
  return +sessionStorage.getItem('skyTable') || 0;
})();
const pad = n => String(n).padStart(2,'0');
const live = !!DB_URL;

// المكونات الأساسية: راجعها وعدّلها حسب مطبخك
const BASE = {
  'pizza|مارينا':'صلصة طماطم، ثوم، زعتر',
  'pizza|مارغريتا':'صلصة طماطم، موزاريلا، ريحان',
  'pizza|التونو':'صلصة طماطم، موزاريلا، تن',
  'pizza|فقع':'صلصة طماطم، موزاريلا، فقع',
  'pizza|خضروات مشوية':'صلصة طماطم، موزاريلا، خضروات مشوية'
};
const EXTRAS = {pizza:['صوص','جبنة','فقع','نوتيلا','تن','خضرة']};


const load = k => { try { return JSON.parse(sessionStorage.getItem(k)); } catch(e) { return null; } };
let cart = load('skyCart') || [];
let sent = load('skySent'); // رقم آخر طلب مبعوت
const save = () => { sessionStorage.setItem('skyCart', JSON.stringify(cart)); sessionStorage.setItem('skySent', JSON.stringify(sent)); fabText(); };
const h = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
const btn = (text, fn, cls) => { const b = h('button', text, cls); b.type = 'button'; b.onclick = fn; return b; };
const fab = btn('', () => openCart(), 'cart-fab'); document.body.appendChild(fab);
function fabText(){ fab.textContent = `${table ? 'طاولة ' + pad(table) : 'طلبك'} (${cart.length})`; }
fabText();

function sheet(title){
  close();
  const ov = h('div','','ov'), s = h('div','','sheet');
  s.append(btn('إغلاق', close, 'x'), h('h3', title));
  ov.appendChild(s); ov.onclick = e => { e.stopPropagation(); if (e.target === ov) close(); };
  document.body.appendChild(ov); return s;
}
function close(){ document.querySelector('.ov')?.remove(); }

function openItem(cat, group, item, index){
  const old = index != null ? cart[index] : null;
  const s = sheet(`${group.title} ${item.ar}`);
  const base = (item.note || BASE[cat.id + '|' + item.ar] || '').split('،').map(x => x.trim()).filter(Boolean);
  const extras = (EXTRAS[cat.id] || []).filter(x => !base.includes(x));
  const state = new Map();
  base.forEach(n => state.set(n, {base:true, v: old?.removed.includes(n) ? 0 : 1}));
  extras.forEach(n => state.set(n, {base:false, v: old?.added.includes(n) ? 1 : 0}));
  state.forEach((o, name) => {
    const r = h('div','','row'), box = h('div','','st'), num = h('b');
    const minus = btn('−', () => { o.v = 0; draw(); }), plus = btn('+', () => { o.v = 1; draw(); });
    const draw = () => { num.textContent = o.v; minus.disabled = !o.v; plus.disabled = !!o.v; r.classList.toggle('off', o.base && !o.v); };
    box.append(minus, num, plus); r.append(h('span', o.base ? name : 'زيادة ' + name), box); s.appendChild(r); draw();
  });
  let size;
  if (group.sizes) { size = h('select'); group.sizes.forEach(z => size.add(new Option(z))); if (old?.size) size.value = old.size; s.appendChild(size); }
  const note = h('input'); note.placeholder = 'ملاحظة (اختياري)'; note.maxLength = 100; note.value = old?.note || ''; s.appendChild(note);
  s.appendChild(btn(old ? 'حفظ التعديل' : 'إضافة للطاولة', () => {
    const line = {id:old?.id || Date.now() + '-' + Math.random().toString(36).slice(2,7), cat:cat.id, group:group.title, name:item.ar, size:size?.value || '', note:note.value.trim(),
      removed:[...state].filter(([,o]) => o.base && !o.v).map(([n]) => n),
      added:[...state].filter(([,o]) => !o.base && o.v).map(([n]) => n)};
    if (old) cart[index] = line; else cart.push(line);
    save(); old ? openCart() : close();
  }, 'go'));
}

const describe = l => [l.size, l.removed?.length ? 'بدون: ' + l.removed.join('، ') : '', l.added?.length ? 'زيادة: ' + l.added.join('، ') : '', l.note].filter(Boolean).join(' | ');

async function api(method, path, body){
  const r = await fetch(`${DB_URL}/orders${path}.json`, {method, body: body && JSON.stringify(body)});
  if (!r.ok) throw new Error(r.status);
  return r.json();
}

// لو الكاشير استلم الطلب: نشيلو الأصناف المستلمة ونخلو الجديدة
async function sync(){
  if (!sent || !live) return;
  const o = await api('GET', '/' + sent);
  if (o && o.status === 'new') return;
  cart = o ? cart.filter(l => !Object.values(o.items || {}).some(x => x.id === l.id)) : [];
  sent = null; save();
}

async function send(button){
  if (!table) return alert('امسح كود QR اللي على طاولتك باش تطلب');
  button.disabled = true;
  try { await sync(); } catch(e) {}
  if (!cart.length) return openCart();
  const order = {table, items:cart, status:'new', time:Date.now()};
  try {
    if (live) {
      if (sent) await api('PUT', '/' + sent, order);
      else sent = (await api('POST', '', order)).name;
    } else {
      const all = JSON.parse(localStorage.getItem('skyDemo') || '{}');
      sent = sent || 'demo' + Date.now(); all[sent] = order; localStorage.setItem('skyDemo', JSON.stringify(all));
    }
    save();
    const s = sheet(live ? 'وصل طلبك للكاشير' : 'وضع تجربة: الطلب ما وصلش للكاشير');
    s.appendChild(h('p', 'تقدر تعدله من زر الطلب لين الكاشير يستلمه.'));
  } catch(e) { button.disabled = false; alert('الطلب ما انبعتش، تأكد من النت وعاود أو كلم الكاشير'); }
}

async function openCart(){
  try { await sync(); } catch(e) {}
  const s = sheet(table ? 'طلب طاولة ' + pad(table) : 'طلبك');
  if (!cart.length) s.appendChild(h('p', 'اضغط على أي صنف في المنيو باش تضيفه.'));
  cart.forEach((l, i) => {
    const r = h('div','','row'), info = h('div'), acts = h('div');
    info.append(h('b', `${l.group} ${l.name}`), h('div', describe(l)));
    acts.append(btn('تعديل', () => {
      const cat = MENU.find(c => c.id === l.cat), g = cat.groups.find(x => x.title === l.group);
      openItem(cat, g, g.items.find(x => x.ar === l.name), i);
    }), btn('حذف', () => { cart.splice(i,1); save(); openCart(); }));
    r.append(info, acts); s.appendChild(r);
  });
  if (cart.length) { const go = btn(sent ? 'تحديث الطلب' : 'اطلب', () => send(go), 'go'); s.appendChild(go); }
  else if (sent) s.appendChild(btn('إلغاء الطلب المبعوت', async () => {
    try { if (live) await api('PATCH', '/' + sent, {status:'cancelled'});
      else { const a = JSON.parse(localStorage.getItem('skyDemo')||'{}'); delete a[sent]; localStorage.setItem('skyDemo', JSON.stringify(a)); }
      sent = null; save(); close(); } catch(e) { alert('ما قدرناش نلغوه، كلم الكاشير'); }
  }, 'go'));
}

// الضغط على الصنف يفتح صفحة التعديل
document.addEventListener('click', e => {
  const li = e.target.closest('.menu-item'); if (!li) return;
  e.stopPropagation();
  const card = li.closest('.sub-card'), sec = li.closest('.menu-section');
  const cat = MENU.find(c => c.id === sec.id);
  const group = cat.groups[[...sec.querySelectorAll('.sub-card')].indexOf(card)];
  playTap('btn');
  openItem(cat, group, group.items[[...card.querySelectorAll('.menu-item')].indexOf(li)]);
}, true);
})();
