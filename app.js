'use strict';
const $ = (id) => document.getElementById(id);
const state = { items: [], q: '', cat: 'All', basket: [] };
const money = (n) => '€' + n.toFixed(2);

function render() {
  const q = state.q.trim().toLowerCase();
  const shown = state.items.filter((p) =>
    (state.cat === 'All' || p.category === state.cat) && p.name.toLowerCase().includes(q));
  $('list').replaceChildren(...shown.map((p) => {
    const li = document.createElement('li');
    li.className = 'item';
    li.innerHTML = '<div class="emoji"></div><h2></h2><div class="muted"></div><button type="button"></button>';
    li.querySelector('.emoji').textContent = p.emoji || '🍞';
    li.querySelector('h2').textContent = p.name;
    li.querySelector('.muted').textContent = `${p.category} · ${money(p.price)}`;
    const b = li.querySelector('button');
    b.textContent = p.inStock ? 'Add to basket' : 'Sold out';
    b.disabled = !p.inStock;
    b.addEventListener('click', () => { state.basket.push(p); renderBasket(); });
    return li;
  }));
  $('empty').hidden = shown.length > 0;
}

function renderBasket() {
  const total = state.basket.reduce((s, p) => s + p.price, 0);
  $('basket').textContent = `${state.basket.length} items · ${money(total)}`;
}

function chips(cats) {
  $('cats').replaceChildren(...['All', ...cats].map((c) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = c;
    b.setAttribute('aria-pressed', String(c === state.cat));
    b.addEventListener('click', () => {
      state.cat = c;
      $('cats').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      render();
    });
    return b;
  }));
}

fetch('products.json', { cache: 'no-cache' })
  .then((r) => r.json())
  .then((d) => {
    state.items = d.products || [];
    chips([...new Set(state.items.map((p) => p.category))]);
    render();
  })
  .catch(() => { $('empty').hidden = false; $('empty').textContent = 'Could not load products.json.'; });

$('search').addEventListener('input', (e) => { state.q = e.target.value; render(); });
$('clear').addEventListener('click', () => { state.basket = []; renderBasket(); });
