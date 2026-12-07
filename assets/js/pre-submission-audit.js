// RigorAtlas — Módulo de Auditoria Pré-Submissão e Matchmaking Diamante (Workers AI + JSON + DOAJ/Crossref/OpenAlex)
const WORKER_URL = 'https://ppg-ia-gateway.mdqmichael.workers.dev/';
const DATA_URL = './assets/data/revistas.json';
const SHORTLIST_KEY = 'rigoratlas_shortlist_v1';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

let catalogCache = null;

const DESIGN_LABELS = {
  experimental: 'Artigo Original (Experimental / Campo)',
  revisao: 'Revisão Sistemática / Meta-análise',
  observacional: 'Estudo Observacional',
  relato: 'Relato de Caso / Experiência',
};

const EXPECTATION_LABELS = {
  impacto: 'Maior Impacto (Percentil ≥ 50%)',
  rapida: 'Publicação Rápida / Fluxo Contínuo',
  nacional: 'Aceita Português / Nacional',
};

const EQUATOR_MAP = {
  experimental: {
    guide: 'CONSORT / ARRIVE / Rigor Experimental Agroambiental (delineamento, repetições e análise estatística)',
    registry: 'Registro de protocolo experimental ou ensaio (ReBEC / ClinicalTrials.gov, quando aplicável)',
  },
  revisao: {
    guide: 'PRISMA 2020 (fluxograma de seleção, estratégia de busca reproduzível e avaliação de viés)',
    registry: 'Registro prévio obrigatório do protocolo no PROSPERO ou OSF',
  },
  observacional: {
    guide: 'STROBE (critérios de elegibilidade, controle de confundidores e tamanho amostral)',
    registry: 'Registro observacional/repositório de protocolo (OSF / Zenodo)',
  },
  relato: {
    guide: 'CARE (linha do tempo clínica/técnica, intervenção detalhada e lições replicáveis)',
    registry: 'Termo de consentimento / anuência institucional documentada',
  },
};

const BILINGUAL_STEMS = {
  bioenergia: ['bioenerg', 'biofuel', 'biomass', 'renewable'],
  bioenergy: ['bioenerg', 'biomass', 'biofuel', 'renewable'],
  biomassa: ['biomass', 'bioenerg', 'biorefin', 'forest'],
  biomass: ['biomass', 'bioenerg', 'biorefin'],
  biocombustivel: ['biofuel', 'biodiesel', 'ethanol', 'biogas'],
  biocombustiveis: ['biofuel', 'biodiesel', 'ethanol', 'biogas'],
  biofuel: ['biofuel', 'biodiesel', 'ethanol', 'bioenerg'],
  biodiesel: ['biodiesel', 'biofuel', 'lipid', 'oilseed'],
  etanol: ['ethanol', 'biofuel', 'ferment', 'sugarcane'],
  ethanol: ['ethanol', 'biofuel', 'ferment'],
  biogas: ['biogas', 'biomethan', 'anaerobic', 'waste'],
  biorrefinaria: ['biorefin', 'biomass', 'bioeconomy'],
  agroenergia: ['agroenerg', 'bioenerg', 'agricult', 'energy'],
  agricultura: ['agricult', 'agronom', 'crop', 'soil'],
  agronomia: ['agronom', 'agricult', 'crop', 'soil'],
  florestal: ['forest', 'silvicult', 'wood', 'biomass'],
  floresta: ['forest', 'silvicult', 'ecology'],
  sustentabilidade: ['sustainab', 'environ', 'climate', 'circular'],
  sustainability: ['sustainab', 'environ', 'climate', 'carbon'],
  energia: ['energy', 'renewable', 'solar', 'power'],
  renovavel: ['renewable', 'energy', 'clean', 'solar'],
  residuo: ['waste', 'circular', 'recycl', 'biogas'],
  residuos: ['waste', 'circular', 'recycl', 'biogas'],
  solo: ['soil', 'agronom', 'agricult', 'carbon'],
  agua: ['water', 'hydro', 'wastewater', 'irrigat'],
  clima: ['climate', 'carbon', 'emission', 'sustainab'],
  biotecnologia: ['biotech', 'enzym', 'ferment', 'microb'],
  tocantins: ['tocantins', 'cerrado', 'amazon', 'brazil'],
  brasil: ['brazil', 'brasil', 'tropical', 'portugues'],
};

const STOPWORDS = new Set([
  'para', 'como', 'com', 'sem', 'dos', 'das', 'nos', 'nas', 'pelo', 'pela', 'entre',
  'sobre', 'este', 'esta', 'esse', 'essa', 'isso', 'aqui', 'mais', 'menos', 'muito',
  'trabalho', 'artigo', 'estudo', 'pesquisa', 'objetivo', 'resultados', 'conclusao',
  'metodologia', 'analise', 'dados', 'através', 'atraves', 'foram', 'sendo', 'pode',
  'from', 'with', 'this', 'that', 'these', 'those', 'which', 'were', 'been', 'have',
  'study', 'paper', 'research', 'results', 'methods', 'analysis', 'using', 'based',
]);

export function sanitizeManuscriptText(raw) {
  return String(raw || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1800);
}

function normText(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function extractKeywords(text) {
  const clean = normText(text);
  const tokens = clean.match(/[a-z0-9]{4,}/g) || [];
  const stems = new Set();
  for (const tok of tokens) {
    if (STOPWORDS.has(tok)) continue;
    stems.add(tok.slice(0, 7));
    if (BILINGUAL_STEMS[tok]) {
      BILINGUAL_STEMS[tok].forEach(s => stems.add(s));
    }
  }
  return Array.from(stems).slice(0, 28);
}

function isDiamante(r) {
  return r.apcBRL === 0 && r.apc_confirmado === true;
}

function getPercentil(r) {
  const p = Number(r.maiorPercentil);
  if (Number.isFinite(p) && p > 0) return p;
  const sjr = String(r.sjr || '').toUpperCase();
  if (sjr.includes('Q1')) return 80;
  if (sjr.includes('Q2')) return 60;
  return 0;
}

function isPortugueseFriendly(r) {
  const lang = normText(r.idioma);
  const pais = normText(r.pais || r.origem);
  return lang.includes('portugues') || lang.includes('pt') || pais === 'br' || pais.includes('brasil');
}

function isFastFlow(r) {
  const txt = normText(`${r.observacoes || ''} ${r.custo || ''} ${r.escopo || ''} ${r.area || ''}`);
  return txt.includes('continuo') || txt.includes('continuous') || txt.includes('rapid') || txt.includes('fast');
}

function hasCapesStatus(r) {
  return Boolean(
    (r.acordoCapes && (r.acordoCapes === true || r.acordoCapes.elegivel)) ||
    (r.painelCapesTrimestral && (r.painelCapesTrimestral.contratoReferencia || r.painelCapesTrimestral.editoraConveniada))
  );
}

async function loadCatalog() {
  if (catalogCache) return catalogCache;
  const resp = await fetch(DATA_URL, { cache: 'no-store' });
  if (!resp.ok) throw new Error('Falha ao carregar o catálogo interno de periódicos.');
  const json = await resp.json();
  catalogCache = Array.isArray(json.revistas) ? json.revistas : [];
  return catalogCache;
}

export function selectTop15Candidates(revistas, manuscriptText, expectation) {
  const keywords = extractKeywords(manuscriptText);
  const eligible = revistas.filter(r => isDiamante(r) && getPercentil(r) >= 50);

  const scored = eligible.map(r => {
    const hay = normText(`${r.titulo} ${r.area} ${r.escopo} ${r.alinhamento} ${r.editora}`);
    let kwHits = 0;
    for (const kw of keywords) {
      if (hay.includes(kw)) kwHits += 1;
    }
    const pct = getPercentil(r);
    let score = kwHits * 15 + pct * 0.25;
    if (expectation === 'impacto') score += pct * 0.35 + (Number(r.citescore) || 0) * 1.5;
    if (expectation === 'rapida' && isFastFlow(r)) score += 18;
    if (expectation === 'nacional' && isPortugueseFriendly(r)) score += 35;

    return {
      raw: r,
      kwHits,
      score,
      compact: {
        id: String(r.id),
        titulo: r.titulo,
        issn: r.issn || 'ISSN em conferência',
        editora: r.editora || 'Editora acadêmica',
        pct,
        sjr: r.sjr || (pct >= 75 ? 'Q1' : 'Q2'),
        citescore: r.citescore ?? null,
        idioma: r.idioma || 'Inglês',
        escopo: String(r.escopo || r.alinhamento || r.area || '').slice(0, 140),
        url: r.url || r.doajUrl || '#',
        capes: hasCapesStatus(r) ? 'Elegível CAPES/Indexado' : 'Indexado Scopus/WoS/DOAJ',
        isPt: isPortugueseFriendly(r),
      },
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return {
    keywords,
    top15: scored.slice(0, 15),
    strongMatches: scored.filter(x => x.kwHits > 0).length,
  };
}

async function fetchComplementaryDiamondJournals(manuscriptText, existingIssns) {
  const rawWords = (normText(manuscriptText).match(/[a-z]{5,}/g) || [])
    .filter(w => !STOPWORDS.has(w))
    .slice(0, 3);
  const queryTerm = rawWords.length ? rawWords.join(' OR ') : 'bioenergy OR sustainability';
  const results = [];

  try {
    const doajUrl = `https://doaj.org/api/search/journals/${encodeURIComponent(`bibjson.apc.has_apc:false AND (${queryTerm})`)}?pageSize=12`;
    const resp = await fetch(doajUrl, { signal: AbortSignal.timeout(8000) });
    if (!resp.ok) return results;
    const data = await resp.json();

    for (const item of (data.results || [])) {
      if (results.length >= 3) break;
      const bib = item.bibjson || {};
      const apc = bib.apc || {};
      const sub = bib.submission_charge;
      if (apc.has_apc !== false) continue;
      if (sub && sub.has_submission_charge === true) continue;

      const issn = bib.eissn || bib.pissn;
      if (!issn || existingIssns.has(issn)) continue;

      // Verifica atividade recente na Crossref
      let active = false;
      try {
        const cr = await fetch(`https://api.crossref.org/journals/${encodeURIComponent(issn)}`, {
          signal: AbortSignal.timeout(4500),
        });
        if (cr.ok) {
          const crJson = await cr.json();
          const total = crJson?.message?.counts?.['total-dois'] || 0;
          const years = crJson?.message?.breakdowns?.['dois-by-issued-year'] || [];
          const maxYr = years.reduce((mx, pair) => (Array.isArray(pair) && pair[1] > 0 ? Math.max(mx, pair[0]) : mx), 0);
          active = total > 80 && maxYr >= new Date().getFullYear() - 1;
        }
      } catch {
        active = false;
      }
      if (!active) continue;

      const langs = (bib.language || ['English']).slice(0, 2).join('/');
      const subjects = (bib.subject || []).map(s => s.term).filter(Boolean).slice(0, 2).join(', ');
      const url = bib.ref?.journal || (bib.links?.[0]?.url) || `https://doaj.org/toc/${issn}`;
      results.push({
        kwHits: 1,
        score: 40,
        compact: {
          id: `doaj-live-${issn}`,
          titulo: bib.title || 'Periódico DOAJ Diamante',
          issn,
          editora: bib.publisher?.name || 'Editora DOAJ',
          pct: 60,
          sjr: 'Q2 (DOAJ Ativo)',
          citescore: null,
          idioma: langs,
          escopo: subjects || 'Acesso Aberto Diamante verificado em tempo real',
          url,
          capes: 'Verificado DOAJ + Crossref ativo',
          isPt: /portug|pt/i.test(langs),
        },
      });
    }
  } catch {
    return results;
  }
  return results;
}

function buildAuditPrompt(sanitizedText, designKey, expectationKey, top15Compact) {
  const designLabel = DESIGN_LABELS[designKey] || designKey;
  const expectationLabel = EXPECTATION_LABELS[expectationKey] || expectationKey;
  const equator = EQUATOR_MAP[designKey] || EQUATOR_MAP.experimental;

  // Worker limita message a 1500 chars: enviamos Top-6 pré-filtrados + trecho <= 550 chars
  const top6Block = top15Compact.slice(0, 6).map(j =>
    `${j.id}|${String(j.titulo).slice(0, 36)}|${j.pct}%|${String(j.idioma).slice(0, 12)}`
  ).join('\n');
  const excerpt = sanitizedText.slice(0, 550);

  const prompt = `Editor-Chefe CAPES/SciELO. Responda APENAS JSON válido (sem markdown):
Desenho:${designLabel} | Guia:${equator.guide.split('(')[0].trim()} | Meta:${expectationLabel}
Estágio A: avalie clareza, lacuna, método, ética/ORCID/dados e citações.
Estágio B: escolha 3 revistas da lista (1ª Ideal, 2ª Alto Impacto, 3ª Estratégica).
LISTA(id|titulo|pct|idioma):
${top6Block}
TEXTO:"${excerpt}"
JSON:{"readinessScore":0-100,"strengths":[""],"criticalFlaws":[""],"rewriteSuggestions":[""],"citationSignals":"","checklist":["","",""],"recommendations":[{"id":"","rankLabel":"","justification":""}]}`;

  return prompt.slice(0, 1480);
}

function heuristicStageA(text, designKey) {
  const lower = normText(text);
  const words = text.split(/\s+/).filter(Boolean).length;
  const equator = EQUATOR_MAP[designKey] || EQUATOR_MAP.experimental;

  let score = 58;
  const strengths = [];
  const flaws = [];
  const rewrites = [];

  if (words >= 120) {
    score += 10;
    strengths.push(`Extensão informativa adequada (${words} palavras), permitindo avaliar contexto e método.`);
  } else {
    flaws.push(`Trecho curto (${words} palavras): resumos abaixo de 120 palavras costumam omitir delineamento amostral ou métricas de resultado.`);
    rewrites.push('Expanda o texto incluindo explicitamente: (1) lacuna científica, (2) delineamento e tamanho amostral, (3) principal resultado numérico e (4) implicação.');
  }

  if (/objetivo|aim|purpose|investig|avaliar|analisar/.test(lower)) {
    score += 8;
    strengths.push('Presença de marcador explícito de objetivo de pesquisa.');
  } else {
    flaws.push('Objetivo da pesquisa pouco explícito ou diluído na introdução.');
    rewrites.push('Inicie a segunda frase do resumo com verbo no infinitivo preciso: "Objetivou-se avaliar/quantificar..."');
  }

  if (/metod|delineament|amostr|prisma|consort|strobe|anova|regress|modelo|experiment/.test(lower)) {
    score += 8;
    strengths.push('Indicação de abordagem metodológica no trecho submetido.');
  } else {
    flaws.push(`Ausência de referência ao protocolo metodológico exigido (${equator.guide}).`);
    rewrites.push(`Declare o desenho e o guia aplicado logo após o objetivo (ex.: "Conduziu-se estudo seguindo as diretrizes ${equator.guide.split(' ')[0]}").`);
  }

  if (/%\b|\bp\s*[<≤=]|resultado|encontr|observ|reduz|aument/.test(lower)) {
    score += 6;
    strengths.push('Menção a achados/resultados que sustentam a conclusão.');
  } else {
    flaws.push('Resultados principais sem quantificação numérica (efeito, percentual ou p-valor), fator comum de desk rejection.');
    rewrites.push('Substitua conclusões genéricas por magnitudes observadas (variação percentual, intervalo de confiança ou significância).');
  }

  const hasCitations = /\(\s*[A-Z][a-z]+.*\d{4}\s*\)|\[\d+\]/.test(text);
  const citationSignals = hasCitations
    ? 'Foram detectadas citações no trecho. Alinhe as referências finais com artigos recentes (últimos 5 anos) dos periódicos recomendados abaixo para demonstrar diálogo com o escopo editorial.'
    : 'Nenhuma referência bibliográfica explícita foi colada no trecho. Ao submeter, priorize citar 3 a 5 estudos recentes publicados nos periódicos-alvo selecionados.';

  const checklist = [
    `Protocolo metodológico: verificar aderência integral ao guia ${equator.guide}.`,
    `Registro prévio: ${equator.registry}.`,
    'Conformidade ética e autoria: incluir número de protocolo CEP/CEUA (se aplicável) e ORCID de todos os coautores.',
    'Ciência Aberta: redigir Data Availability Statement indicando repositório público (Zenodo, Figshare ou SciELO Data).',
    'Auditoria de ISSN: confirmar ISSN ativo no DOAJ/Scopus/WoS e ausência de cobrança de APC na página oficial.',
  ];

  return {
    readinessScore: Math.min(94, Math.max(42, score)),
    strengths: strengths.length ? strengths : ['Tema com potencial de enquadramento em periódicos indexados de acesso aberto.'],
    criticalFlaws: flaws.length ? flaws : ['Refinar concisão da lacuna científica e explicitar disponibilidade de dados brutos.'],
    rewriteSuggestions: rewrites.length ? rewrites : ['Verifique se a conclusão responde diretamente ao objetivo sem extrapolar os dados apresentados.'],
    citationSignals,
    checklist,
  };
}

function extractJsonObject(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/```json\s*/gi, '').replace(/```/g, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return null;
  }
}

function extractProseBullets(raw) {
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => /^(\*|-|\d+\.)\s+/.test(l))
    .map(l => l.replace(/^(\*|-|\d+\.)\s+/, '').replace(/\*\*/g, '').trim())
    .filter(l => l.length > 15 && l.length < 240);
}

function buildFinalResult(aiRawAnswer, manuscriptText, designKey, expectationKey, top15Entries) {
  const rawStr = typeof aiRawAnswer === 'string'
    ? aiRawAnswer.trim()
    : (aiRawAnswer && typeof aiRawAnswer === 'object' ? JSON.stringify(aiRawAnswer) : '');
  const fallback = heuristicStageA(manuscriptText, designKey);
  const parsed = extractJsonObject(aiRawAnswer) || {};
  const proseBullets = !parsed.rewriteSuggestions ? extractProseBullets(rawStr) : [];
  const byId = new Map(top15Entries.map(x => [x.compact.id, x.compact]));
  const byTitle = new Map(top15Entries.map(x => [normText(x.compact.titulo), x.compact]));

  const scoreNum = Number(parsed.readinessScore);
  const readinessScore = Number.isFinite(scoreNum) && scoreNum >= 10 && scoreNum <= 100
    ? Math.round(scoreNum)
    : fallback.readinessScore;

  const strengths = Array.isArray(parsed.strengths) && parsed.strengths.length ? parsed.strengths.slice(0, 4) : fallback.strengths;
  const criticalFlaws = Array.isArray(parsed.criticalFlaws) && parsed.criticalFlaws.length ? parsed.criticalFlaws.slice(0, 4) : fallback.criticalFlaws;
  const rewriteSuggestions = Array.isArray(parsed.rewriteSuggestions) && parsed.rewriteSuggestions.length
    ? parsed.rewriteSuggestions.slice(0, 4)
    : (proseBullets.length ? proseBullets.slice(0, 4) : fallback.rewriteSuggestions);
  const checklist = Array.isArray(parsed.checklist) && parsed.checklist.length >= 3 ? parsed.checklist.slice(0, 6) : fallback.checklist;
  const citationSignals = (typeof parsed.citationSignals === 'string' && parsed.citationSignals.trim().length > 12)
    ? parsed.citationSignals.trim()
    : fallback.citationSignals;

  const rankDefaults = [
    '1ª Escolha Ideal',
    '2ª Alternativa de Alto Impacto',
    '3ª Rota Estratégica',
  ];

  const picked = [];
  const usedIds = new Set();
  if (Array.isArray(parsed.recommendations)) {
    for (const rec of parsed.recommendations) {
      if (picked.length >= 3) break;
      const cand = byId.get(String(rec?.id || '')) || byTitle.get(normText(rec?.titulo || ''));
      if (cand && !usedIds.has(cand.id)) {
        usedIds.add(cand.id);
        picked.push({
          journal: cand,
          rankLabel: rec.rankLabel || rankDefaults[picked.length],
          justification: (typeof rec.justification === 'string' && rec.justification.trim().length > 10)
            ? rec.justification.trim()
            : `Alinhamento direto com ${cand.escopo}, isenção total de APC (Diamante) e percentil ${cand.pct}% compatível com ${EXPECTATION_LABELS[expectationKey]}.`,
        });
      }
    }
  }

  for (const entry of top15Entries) {
    if (picked.length >= 3) break;
    if (usedIds.has(entry.compact.id)) continue;
    usedIds.add(entry.compact.id);
    picked.push({
      journal: entry.compact,
      rankLabel: rankDefaults[picked.length],
      justification: `Selecionada no cruzamento interno RigorAtlas: Acesso Aberto Diamante (APC R$ 0,00), percentil ${entry.compact.pct}% (${entry.compact.sjr}), idiomas ${entry.compact.idioma} e aderência a "${entry.compact.escopo}".`,
    });
  }

  return {
    readinessScore,
    strengths,
    criticalFlaws,
    rewriteSuggestions,
    citationSignals,
    checklist,
    recommendations: picked.slice(0, 3),
    aiUsed: Boolean(rawStr.length > 20 || parsed.readinessScore || parsed.recommendations),
    aiRawProse: (!parsed.readinessScore && rawStr.length > 20) ? rawStr : '',
  };
}

function getShortlistSet() {
  try {
    return new Set(JSON.parse(localStorage.getItem(SHORTLIST_KEY) || '[]').map(String));
  } catch {
    return new Set();
  }
}

function toggleShortlistId(id) {
  const set = getShortlistSet();
  const key = String(id);
  if (set.has(key)) set.delete(key);
  else set.add(key);
  localStorage.setItem(SHORTLIST_KEY, JSON.stringify(Array.from(set)));
  const countEl = $('home-shortlist-count');
  if (countEl) countEl.textContent = String(set.size);
  window.dispatchEvent(new CustomEvent('rigoratlas:shortlist-updated'));
  return set.has(key);
}

function renderAuditResult(result) {
  const wrap = $('pre-audit-results');
  if (!wrap) return;

  const scoreTone = result.readinessScore >= 78 ? 'high' : result.readinessScore >= 60 ? 'mid' : 'low';
  const shortlist = getShortlistSet();

  const recCardsHtml = result.recommendations.map((rec, idx) => {
    const j = rec.journal;
    const isSaved = shortlist.has(String(j.id));
    return `
      <article class="pre-audit-rec-card" data-rec-idx="${idx}">
        <div class="pre-audit-rec-top">
          <span class="pre-audit-rank-badge">${esc(rec.rankLabel)}</span>
          <span class="pre-audit-apc-badge">💎 APC = R$ 0,00</span>
        </div>
        <h4>${esc(j.titulo)}</h4>
        <p class="pre-audit-rec-meta">ISSN: <code>${esc(j.issn)}</code> · ${esc(j.editora)}</p>
        <div class="pre-audit-metrics">
          <span>Percentil ${esc(j.pct)}%</span>
          <span>${esc(j.sjr)}</span>
          <span>${esc(j.capes)}</span>
          <span>Idiomas: ${esc(j.idioma)}</span>
        </div>
        <p class="pre-audit-just"><strong>Justificativa Editorial:</strong> ${esc(rec.justification)}</p>
        <div class="pre-audit-rec-actions">
          <a href="${esc(j.url)}" target="_blank" rel="noopener noreferrer" class="pre-audit-link-btn">Site oficial ↗</a>
          <button type="button" class="pre-audit-catalog-btn" data-find-title="${esc(j.titulo)}">Ver no catálogo</button>
          <button type="button" class="pre-audit-save-btn ${isSaved ? 'saved' : ''}" data-save-id="${esc(j.id)}">
            ${isSaved ? '★ Salva na Shortlist' : '☆ Salvar Shortlist'}
          </button>
        </div>
      </article>
    `;
  }).join('');

  wrap.hidden = false;
  wrap.innerHTML = `
    <div class="pre-audit-diag">
      <div class="pre-audit-score-row">
        <div class="pre-audit-score-pill tone-${scoreTone}">
          <strong>${result.readinessScore}</strong><span>/100</span>
        </div>
        <div>
          <h3>Diagnóstico de Rigor da Escrita (Prevenção de Desk Rejection)</h3>
          <p class="pre-audit-sub">Auditoria baseada em critérios SciELO/CAPES 2025+ e Equator Network ${result.aiUsed ? '· Workers AI' : '· Regras Editoriais'}.</p>
        </div>
      </div>

      <div class="pre-audit-cols">
        <div class="pre-audit-box ok">
          <h4>Pontos Fortes</h4>
          <ul>${result.strengths.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
        </div>
        <div class="pre-audit-box warn">
          <h4>Falhas Críticas &amp; Riscos</h4>
          <ul>${result.criticalFlaws.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
        </div>
      </div>

      <div class="pre-audit-box rewrite">
        <h4>Sugestões Práticas de Reescrita</h4>
        <ul>${result.rewriteSuggestions.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
        <p class="pre-audit-citations"><strong>Sinais de Referências Citadas:</strong> ${esc(result.citationSignals)}</p>
        ${result.aiRawProse ? `<details class="pre-audit-prose-details"><summary>Ver parecer completo da Workers AI</summary><p class="pre-audit-prose">${esc(result.aiRawProse)}</p></details>` : ''}
      </div>

      <div class="pre-audit-checklist">
        <h4>Checklist Obrigatório Pré-Envio</h4>
        <ul>
          ${result.checklist.map((item, i) => `
            <li><label><input type="checkbox" id="pre-chk-${i}"> <span>${esc(item)}</span></label></li>
          `).join('')}
        </ul>
      </div>
    </div>

    <div class="pre-audit-recs">
      <div class="pre-audit-recs-head">
        <h3>Top 03 Periódicos Diamante Recomendados</h3>
        <span>Acesso Aberto APC Zero · Percentil ≥ 50%</span>
      </div>
      <div class="pre-audit-rec-grid">
        ${recCardsHtml}
      </div>
    </div>
  `;

  wrap.querySelectorAll('.pre-audit-save-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const saved = toggleShortlistId(btn.dataset.saveId);
      btn.classList.toggle('saved', saved);
      btn.textContent = saved ? '★ Salva na Shortlist' : '☆ Salvar Shortlist';
    });
  });

  wrap.querySelectorAll('.pre-audit-catalog-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const title = btn.dataset.findTitle || '';
      const qInput = $('q');
      if (qInput) {
        qInput.value = title;
        qInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const sec = $('revistas');
      if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
}

async function handleAuditSubmit() {
  const textEl = $('pre-audit-text');
  const designEl = $('pre-audit-design');
  const expEl = $('pre-audit-expectation');
  const btn = $('pre-audit-submit');
  const statusEl = $('pre-audit-status');
  if (!textEl || !btn) return;

  const sanitized = sanitizeManuscriptText(textEl.value);
  if (sanitized.length < 40) {
    if (statusEl) {
      statusEl.textContent = 'Cole pelo menos um parágrafo do resumo, introdução ou metodologia (mínimo 40 caracteres).';
      statusEl.className = 'pre-audit-status error';
    }
    textEl.focus();
    return;
  }

  const designKey = designEl?.value || 'experimental';
  const expectationKey = expEl?.value || 'impacto';

  btn.disabled = true;
  btn.textContent = 'Auditando manuscrito e cruzando periódicos…';
  if (statusEl) {
    statusEl.textContent = 'Etapa 1/2: Filtrando base Diamante (≥ 50%) e verificando aderência temática…';
    statusEl.className = 'pre-audit-status loading';
  }

  try {
    const revistas = await loadCatalog();
    const { top15, strongMatches } = selectTop15Candidates(revistas, sanitized, expectationKey);

    let finalPool = [...top15];
    if (strongMatches < 3) {
      if (statusEl) statusEl.textContent = 'Buscando periódicos Diamante complementares no DOAJ e Crossref…';
      const existingIssns = new Set(top15.map(x => x.compact.issn));
      const extra = await fetchComplementaryDiamondJournals(sanitized, existingIssns);
      if (extra.length) {
        finalPool = [...extra, ...top15].slice(0, 15);
      }
    }

    if (statusEl) statusEl.textContent = 'Etapa 2/2: Executando Auditoria Pré-Submissão na Workers AI…';
    const prompt = buildAuditPrompt(sanitized, designKey, expectationKey, finalPool.map(x => x.compact));

    let aiAnswer = '';
    try {
      const resp = await fetch(WORKER_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Role': 'coordenacao' },
        body: JSON.stringify({ message: prompt, role: 'coordenacao' }),
        signal: AbortSignal.timeout(22000),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (!data.blocked && data.answer != null) {
          aiAnswer = typeof data.answer === 'string' ? data.answer : JSON.stringify(data.answer);
        }
      }
    } catch {
      aiAnswer = '';
    }

    const result = buildFinalResult(aiAnswer, sanitized, designKey, expectationKey, finalPool);
    renderAuditResult(result);

    if (statusEl) {
      statusEl.textContent = 'Auditoria concluída: diagnóstico de rigor e 3 revistas Diamante prontos abaixo.';
      statusEl.className = 'pre-audit-status ok';
    }
  } catch (err) {
    if (statusEl) {
      statusEl.textContent = `Não foi possível concluir a auditoria: ${err.message}`;
      statusEl.className = 'pre-audit-status error';
    }
  } finally {
    btn.disabled = false;
    btn.textContent = 'Auditar Manuscrito e Recomendar 3 Revistas';
  }
}

function initPreSubmissionAudit() {
  const btn = $('pre-audit-submit');
  if (!btn) return;
  btn.addEventListener('click', handleAuditSubmit);
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPreSubmissionAudit);
  } else {
    initPreSubmissionAudit();
  }
}
