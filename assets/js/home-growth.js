// RigorAtlas Home — Vitrine Diamante (Bento Grid), Smart Chips, Ctrl+K, Calculadora APC & Shortlist
const SHORTLIST_KEY = 'rigoratlas_shortlist_v1';
const USD_TO_BRL = 5.5;
const AVG_APC_USD = 2200;

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let allJournals = [];
let activeTab = 'diamante';
let shortlist = new Set(JSON.parse(localStorage.getItem(SHORTLIST_KEY) || '[]'));

function isCapes(r) {
  return Boolean(
    (r.acordoCapes && (r.acordoCapes === true || r.acordoCapes.elegivel)) ||
    (r.painelCapesTrimestral && (r.painelCapesTrimestral.contratoReferencia || r.painelCapesTrimestral.editoraConveniada))
  );
}

function isDiamante(r) {
  const m = String(r.modeloCusto || '').toLowerCase();
  const c = String(r.custo || '').toLowerCase();
  return r.apcBRL === 0 || m.includes('diamante') || m.includes('gratuit') || c.includes('sem apc');
}

function getEstrato(r) {
  if (r.estrato && typeof r.estrato === 'string') return r.estrato.toUpperCase();
  const p = Number(r.maiorPercentil);
  if (Number.isFinite(p) && p > 0) {
    if (p >= 87.5) return 'A1';
    if (p >= 75) return 'A2';
    if (p >= 62.5) return 'A3';
    if (p >= 50) return 'A4';
    return 'B1';
  }
  const sjr = String(r.sjr || '').toUpperCase();
  if (sjr.includes('Q1')) return 'A1';
  if (sjr.includes('Q2')) return 'A2';
  return 'A3';
}

function saveShortlist() {
  localStorage.setItem(SHORTLIST_KEY, JSON.stringify(Array.from(shortlist)));
  if ($('home-shortlist-count')) $('home-shortlist-count').textContent = shortlist.size;
  renderShortlistDrawer();
}

function renderBentoGrid() {
  const grid = $('bento-cards-grid');
  if (!grid || !allJournals.length) return;

  let items = [];
  if (activeTab === 'diamante') {
    items = allJournals.filter(isDiamante).sort((a, b) => (b.maiorPercentil || 0) - (a.maiorPercentil || 0)).slice(0, 6);
  } else if (activeTab === 'rapidas') {
    items = allJournals
      .filter(r => isDiamante(r) || isCapes(r))
      .sort((a, b) => (Number(a.prazoPublicacaoDias || 180) - Number(b.prazoPublicacaoDias || 180)))
      .slice(0, 6);
  } else {
    items = allJournals
      .filter(r => isCapes(r))
      .sort((a, b) => (Number(b.maiorPercentil || 0) - Number(a.maiorPercentil || 0)))
      .slice(0, 6);
  }

  grid.innerHTML = items.map((r, idx) => {
    const diam = isDiamante(r);
    const est = getEstrato(r);
    const cs = r.citescore != null ? r.citescore : '—';
    const pct = r.maiorPercentil != null ? `${r.maiorPercentil}%` : '—';
    const saved = shortlist.has(r.id);
    const featuredClass = idx === 0 ? 'bento-card bento-featured' : 'bento-card';

    return `
      <article class="${featuredClass}">
        <div class="bento-card-top">
          <span class="bento-badge ${diam ? 'diamante' : 'capes'}">${diam ? '💎 Diamante · APC R$ 0,00' : '🏛️ Isento CAPES PADICT'}</span>
          <span class="bento-issn tabular-nums">${esc(r.issn || 'ISSN —')}</span>
        </div>
        <h3 class="bento-title">${esc(r.titulo)}</h3>
        <p class="bento-pub">${esc(r.editora || 'Editora científica auditada')}</p>
        <div class="bento-metrics tabular-nums">
          <div><span>Estrato</span><strong>${esc(est)}</strong></div>
          <div><span>CiteScore</span><strong>${esc(cs)}</strong></div>
          <div><span>Percentil</span><strong>${esc(pct)}</strong></div>
        </div>
        <div class="bento-signals">
          ${diam ? '<span class="sig-pill">DOAJ / Diamante ✓</span>' : ''}
          ${r.indexacaoScopus || r.citescore != null ? '<span class="sig-pill">Scopus ✓</span>' : ''}
          ${r.indexacaoWos || r.fatorImpacto != null ? '<span class="sig-pill">WoS ✓</span>' : ''}
          <span class="sig-pill">Auditado ✓</span>
        </div>
        <div class="bento-actions">
          ${r.url ? `<a class="bento-cta" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">Ver Escopo &amp; Submeter ↗</a>` : ''}
          <button type="button" class="bento-save ${saved ? 'saved' : ''}" data-home-save="${r.id}">${saved ? '★ Salvo' : '☆ Salvar'}</button>
        </div>
      </article>`;
  }).join('');
}

function renderShortlistDrawer() {
  const wrap = $('home-shortlist-items');
  if (!wrap) return;
  const savedItems = allJournals.filter(r => shortlist.has(r.id));
  if (!savedItems.length) {
    wrap.innerHTML = '<p style="color:#475569;font-size:.9rem">Nenhum periódico salvo ainda. Clique em <strong>☆ Salvar</strong> nos cards da vitrine.</p>';
    return;
  }
  wrap.innerHTML = savedItems.map(r => `
    <div class="shortlist-item">
      <div>
        <strong>${esc(r.titulo)}</strong>
        <div style="font-size:.8rem;color:#475569">${esc(r.issn || '')} · Estrato ${esc(getEstrato(r))} · ${isDiamante(r) ? 'Diamante (APC R$ 0)' : 'Acordo CAPES'}</div>
      </div>
      <button type="button" class="shortlist-remove" data-home-remove="${r.id}" aria-label="Remover">✕</button>
    </div>`).join('');
}

function updateApcCalculator() {
  const n = Number($('calc-articles-input')?.value || 5);
  const usd = n * AVG_APC_USD;
  const brl = usd * USD_TO_BRL;
  if ($('calc-articles-val')) $('calc-articles-val').textContent = n;
  if ($('calc-savings-brl')) $('calc-savings-brl').textContent = brl.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  if ($('calc-savings-usd')) $('calc-savings-usd').textContent = `(~USD ${usd.toLocaleString('pt-BR')} evitados em taxas APC)`;
}

function triggerSmartSearch(queryKey) {
  const map = {
    diamante: 'sem taxa diamante',
    capes: 'acordo capes elsevier springer',
    a1: 'Q1 A1 citescore',
    rapida: 'revisao rapida',
  };
  const input = $('ai-question');
  const form = $('ai-search-form');
  if (input && form) {
    input.value = map[queryKey] || queryKey;
    input.focus();
    form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  }
}

async function initHomeGrowth() {
  try {
    const resp = await fetch('./assets/data/revistas.json');
    const json = await resp.json();
    allJournals = json.revistas || [];
  } catch (e) {
    console.error('Erro ao carregar vitrine:', e);
  }

  renderBentoGrid();
  saveShortlist();
  updateApcCalculator();

  document.querySelectorAll('.bento-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      activeTab = btn.getAttribute('data-bento-tab') || 'diamante';
      document.querySelectorAll('.bento-tab').forEach(b => b.classList.toggle('active', b === btn));
      renderBentoGrid();
    });
  });

  $('bento-cards-grid')?.addEventListener('click', e => {
    const btn = e.target.closest('[data-home-save]');
    if (!btn) return;
    const id = Number(btn.getAttribute('data-home-save'));
    if (shortlist.has(id)) shortlist.delete(id);
    else shortlist.add(id);
    saveShortlist();
    renderBentoGrid();
  });

  $('home-shortlist-items')?.addEventListener('click', e => {
    const btn = e.target.closest('[data-home-remove]');
    if (!btn) return;
    shortlist.delete(Number(btn.getAttribute('data-home-remove')));
    saveShortlist();
    renderBentoGrid();
  });

  const drawer = $('home-shortlist-drawer');
  $('home-shortlist-btn')?.addEventListener('click', () => {
    drawer?.classList.add('open');
    drawer?.setAttribute('aria-hidden', 'false');
  });
  $('home-shortlist-close')?.addEventListener('click', () => {
    drawer?.classList.remove('open');
    drawer?.setAttribute('aria-hidden', 'true');
  });

  $('home-shortlist-export')?.addEventListener('click', () => {
    const rows = allJournals.filter(r => shortlist.has(r.id));
    if (!rows.length) return;
    const lines = ['Titulo;ISSN;Editora;Estrato;CiteScore;Enquadramento'];
    for (const r of rows) {
      lines.push(`"${r.titulo}";"${r.issn || ''}";"${r.editora || ''}";"${getEstrato(r)}";${r.citescore ?? ''};"${isDiamante(r) ? 'Diamante APC Zero' : 'CAPES PADICT'}"`);
    }
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'rigoratlas_shortlist_submissao.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  });

  $('calc-articles-input')?.addEventListener('input', updateApcCalculator);

  document.querySelectorAll('.smart-chip').forEach(ch => {
    ch.addEventListener('click', () => triggerSmartSearch(ch.getAttribute('data-smart-query')));
  });

  document.querySelectorAll('.route-pill[data-route]').forEach(rp => {
    rp.addEventListener('click', () => {
      const r = rp.getAttribute('data-route');
      if (r === 'diamante') {
        activeTab = 'diamante';
        document.querySelectorAll('.bento-tab').forEach(b => b.classList.toggle('active', b.getAttribute('data-bento-tab') === 'diamante'));
        renderBentoGrid();
      } else if (r === 'capes') {
        triggerSmartSearch('capes');
      }
    });
  });

  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      $('ai-question')?.focus();
      $('ai-question')?.select();
    }
  });

  // Catalog Quick Pills & Shortlist delegation in #lista
  $('lista')?.addEventListener('click', e => {
    const btn = e.target.closest('[data-home-save]');
    if (!btn) return;
    const id = Number(btn.getAttribute('data-home-save'));
    if (shortlist.has(id)) shortlist.delete(id);
    else shortlist.add(id);
    saveShortlist();
    btn.classList.toggle('saved', shortlist.has(id));
    btn.textContent = shortlist.has(id) ? '★' : '☆';
    renderBentoGrid();
  });

  document.querySelectorAll('[data-cat-quick]').forEach(pill => {
    pill.addEventListener('click', () => {
      const k = pill.getAttribute('data-cat-quick');
      const applyFilter = (id, val) => {
        const el = $(id);
        if (!el) return;
        el.value = el.value === val ? '' : val;
        pill.classList.toggle('active', el.value === val);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      };
      if (k === 'sem') applyFilter('custo', 'sem');
      else if (k === 'capes') applyFilter('acordoCapes', 'sim');
      else if (k === 'q1') applyFilter('percentil', '50');
      else if (k === 'pt') applyFilter('idioma', 'Português');
    });
  });
}

document.addEventListener('DOMContentLoaded', initHomeGrowth);
