// RigorAtlas Home — Vitrine (>50%, Bioenergia prioritária, Nacionais & APC R$), Smart Chips, Ctrl+K & Shortlist
const SHORTLIST_KEY = 'rigoratlas_shortlist_v1';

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
  return r.apcBRL === 0 && r.apc_confirmado === true;
}

function isNacional(r) {
  const orig = String(r.origem || '').toLowerCase();
  const idm = String(r.idioma || '').toLowerCase();
  const cust = String(r.custo || '').toLowerCase();
  return orig.includes('brasil') || idm.includes('portugu') || cust.includes('r$');
}

function bioScore(r) {
  const text = `${r.area || ''} ${r.titulo || ''} ${r.alinhamento || ''} ${r.escopo || ''}`.toLowerCase();
  let score = 0;
  if (/bioener|agroener|biocombust|biomass|bioprocess|biodiesel|bioetanol|biog[áa]s/.test(text)) score += 3;
  if (/energia|energy|fuel|sustentab|biotecnolog|agronom|agrotec|agricult/.test(text)) score += 2;
  return score;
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

function formatApcLine(r) {
  if (isDiamante(r)) return 'APC: R$ 0,00 (Diamante · DOAJ)';
  if (r.apcOriginal) return `APC: ${r.apcOriginal} (Acesso Aberto)`;
  if (r.apcBRL != null && Number(r.apcBRL) > 0) return `APC: R$ ${Number(r.apcBRL).toLocaleString('pt-BR')}`;
  if (r.modeloCusto === 'a_confirmar' || r.modeloCusto === 'confirmar') return 'Custos a confirmar';
  const c = String(r.custo || '').trim();
  if (c) return c.length > 68 ? c.slice(0, 65) + '…' : c;
  return 'Custos a confirmar';
}

function renderBentoGrid() {
  const grid = $('bento-cards-grid');
  if (!grid || !allJournals.length) return;

  // Regulamento da capa: apenas periódicos com escore > 50% e priorização silenciosa por Bioenergia/Energia
  const eligible = allJournals.filter(r => Number(r.maiorPercentil) > 50);

  let items = [];
  if (activeTab === 'diamante') {
    items = eligible
      .filter(r => isDiamante(r) || (isCapes(r) && bioScore(r) > 0))
      .sort((a, b) => (isDiamante(b) ? 1 : 0) - (isDiamante(a) ? 1 : 0) || bioScore(b) - bioScore(a) || (b.maiorPercentil || 0) - (a.maiorPercentil || 0))
      .slice(0, 6);
  } else if (activeTab === 'nacionais') {
    items = eligible
      .filter(isNacional)
      .sort((a, b) => (isDiamante(b) ? 1 : 0) - (isDiamante(a) ? 1 : 0) || bioScore(b) - bioScore(a) || (b.maiorPercentil || 0) - (a.maiorPercentil || 0))
      .slice(0, 6);
  } else {
    items = eligible
      .filter(isCapes)
      .sort((a, b) => bioScore(b) - bioScore(a) || (b.maiorPercentil || 0) - (a.maiorPercentil || 0))
      .slice(0, 6);
  }

  grid.innerHTML = items.map((r, idx) => {
    const diam = isDiamante(r);
    const nac = isNacional(r);
    const est = getEstrato(r);
    const cs = r.citescore != null ? r.citescore : '—';
    const pct = r.maiorPercentil != null ? `${r.maiorPercentil}%` : '—';
    const saved = shortlist.has(r.id);
    const featuredClass = idx === 0 ? 'bento-card bento-featured' : 'bento-card';

    let badge = '<span class="bento-badge capes">🏛️ Isento CAPES PADICT</span>';
    if (diam) badge = '<span class="bento-badge diamante">💎 Diamante · APC R$ 0,00</span>';
    else if (nac) badge = '<span class="bento-badge capes" style="background:#fef3c7;color:#92400e">🇧🇷 Nacional · APC em R$</span>';

    return `
      <article class="${featuredClass}">
        <div class="bento-card-top">
          ${badge}
          <span class="bento-issn tabular-nums">${esc(r.issn || 'ISSN —')}</span>
        </div>
        <h3 class="bento-title">${esc(r.titulo)}</h3>
        <p class="bento-pub">${esc(r.editora || r.area || 'Periódico científico auditado')}</p>
        <div class="bento-metrics tabular-nums">
          <div><span>Estrato</span><strong>${esc(est)}</strong></div>
          <div><span>CiteScore</span><strong>${esc(cs)}</strong></div>
          <div><span>Percentil</span><strong>${esc(pct)}</strong></div>
        </div>
        <p class="bento-apc-line" style="margin:0;font-size:.8rem;color:#334155"><strong>Custo:</strong> ${esc(formatApcLine(r))}</p>
        <div class="bento-signals">
          ${nac ? '<span class="sig-pill">Brasil / PT ✓</span>' : ''}
          ${r.indexacaoScopus || r.citescore != null ? '<span class="sig-pill">Scopus ✓</span>' : ''}
          ${r.indexacaoWos || r.fatorImpacto != null ? '<span class="sig-pill">WoS ✓</span>' : ''}
          <span class="sig-pill">&gt; 50% ✓</span>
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
    wrap.innerHTML = '<p style="color:#475569;font-size:.9rem">Nenhum periódico salvo ainda. Clique em <strong>☆ Salvar</strong> nos cards da vitrine ou catálogo.</p>';
    return;
  }
  wrap.innerHTML = savedItems.map(r => `
    <div class="shortlist-item">
      <div>
        <strong>${esc(r.titulo)}</strong>
        <div style="font-size:.8rem;color:#475569">${esc(r.issn || '')} · Estrato ${esc(getEstrato(r))} · ${esc(formatApcLine(r))}</div>
      </div>
      <button type="button" class="shortlist-remove" data-home-remove="${r.id}" aria-label="Remover">✕</button>
    </div>`).join('');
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
    const lines = ['Titulo;ISSN;Editora;Estrato;CiteScore;Custo'];
    for (const r of rows) {
      lines.push(`"${r.titulo}";"${r.issn || ''}";"${r.editora || ''}";"${getEstrato(r)}";${r.citescore ?? ''};"${formatApcLine(r)}"`);
    }
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'rigoratlas_shortlist_submissao.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  });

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
    } else if (e.key === 'Escape') {
      if (!$('compare-modal')?.hidden) {
        $('compare-modal').hidden = true;
        return;
      }
      if ($('ai-question')?.value) $('ai-question').value = '';
      $('limpar')?.click();
    }
  });

  // Floating Compare Bar & Modal sync with #lista checkboxes
  const syncCompareBar = () => {
    const checked = document.querySelectorAll('#lista .cmp input[type="checkbox"]:checked').length;
    const bar = $('floating-compare-bar');
    if ($('floating-compare-count')) $('floating-compare-count').textContent = checked;
    if (bar) bar.hidden = checked === 0;
  };
  $('lista')?.addEventListener('change', e => {
    if (e.target.matches('.cmp input[type="checkbox"]')) setTimeout(syncCompareBar, 40);
  });
  $('floating-compare-open')?.addEventListener('click', () => {
    if ($('compare-modal')) $('compare-modal').hidden = false;
  });
  $('compare-modal-close')?.addEventListener('click', () => {
    if ($('compare-modal')) $('compare-modal').hidden = true;
  });
  $('floating-compare-clear')?.addEventListener('click', () => {
    document.querySelectorAll('#lista .cmp input[type="checkbox"]:checked').forEach(cb => cb.click());
    setTimeout(syncCompareBar, 40);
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
