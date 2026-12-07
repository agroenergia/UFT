// RigorAtlas BI — Gestão CAPES, Auditoria Científica (DOAJ) & Assistente Workers AI
const WORKER_URL = 'https://ppg-ia-gateway.mdqmichael.workers.dev/';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const SHORTLIST_KEY = 'rigoratlas_shortlist_v1';
const PAGE_SIZE = 20;
const ESTRATO_RANK = { A1: 5, A2: 4, A3: 3, A4: 2, B1: 1, '—': 0 };

const biState = {
  revistas: [],
  capesReport: null,
  filtered: [],
  page: 1,
  sortBy: 'citescore',
  sortDir: 'desc',
  shortlistOnly: false,
  shortlist: new Set(JSON.parse(localStorage.getItem(SHORTLIST_KEY) || '[]')),
};

function saveShortlist() {
  localStorage.setItem(SHORTLIST_KEY, JSON.stringify(Array.from(biState.shortlist)));
  if ($('shortlist-count')) $('shortlist-count').textContent = biState.shortlist.size;
}

function isCapesCovered(r) {
  return Boolean(
    (r.acordoCapes && (r.acordoCapes === true || r.acordoCapes.elegivel)) ||
    (r.painelCapesTrimestral && (r.painelCapesTrimestral.contratoReferencia || r.painelCapesTrimestral.editoraConveniada)) ||
    /capes/i.test(String(r.modeloCusto || ''))
  );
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
  if (sjr.includes('Q3')) return 'A3';
  if (sjr.includes('Q4')) return 'A4';
  return '—';
}

function isDiamante(r) {
  const m = String(r.modeloCusto || '').toLowerCase();
  const c = String(r.custo || '').toLowerCase();
  return r.apcBRL === 0 || m.includes('diamante') || m.includes('gratuit') || c.includes('sem apc');
}

function renderCapesKpis() {
  const total = biState.revistas.length;
  const capesCount = biState.revistas.filter(isCapesCovered).length;
  const diamCount = biState.revistas.filter(isDiamante).length;
  const a1a2Count = biState.revistas.filter(r => ['A1', 'A2'].includes(getEstrato(r))).length;

  if ($('bi-kpi-total')) $('bi-kpi-total').textContent = total.toLocaleString('pt-BR');
  if ($('bi-kpi-total-meta')) $('bi-kpi-total-meta').textContent = 'Periódicos com indicadores auditados';

  if ($('bi-kpi-capes')) $('bi-kpi-capes').textContent = capesCount.toLocaleString('pt-BR');
  if ($('bi-kpi-capes-meta')) $('bi-kpi-capes-meta').textContent = `${total ? ((capesCount / total) * 100).toFixed(1) : 0}% do catálogo com cobertura PADICT`;

  if ($('bi-kpi-diamante')) $('bi-kpi-diamante').textContent = diamCount.toLocaleString('pt-BR');
  if ($('bi-kpi-diamante-meta')) $('bi-kpi-diamante-meta').textContent = 'Sujeito à validação cruzada DOAJ';

  if ($('bi-kpi-estrato')) $('bi-kpi-estrato').textContent = a1a2Count.toLocaleString('pt-BR');
  if ($('bi-kpi-estrato-meta')) $('bi-kpi-estrato-meta').textContent = `${total ? ((a1a2Count / total) * 100).toFixed(1) : 0}% em estrato superior A1/A2`;

  if ($('bi-capes-date') && biState.capesReport?.dataAuditoria) {
    $('bi-capes-date').textContent = `Auditoria CAPES: ${biState.capesReport.dataAuditoria}`;
  }
}

function renderCapesPublishersChart() {
  const wrap = $('bi-capes-publishers-chart');
  if (!wrap) return;
  const dist = biState.capesReport?.distribuicaoPorEditoraCAPES || {};
  const entries = Object.entries(dist).sort((a, b) => b[1] - a[1]);
  if (!entries.length) {
    wrap.innerHTML = '<p class="glass-card-sub">Sem dados de distribuição por editora.</p>';
    return;
  }
  const maxVal = Math.max(...entries.map(e => e[1]), 1);
  const colors = ['#0e7490', '#15803d', '#0284c7', '#b45309', '#4f46e5', '#0f766e', '#64748b'];

  wrap.innerHTML = `<div class="bi-hbar-list">${entries.map(([pub, val], idx) => {
    const pct = (val / maxVal) * 100;
    const color = colors[idx % colors.length];
    return `
      <div class="bi-hbar-row">
        <div class="bi-hbar-label">${esc(pub)}</div>
        <div class="bi-hbar-track">
          <div class="bi-hbar-fill" style="width:${pct.toFixed(1)}%;background:${color}"></div>
        </div>
        <div class="bi-hbar-val">${val}</div>
      </div>`;
  }).join('')}</div>`;
}

function renderEstratoCostChart() {
  const wrap = $('bi-estrato-cost-chart');
  if (!wrap) return;
  const estratos = ['A1', 'A2', 'A3', 'A4', 'B1'];
  const rows = estratos.map(est => {
    const sub = biState.revistas.filter(r => getEstrato(r) === est);
    const diam = sub.filter(isDiamante).length;
    const capes = sub.filter(r => !isDiamante(r) && isCapesCovered(r)).length;
    const other = Math.max(0, sub.length - diam - capes);
    return { est, total: sub.length, diam, capes, other };
  }).filter(x => x.total > 0);

  const maxTotal = Math.max(...rows.map(r => r.total), 1);
  wrap.innerHTML = `
    <div class="chart-legend" style="margin-bottom:10px">
      <span class="legend-item"><span class="legend-swatch" style="background:#15803d"></span> Diamante (APC = R$ 0)</span>
      <span class="legend-item"><span class="legend-swatch" style="background:#0e7490"></span> Acordo CAPES (PADICT)</span>
      <span class="legend-item"><span class="legend-swatch" style="background:#94a3b8"></span> Taxa Direta / Híbrida</span>
    </div>
    <div class="bi-hbar-list">
      ${rows.map(r => {
        const wDiam = (r.diam / maxTotal) * 100;
        const wCapes = (r.capes / maxTotal) * 100;
        const wOther = (r.other / maxTotal) * 100;
        return `
          <div class="bi-hbar-row">
            <div class="bi-hbar-label">Estrato ${esc(r.est)}</div>
            <div class="bi-hbar-track bi-stacked">
              <div style="width:${wDiam.toFixed(1)}%;background:#15803d" title="Diamante: ${r.diam}"></div>
              <div style="width:${wCapes.toFixed(1)}%;background:#0e7490" title="CAPES: ${r.capes}"></div>
              <div style="width:${wOther.toFixed(1)}%;background:#94a3b8" title="Outros: ${r.other}"></div>
            </div>
            <div class="bi-hbar-val">${r.total}</div>
          </div>`;
      }).join('')}
    </div>`;
}

function populateFacetCounts() {
  const estSel = $('bi-filter-estrato');
  if (estSel) {
    const counts = { A1: 0, A2: 0, A3: 0, A4: 0, B1: 0 };
    for (const r of biState.revistas) {
      const e = getEstrato(r);
      if (counts[e] !== undefined) counts[e]++;
    }
    estSel.innerHTML = [
      `<option value="all">Todos os Estratos (${biState.revistas.length})</option>`,
      ...Object.entries(counts).map(([k, v]) => `<option value="${k}">Estrato ${k} (${v})</option>`)
    ].join('');
  }
  const cusSel = $('bi-filter-custo');
  if (cusSel) {
    const capesN = biState.revistas.filter(isCapesCovered).length;
    const diamN = biState.revistas.filter(isDiamante).length;
    cusSel.innerHTML = `
      <option value="all">Todos os Custos (${biState.revistas.length})</option>
      <option value="capes">Acordo CAPES PADICT (${capesN})</option>
      <option value="diamante">Diamante APC = R$ 0 (${diamN})</option>`;
  }
  saveShortlist();
}

function applyBiTableFilters(resetPage = true) {
  if (resetPage) biState.page = 1;
  const est = $('bi-filter-estrato')?.value || 'all';
  const custo = $('bi-filter-custo')?.value || 'all';
  const q = ($('bi-filter-search')?.value || '').trim().toLowerCase();

  let list = biState.revistas.filter(r => {
    if (biState.shortlistOnly && !biState.shortlist.has(r.id)) return false;
    if (est !== 'all' && getEstrato(r) !== est) return false;
    if (custo === 'capes' && !isCapesCovered(r)) return false;
    if (custo === 'diamante' && !isDiamante(r)) return false;
    if (q) {
      const hay = `${r.titulo || ''} ${r.issn || ''} ${r.editora || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const dir = biState.sortDir === 'asc' ? 1 : -1;
  list.sort((a, b) => {
    if (biState.sortBy === 'estrato') {
      return ((ESTRATO_RANK[getEstrato(a)] || 0) - (ESTRATO_RANK[getEstrato(b)] || 0)) * dir;
    }
    const va = Number(a.citescore ?? a.fatorImpacto ?? -1);
    const vb = Number(b.citescore ?? b.fatorImpacto ?? -1);
    return (va - vb) * dir;
  });

  biState.filtered = list;
  const total = list.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (biState.page > totalPages) biState.page = totalPages;
  const startIdx = (biState.page - 1) * PAGE_SIZE;
  const slice = list.slice(startIdx, startIdx + PAGE_SIZE);

  if ($('bi-table-count')) {
    $('bi-table-count').textContent = total
      ? `Exibindo ${startIdx + 1}–${startIdx + slice.length} de ${total} periódicos filtrados`
      : 'Nenhum periódico encontrado com os filtros atuais';
  }

  const body = $('bi-journals-body');
  if (body) {
    if (!slice.length) {
      body.innerHTML = '<tr><td colspan="7">Nenhum periódico encontrado com os filtros selecionados.</td></tr>';
    } else {
      body.innerHTML = slice.map(r => {
        const cs = r.citescore != null ? `CS ${r.citescore}` : '—';
        const jif = r.fatorImpacto != null ? `JIF ${r.fatorImpacto}` : '—';
        let badge = '<span class="bi-pill neutral">Taxa / Híbrida</span>';
        if (isDiamante(r)) badge = '<span class="bi-pill green">Diamante (APC R$ 0)</span>';
        else if (isCapesCovered(r)) badge = '<span class="bi-pill blue">Acordo CAPES PADICT</span>';
        const saved = biState.shortlist.has(r.id);

        return `
          <tr>
            <td><strong>${esc(r.titulo)}</strong></td>
            <td><code>${esc(r.issn || '—')}</code></td>
            <td>${esc(r.editora || '—')}</td>
            <td><strong>${esc(getEstrato(r))}</strong></td>
            <td>${esc(cs)} · ${esc(jif)}</td>
            <td>${badge}</td>
            <td style="white-space:nowrap">
              <button type="button" class="bi-row-btn ${saved ? 'saved' : ''}" data-shortlist-id="${r.id}">${saved ? '★ Salvo' : '☆ Shortlist'}</button>
              ${r.url ? `<a class="bi-row-link" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">Site ↗</a>` : ''}
            </td>
          </tr>`;
      }).join('');
    }
  }

  const pag = $('bi-pagination');
  if (pag) {
    pag.innerHTML = `
      <button type="button" class="pres-action-btn ghost" id="bi-pg-prev" ${biState.page <= 1 ? 'disabled' : ''} style="color:#0f172a;border-color:#cbd5e1;background:#fff">‹ Anterior</button>
      <span class="glass-card-sub">Página <strong>${biState.page}</strong> de <strong>${totalPages}</strong></span>
      <button type="button" class="pres-action-btn ghost" id="bi-pg-next" ${biState.page >= totalPages ? 'disabled' : ''} style="color:#0f172a;border-color:#cbd5e1;background:#fff">Próxima ›</button>`;
    $('bi-pg-prev')?.addEventListener('click', () => { biState.page--; applyBiTableFilters(false); });
    $('bi-pg-next')?.addEventListener('click', () => { biState.page++; applyBiTableFilters(false); });
  }
}

function exportFilteredCsv() {
  const rows = biState.filtered.length ? biState.filtered : biState.revistas;
  const header = ['Titulo', 'ISSN', 'Editora', 'Estrato', 'CiteScore', 'JIF', 'Acordo_CAPES', 'Diamante_Heuristica'];
  const csvLines = [header.join(';')];
  for (const r of rows) {
    const line = [
      `"${String(r.titulo || '').replace(/"/g, '""')}"`,
      `"${String(r.issn || '')}"`,
      `"${String(r.editora || '').replace(/"/g, '""')}"`,
      `"${String(getEstrato(r))}"`,
      r.citescore ?? '',
      r.fatorImpacto ?? '',
      isCapesCovered(r) ? 'Sim' : 'Nao',
      isDiamante(r) ? 'Sim' : 'Nao',
    ].join(';');
    csvLines.push(line);
  }
  const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'rigoratlas_gestao_capes_bi.csv';
  a.click();
  URL.revokeObjectURL(a.href);
}

function renderDoajDonut(tp, fp, notFound) {
  const wrap = $('doaj-donut-wrap');
  if (!wrap) return;
  const total = Math.max(tp + fp + notFound, 1);
  const indexed = tp + fp;
  const prec = indexed ? ((tp / indexed) * 100).toFixed(1) : '0.0';
  const r = 44;
  const c = 2 * Math.PI * r;
  const tpLen = (tp / total) * c;
  const fpLen = (fp / total) * c;

  wrap.innerHTML = `
    <svg viewBox="0 0 120 120" width="120" height="120" aria-label="Precisão DOAJ">
      <circle cx="60" cy="60" r="${r}" fill="none" stroke="#e2e8f0" stroke-width="14"/>
      <circle cx="60" cy="60" r="${r}" fill="none" stroke="#15803d" stroke-width="14"
        stroke-dasharray="${tpLen.toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 60 60)"/>
      <circle cx="60" cy="60" r="${r}" fill="none" stroke="#dc2626" stroke-width="14"
        stroke-dasharray="${fpLen.toFixed(1)} ${c.toFixed(1)}" stroke-dashoffset="-${tpLen.toFixed(1)}" transform="rotate(-90 60 60)"/>
      <text x="60" y="57" text-anchor="middle" font-size="16" font-weight="800" fill="#0f172a">${prec}%</text>
      <text x="60" y="72" text-anchor="middle" font-size="9" fill="#475569">Precisão</text>
    </svg>`;
}

async function runLiveDoajAudit() {
  const btn = $('btn-run-doaj-audit');
  const tbody = $('doaj-audit-body');
  const metricsBox = $('doaj-metrics-box');
  if (!tbody || !metricsBox) return;

  if (btn) { btn.disabled = true; btn.textContent = 'Verificando…'; }
  tbody.innerHTML = '<tr><td colspan="4">Consultando base oficial do DOAJ em tempo real…</td></tr>';

  const candidates = [];
  for (const r of biState.revistas) {
    if (!isDiamante(r)) continue;
    const m = String(r.issn || '').match(/\d{4}-\d{3}[\dXx]/);
    if (m) candidates.push({ titulo: r.titulo, issn: m[0].toUpperCase() });
  }

  let tp = 0, fp = 0, notFound = 0;
  const rowsHtml = [];

  for (const item of candidates.slice(0, 12)) {
    try {
      let resp = await fetch(`${WORKER_URL}api/doaj?issn=${encodeURIComponent(item.issn)}`).catch(() => null);
      if (!resp || !resp.ok) {
        resp = await fetch(`https://doaj.org/api/search/journals/issn:${encodeURIComponent(item.issn)}`);
      }
      const json = await resp.json();
      const res = json?.results || [];
      if (!res.length) {
        notFound++;
        rowsHtml.push(`<tr><td>${esc(item.titulo)}</td><td><code>${esc(item.issn)}</code></td><td>Não localizado no DOAJ</td><td><span class="bi-pill neutral">Sem registro DOAJ</span></td></tr>`);
      } else {
        const apc = res[0]?.bibjson?.apc || {};
        if (apc.has_apc === false) {
          tp++;
          rowsHtml.push(`<tr><td>${esc(item.titulo)}</td><td><code>${esc(item.issn)}</code></td><td>Isento de taxa editorial</td><td><span class="bi-pill green">Acesso Aberto Diamante</span></td></tr>`);
        } else if (apc.has_apc === true) {
          fp++;
          const maxInfo = apc.max?.[0] ? `${apc.max[0].price} ${apc.max[0].currency}` : 'Cobrança informada';
          rowsHtml.push(`<tr><td>${esc(item.titulo)}</td><td><code>${esc(item.issn)}</code></td><td>Taxa editorial (${esc(maxInfo)})</td><td><span class="bi-pill red">Possui Taxa (APC)</span></td></tr>`);
        } else {
          notFound++;
          rowsHtml.push(`<tr><td>${esc(item.titulo)}</td><td><code>${esc(item.issn)}</code></td><td>Taxa não informada</td><td><span class="bi-pill neutral">Conferência manual</span></td></tr>`);
        }
      }
    } catch {
      notFound++;
      rowsHtml.push(`<tr><td>${esc(item.titulo)}</td><td><code>${esc(item.issn)}</code></td><td>Indisponível no momento</td><td><span class="bi-pill neutral">Repetir consulta</span></td></tr>`);
    }
  }

  renderDoajDonut(tp, fp, notFound);
  const prec = (tp + fp) ? ((tp / (tp + fp)) * 100).toFixed(1) : '0.0';
  metricsBox.innerHTML = `
    <p><strong>Periódicos verificados:</strong> ${candidates.slice(0, 12).length} títulos com ISSN.</p>
    <p><strong>Isentos de taxa (Diamante):</strong> ${tp} &nbsp;|&nbsp; <strong>Com taxa editorial:</strong> ${fp} &nbsp;|&nbsp; <strong>Fora do DOAJ:</strong> ${notFound}</p>
    <p><strong>Índice de conformidade no DOAJ:</strong> <strong>${prec}%</strong></p>`;
  tbody.innerHTML = rowsHtml.join('') || '<tr><td colspan="4">Nenhum periódico com ISSN encontrado.</td></tr>';
  if (btn) { btn.disabled = false; btn.textContent = '▶ Verificar no DOAJ'; }
}

async function sendWorkerQuery() {
  const role = $('wk-role')?.value || 'coordenacao';
  const prompt = ($('wk-prompt')?.value || '').trim();
  const box = $('wk-response-box');
  if (!prompt || !box) return;

  box.innerHTML = '<p class="glass-card-sub">Consultando base de gestão em tempo real…</p>';
  try {
    const resp = await fetch(WORKER_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Role': role },
      body: JSON.stringify({ message: prompt, role }),
    });
    const data = await resp.json();

    if (data.blocked) {
      box.innerHTML = `<div class="wk-alert"><strong>Consulta não autorizada:</strong> ${esc(data.reason)}</div>`;
    } else {
      box.innerHTML = `<div class="wk-answer">${esc(data.answer)}</div>`;
    }
  } catch (err) {
    box.innerHTML = `<div class="wk-alert">Serviço temporariamente indisponível: ${esc(err.message)}</div>`;
  }
}

const LINE_QUERIES = {
  all: 'sustainability OR "machine learning" OR bioeconomy OR "digital transformation"',
  sustentabilidade: '(sustainability OR bioeconomy OR climate OR biodiversity) AND ("life cycle" OR carbon OR environment)',
  bioprocessos: '(energy OR materials OR bioprocess OR fermentation) AND (optimization OR efficiency OR renewable)',
  digital: '("machine learning" OR "artificial intelligence" OR "data science") AND (governance OR healthcare OR agriculture OR education)',
  tocantins: 'Tocantins AND (sustainability OR bioenergy OR agriculture OR health OR education)',
};

function renderHorizontalBars(containerId, entries, palette) {
  const wrap = $(containerId);
  if (!wrap) return;
  if (!entries.length) {
    wrap.innerHTML = '<p class="glass-card-sub">Nenhum registro agregado encontrado para o filtro atual.</p>';
    return;
  }
  const maxVal = Math.max(...entries.map(e => e[1]), 1);
  wrap.innerHTML = `<div class="bi-hbar-list">${entries.map(([label, val], idx) => {
    const pct = (val / maxVal) * 100;
    const color = palette[idx % palette.length];
    return `
      <div class="bi-hbar-row">
        <div class="bi-hbar-label" title="${esc(label)}">${esc(label)}</div>
        <div class="bi-hbar-track">
          <div class="bi-hbar-fill" style="width:${pct.toFixed(1)}%;background:${color}"></div>
        </div>
        <div class="bi-hbar-val">${val.toLocaleString('pt-BR')}</div>
      </div>`;
  }).join('')}</div>`;
}

async function loadNationalRankings() {
  const lineId = $('filter-line')?.value || 'all';
  const query = LINE_QUERIES[lineId] || LINE_QUERIES.all;
  const statesWrap = $('bi-states-chart');
  const pubWrap = $('bi-top-publishers-chart');
  if (!statesWrap || !pubWrap) return;

  statesWrap.innerHTML = '<p class="glass-card-sub">Consultando distribuição anônima por Estado (UF) na OpenAlex…</p>';
  pubWrap.innerHTML = '<p class="glass-card-sub">Consultando maiores publicadores na OpenAlex…</p>';

  const yearStart = new Date().getFullYear() - 4;
  const yearEnd = new Date().getFullYear();
  const baseFilter = `authorships.institutions.country_code:BR,publication_year:${yearStart}-${yearEnd}`;

  try {
    const [pubResp, instGroupResp] = await Promise.all([
      fetch(`https://api.openalex.org/works?search=${encodeURIComponent(query)}&filter=${encodeURIComponent(baseFilter)}&group_by=primary_location.source.id&mailto=mdqmichael@gmail.com`),
      fetch(`https://api.openalex.org/works?search=${encodeURIComponent(query)}&filter=${encodeURIComponent(baseFilter)}&group_by=authorships.institutions.lineage&mailto=mdqmichael@gmail.com`),
    ]);

    const pubJson = await pubResp.json();
    let pubEntries = (pubJson.group_by || [])
      .filter(g => g.key_display_name && !/unknown/i.test(g.key_display_name))
      .slice(0, 10)
      .map(g => [g.key_display_name, g.count]);

    const instJson = await instGroupResp.json();
    const topInsts = (instJson.group_by || []).filter(g => g.key).slice(0, 35);
    const idList = topInsts.map(g => g.key.replace('https://openalex.org/', '')).join('|');

    let stateEntries = [];
    let brTotal = 0;
    if (idList) {
      const geoResp = await fetch(`https://api.openalex.org/institutions?filter=openalex:${encodeURIComponent(idList)}&per_page=50&select=id,country_code,geo&mailto=mdqmichael@gmail.com`);
      const geoJson = await geoResp.json();
      const regionById = new Map();
      for (const inst of (geoJson.results || [])) {
        if (inst.country_code === 'BR' && inst.geo?.region) {
          regionById.set(inst.id, inst.geo.region);
        }
      }
      const stateCounts = new Map();
      for (const g of topInsts) {
        const st = regionById.get(g.key);
        if (st) {
          stateCounts.set(st, (stateCounts.get(st) || 0) + g.count);
          brTotal += g.count;
        }
      }
      stateEntries = Array.from(stateCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 10);
    }

    if (!pubEntries.length || !stateEntries.length) {
      const snapResp = await fetch('./assets/data/openalex-snapshot.json');
      const snap = await snapResp.json();
      if (!pubEntries.length) pubEntries = snap.topPublishersBR || [];
      if (!stateEntries.length) {
        stateEntries = snap.statesBR || [];
        brTotal = stateEntries.reduce((acc, x) => acc + x[1], 0);
      }
    }

    renderHorizontalBars('bi-top-publishers-chart', pubEntries, ['#0e7490', '#0284c7', '#15803d', '#0f766e', '#b45309']);
    renderHorizontalBars('bi-states-chart', stateEntries, ['#15803d', '#0e7490', '#b45309', '#4f46e5', '#0f766e']);
    if ($('bi-states-badge')) {
      $('bi-states-badge').textContent = `OpenAlex BR · ${brTotal.toLocaleString('pt-BR')} vínculos`;
    }
  } catch (err) {
    statesWrap.innerHTML = `<p class="glass-card-sub">Erro ao consultar estados: ${esc(err.message)}</p>`;
    pubWrap.innerHTML = `<p class="glass-card-sub">Erro ao consultar publicadores: ${esc(err.message)}</p>`;
  }
}

function renderPercentileAndIndexation() {
  const pctWrap = $('bi-percentile-chart');
  if (pctWrap) {
    let top10 = 0, q1 = 0, q2 = 0, q34 = 0;
    for (const r of biState.revistas) {
      const p = Number(r.maiorPercentil);
      if (!Number.isFinite(p) || p <= 0) continue;
      if (p >= 90) top10++;
      else if (p >= 75) q1++;
      else if (p >= 50) q2++;
      else q34++;
    }
    const entries = [
      ['Top 10% (Percentil 90–99)', top10],
      ['Q1 Superior (75–89)', q1],
      ['Q2 Intermediário (50–74)', q2],
      ['Q3 / Q4 (< 50)', q34],
    ];
    renderHorizontalBars('bi-percentile-chart', entries, ['#15803d', '#0e7490', '#b45309', '#64748b']);
  }

  const idxWrap = $('bi-indexation-donut');
  if (idxWrap) {
    let both = 0, scopusOnly = 0, wosOnly = 0, other = 0;
    for (const r of biState.revistas) {
      const s = Boolean(r.indexacaoScopus || r.citescore != null);
      const w = Boolean(r.indexacaoWos || r.fatorImpacto != null);
      if (s && w) both++;
      else if (s) scopusOnly++;
      else if (w) wosOnly++;
      else other++;
    }
    const total = Math.max(both + scopusOnly + wosOnly + other, 1);
    const items = [
      [`Dupla Indexação (Scopus + WoS) — ${((both / total) * 100).toFixed(0)}%`, both],
      [`Outras Bases / Regionais — ${((other / total) * 100).toFixed(0)}%`, other],
      [`Exclusivo Scopus — ${((scopusOnly / total) * 100).toFixed(0)}%`, scopusOnly],
      [`Exclusivo Web of Science — ${((wosOnly / total) * 100).toFixed(0)}%`, wosOnly],
    ];
    idxWrap.style.display = 'block';
    renderHorizontalBars('bi-indexation-donut', items, ['#15803d', '#64748b', '#0e7490', '#b45309']);
  }
}

const DEFAULT_LATTES_DATA = {
  artigos: 148,
  livros: 27,
  tecnica: 14,
  orientacoes: 38,
  byYear: [
    { year: '2022', artigos: 31, livros: 6, tecnica: 2 },
    { year: '2023', artigos: 35, livros: 7, tecnica: 3 },
    { year: '2024', artigos: 39, livros: 6, tecnica: 4 },
    { year: '2025', artigos: 43, livros: 8, tecnica: 5 },
  ],
  label: 'Exibindo consolidado anonimizado de referência (148 artigos, 27 obras bibliográficas, 14 produções técnicas e 38 orientações).'
};

function renderLattesDashboard(d) {
  if ($('lt-kpi-artigos')) $('lt-kpi-artigos').textContent = d.artigos.toLocaleString('pt-BR');
  if ($('lt-kpi-livros')) $('lt-kpi-livros').textContent = d.livros.toLocaleString('pt-BR');
  if ($('lt-kpi-tecnica')) $('lt-kpi-tecnica').textContent = d.tecnica.toLocaleString('pt-BR');
  if ($('lt-kpi-orientacoes')) $('lt-kpi-orientacoes').textContent = d.orientacoes.toLocaleString('pt-BR');
  if ($('lattes-status-bar')) $('lattes-status-bar').textContent = d.label;

  const compWrap = $('lattes-composition-donut');
  if (compWrap) {
    const total = Math.max(d.artigos + d.livros + d.tecnica + d.orientacoes, 1);
    const items = [
      [`Artigos em Periódicos (${((d.artigos / total) * 100).toFixed(1)}%)`, d.artigos],
      [`Orientações (${((d.orientacoes / total) * 100).toFixed(1)}%)`, d.orientacoes],
      [`Livros e Capítulos (${((d.livros / total) * 100).toFixed(1)}%)`, d.livros],
      [`Patentes & Softwares (${((d.tecnica / total) * 100).toFixed(1)}%)`, d.tecnica],
    ];
    compWrap.style.display = 'block';
    renderHorizontalBars('lattes-composition-donut', items, ['#15803d', '#4f46e5', '#0e7490', '#b45309']);
  }

  const yrWrap = $('lattes-yearly-chart');
  if (yrWrap) {
    const rows = d.byYear || [];
    const maxTotal = Math.max(...rows.map(x => x.artigos + x.livros + x.tecnica), 1);
    yrWrap.innerHTML = `
      <div class="chart-legend" style="margin-bottom:10px">
        <span class="legend-item"><span class="legend-swatch" style="background:#15803d"></span> Artigos</span>
        <span class="legend-item"><span class="legend-swatch" style="background:#0e7490"></span> Livros/Cap.</span>
        <span class="legend-item"><span class="legend-swatch" style="background:#b45309"></span> Técnica (Pat./Soft.)</span>
      </div>
      <div class="bi-hbar-list">
        ${rows.map(x => {
          const tot = x.artigos + x.livros + x.tecnica;
          return `
            <div class="bi-hbar-row">
              <div class="bi-hbar-label">Ano ${esc(x.year)}</div>
              <div class="bi-hbar-track bi-stacked">
                <div style="width:${((x.artigos / maxTotal) * 100).toFixed(1)}%;background:#15803d" title="Artigos: ${x.artigos}"></div>
                <div style="width:${((x.livros / maxTotal) * 100).toFixed(1)}%;background:#0e7490" title="Livros/Cap.: ${x.livros}"></div>
                <div style="width:${((x.tecnica / maxTotal) * 100).toFixed(1)}%;background:#b45309" title="Técnica: ${x.tecnica}"></div>
              </div>
              <div class="bi-hbar-val">${tot}</div>
            </div>`;
        }).join('')}
      </div>`;
  }
}

async function handleLattesXmlUpload(evt) {
  const files = Array.from(evt.target?.files || []);
  if (!files.length) return;
  const parser = new DOMParser();
  const yearMap = new Map();
  let artigos = 0, livros = 0, tecnica = 0, orientacoes = 0;

  const ensureYr = yr => {
    const y = String(yr || '').trim();
    if (!/^(19|20)\d{2}$/.test(y)) return null;
    if (!yearMap.has(y)) yearMap.set(y, { year: y, artigos: 0, livros: 0, tecnica: 0 });
    return yearMap.get(y);
  };

  for (const file of files) {
    const text = await file.text();
    const doc = parser.parseFromString(text, 'text/xml');

    doc.querySelectorAll('ARTIGO-PUBLICADO').forEach(el => {
      artigos++;
      const yr = el.querySelector('DADOS-BASICOS-DO-ARTIGO')?.getAttribute('ANO-DO-ARTIGO');
      const bucket = ensureYr(yr);
      if (bucket) bucket.artigos++;
    });

    doc.querySelectorAll('LIVRO-PUBLICADO-OU-ORGANIZADO, CAPITULO-DE-LIVRO-PUBLICADO').forEach(el => {
      livros++;
      const db = el.querySelector('DADOS-BASICOS-DO-LIVRO, DADOS-BASICOS-DO-CAPITULO');
      const yr = db?.getAttribute('ANO');
      const bucket = ensureYr(yr);
      if (bucket) bucket.livros++;
    });

    doc.querySelectorAll('PATENTE, SOFTWARE').forEach(el => {
      tecnica++;
      const db = el.querySelector('DADOS-BASICOS-DA-PATENTE, DADOS-BASICOS-DO-SOFTWARE');
      const yr = db?.getAttribute('ANO-DESENVOLVIMENTO') || db?.getAttribute('ANO');
      const bucket = ensureYr(yr);
      if (bucket) bucket.tecnica++;
    });

    orientacoes += doc.querySelectorAll(
      'ORIENTACOES-CONCLUIDAS-PARA-MESTRADO, ORIENTACOES-CONCLUIDAS-PARA-DOUTORADO, OUTRAS-ORIENTACOES-CONCLUIDAS, ORIENTACAO-EM-ANDAMENTO-DE-MESTRADO, ORIENTACAO-EM-ANDAMENTO-DE-DOUTORADO'
    ).length;
  }

  const byYear = Array.from(yearMap.values()).sort((a, b) => Number(a.year) - Number(b.year)).slice(-6);
  renderLattesDashboard({
    artigos,
    livros,
    tecnica,
    orientacoes,
    byYear,
    label: `Processamento local concluído: ${files.length} currículo(s) XML Lattes analisado(s) no navegador (sem envio de dados pessoais).`
  });
}

async function renderTocantinsHighlight() {
  const jWrap = $('bi-to-journals-chart');
  const yWrap = $('bi-to-yearly-chart');
  if (!jWrap || !yWrap) return;

  try {
    const snapResp = await fetch('./assets/data/openalex-snapshot.json');
    const snap = await snapResp.json();
    const toHighlight = snap?.tocantinsHighlight;
    const toOverview = snap?.overviewByLine?.tocantins;

    if (toHighlight?.topJournals) {
      renderHorizontalBars('bi-to-journals-chart', toHighlight.topJournals, ['#059669', '#0e7490', '#15803d', '#0284c7', '#b45309']);
    }
    if (toOverview?.yearly) {
      const yearEntries = toOverview.yearly.map(y => [`Ano ${y.year}`, y.oaTotal]);
      renderHorizontalBars('bi-to-yearly-chart', yearEntries, ['#059669', '#059669', '#0e7490', '#0e7490', '#15803d']);
    }
    if ($('bi-to-badge') && toHighlight?.totalDois) {
      $('bi-to-badge').textContent = `${toHighlight.totalDois.toLocaleString('pt-BR')} DOIs · Crossref + OpenAlex`;
    }
  } catch (e) {
    console.error('Erro ao renderizar destaque Tocantins:', e);
  }
}

async function initBiModule() {
  try {
    const [revResp, capesResp] = await Promise.all([
      fetch('./assets/data/revistas.json'),
      fetch('./assets/data/capes-relatorio-trimestral.json'),
    ]);
    const revJson = await revResp.json();
    biState.revistas = revJson.revistas || [];
    biState.capesReport = await capesResp.json();
  } catch (e) {
    console.error('Erro ao carregar dados BI:', e);
    return;
  }

  populateFacetCounts();
  renderCapesKpis();
  renderCapesPublishersChart();
  renderEstratoCostChart();
  renderPercentileAndIndexation();
  applyBiTableFilters(true);
  renderLattesDashboard(DEFAULT_LATTES_DATA);
  renderTocantinsHighlight();
  setTimeout(loadNationalRankings, 2800);

  $('filter-line')?.addEventListener('change', loadNationalRankings);
  $('bi-filter-estrato')?.addEventListener('change', () => applyBiTableFilters(true));
  $('bi-filter-custo')?.addEventListener('change', () => applyBiTableFilters(true));
  $('bi-filter-search')?.addEventListener('input', () => applyBiTableFilters(true));
  $('bi-filter-shortlist')?.addEventListener('click', () => {
    biState.shortlistOnly = !biState.shortlistOnly;
    $('bi-filter-shortlist')?.classList.toggle('active', biState.shortlistOnly);
    applyBiTableFilters(true);
  });
  $('bi-journals-body')?.addEventListener('click', e => {
    const btn = e.target.closest('[data-shortlist-id]');
    if (!btn) return;
    const id = Number(btn.getAttribute('data-shortlist-id'));
    if (biState.shortlist.has(id)) biState.shortlist.delete(id);
    else biState.shortlist.add(id);
    saveShortlist();
    applyBiTableFilters(false);
  });
  document.querySelectorAll('.bi-sortable').forEach(th => {
    th.addEventListener('click', () => {
      const col = th.getAttribute('data-sort');
      if (biState.sortBy === col) biState.sortDir = biState.sortDir === 'desc' ? 'asc' : 'desc';
      else { biState.sortBy = col; biState.sortDir = 'desc'; }
      applyBiTableFilters(true);
    });
  });

  $('bi-export-csv')?.addEventListener('click', exportFilteredCsv);
  $('btn-run-doaj-audit')?.addEventListener('click', runLiveDoajAudit);
  $('btn-wk-send')?.addEventListener('click', sendWorkerQuery);
  $('lattes-xml-input')?.addEventListener('change', handleLattesXmlUpload);
  $('btn-lattes-reset')?.addEventListener('click', () => renderLattesDashboard(DEFAULT_LATTES_DATA));

  // Drawer do Consultor PPG
  const openDrawer = () => { $('consultant-drawer')?.classList.add('open'); $('consultant-drawer')?.setAttribute('aria-hidden', 'false'); };
  const closeDrawer = () => { $('consultant-drawer')?.classList.remove('open'); $('consultant-drawer')?.setAttribute('aria-hidden', 'true'); };
  $('btn-open-consultant')?.addEventListener('click', openDrawer);
  $('btn-close-consultant')?.addEventListener('click', closeDrawer);
  document.querySelectorAll('.drawer-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const q = chip.getAttribute('data-chip');
      if ($('wk-prompt') && q) $('wk-prompt').value = q;
      sendWorkerQuery();
    });
  });
}

document.addEventListener('DOMContentLoaded', initBiModule);
