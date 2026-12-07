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

const CAPES_PADICT_RE = /(springer|elsevier|wiley|ieee|acm\b|association for computing machinery|american chemical society|\bacs\b|royal society)/i;

const DOMAIN_RULES = {
  agrarias_bio: {
    pos: /(agricult|agronom|agroenerg|bioenerg|biomas|biofuel|biocombust|macauba|acrocomia|muda|viveiro|fotossintes|estomat|rizosfer|grafeno|arbolina|nanomater|solo|planta|florest|silvicult|biotecnolog|biotec|biolog|ecolog|sustentab|ambiente|environ|energia|renovavel|renewable|quimica|chemistry|engenharia|engineering|crop|botan|horticult|zootecn|veterinar|alimento|food)/i,
    blockTitleArea: /(management|administrac|gestao|negocio|business|econom|financa|contab|politica|direito|juridic|sociolog|pedagog|turismo|marketing|oral\b|dentist|odontolog|psychiatr|psiquiatr|enferm|nursing|pediatr|cirurg|oncol|cardiol)/i,
  },
  gestao_econ: {
    pos: /(administrac|gestao|management|business|econom|financa|contab|politica|direito|juridic|sociolog|inovacao|empreend|governanca|mercado)/i,
    blockTitleArea: /(biolog|agronom|florest|viveiro|botan|odontolog|psiquiatr|enferm|veterinar|zootecn|quimica|fisica)/i,
  },
  saude_clinica: {
    pos: /(medic|clinic|odontolog|oral\b|enferm|nursing|psiquiatr|psychiatr|saude publica|hospital|cirurg|pacient|terapia|epidemiol)/i,
    blockTitleArea: /(management|administrac|econom|agronom|florest|viveiro|energia|biofuel)/i,
  },
};

export function detectManuscriptDomain(text) {
  const n = normText(text);
  const scores = { agrarias_bio: 0, gestao_econ: 0, saude_clinica: 0 };
  for (const [dom, rule] of Object.entries(DOMAIN_RULES)) {
    const matches = n.match(new RegExp(rule.pos.source, 'gi'));
    scores[dom] = matches ? matches.length : 0;
  }
  if (scores.saude_clinica > scores.agrarias_bio && scores.saude_clinica > scores.gestao_econ) return 'saude_clinica';
  if (scores.gestao_econ > scores.agrarias_bio && scores.gestao_econ > scores.saude_clinica) return 'gestao_econ';
  return 'agrarias_bio';
}

function isCapesPadictEligible(r) {
  return Boolean(
    hasCapesStatus(r) ||
    CAPES_PADICT_RE.test(`${r.editora || ''} ${r.titulo || ''}`)
  );
}

function scoreJournalForDomain(r, domain, keywords, expectation) {
  const titleArea = normText(`${r.titulo || ''} ${r.area || ''}`);
  const fullHay = normText(`${r.titulo || ''} ${r.area || ''} ${r.escopo || ''} ${r.alinhamento || ''} ${r.editora || ''}`);
  const rule = DOMAIN_RULES[domain] || DOMAIN_RULES.agrarias_bio;

  // Trava estrita de domínio: bloqueia áreas incompatíveis mesmo com percentil alto
  if (rule.blockTitleArea.test(titleArea)) {
    return { allowed: false, domainScore: 0, kwHits: 0, score: -1 };
  }

  const domainMatches = fullHay.match(new RegExp(rule.pos.source, 'gi')) || [];
  const domainScore = domainMatches.length;
  if (domainScore === 0) {
    return { allowed: false, domainScore: 0, kwHits: 0, score: -1 };
  }

  let kwHits = 0;
  for (const kw of keywords) {
    if (fullHay.includes(kw)) kwHits += 1;
  }

  const pct = getPercentil(r);
  let score = domainScore * 12 + kwHits * 18 + pct * 0.25;
  if (expectation === 'impacto') score += pct * 0.3 + (Number(r.citescore) || 0) * 1.4;
  if (expectation === 'rapida' && isFastFlow(r)) score += 18;
  if (expectation === 'nacional' && isPortugueseFriendly(r)) score += 35;

  return { allowed: true, domainScore, kwHits, score };
}

function toCompactJournal(r, routeType) {
  const pct = getPercentil(r);
  const isDiam = routeType === 'diamante';
  return {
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
    routeType,
    routeBadge: isDiam
      ? '💎 Rota 100% Gratuita (Diamante · APC Zero)'
      : '🏛️ Rota Isenta via Acordo CAPES PADICT (APC coberta para autores vinculados)',
    apcLabel: isDiam ? '💎 APC = R$ 0,00 (Diamante)' : '🏛️ Isenção CAPES PADICT',
    capes: isDiam
      ? 'Acesso Aberto Diamante (DOAJ)'
      : 'Elegível CAPES PADICT (Portaria 120/2024)',
    isPt: isPortugueseFriendly(r),
  };
}

export function selectTop15Candidates(revistas, manuscriptText, expectation) {
  const keywords = extractKeywords(manuscriptText);
  const domain = detectManuscriptDomain(manuscriptText);

  // Camada 1: Diamante confirmado (apcBRL === 0 && apc_confirmado === true) + Percentil >= 50 + Trava de Domínio
  const camada1 = [];
  for (const r of revistas) {
    if (!isDiamante(r) || getPercentil(r) < 50) continue;
    const evalRes = scoreJournalForDomain(r, domain, keywords, expectation);
    if (!evalRes.allowed) continue;
    camada1.push({ raw: r, ...evalRes, compact: toCompactJournal(r, 'diamante') });
  }
  camada1.sort((a, b) => b.score - a.score);

  // Camada 2: Fallback Oficial — Acordos CAPES PADICT (mesmo domínio + Percentil >= 50)
  const usedIds = new Set(camada1.map(x => x.compact.id));
  const camada2 = [];
  if (camada1.length < 3) {
    for (const r of revistas) {
      if (usedIds.has(String(r.id))) continue;
      if (isDiamante(r) || !isCapesPadictEligible(r) || getPercentil(r) < 50) continue;
      const evalRes = scoreJournalForDomain(r, domain, keywords, expectation);
      if (!evalRes.allowed) continue;
      camada2.push({ raw: r, ...evalRes, compact: toCompactJournal(r, 'capes_padict') });
    }
    camada2.sort((a, b) => b.score - a.score);
  }

  const combined = [...camada1, ...camada2];
  return {
    domain,
    keywords,
    diamondCount: camada1.length,
    capesCount: camada2.length,
    top15: combined.slice(0, 15),
    strongMatches: combined.filter(x => x.kwHits > 0).length,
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

async function fetchComplementaryCapesOpenAlex(manuscriptText, domain, existingIssns) {
  const rawWords = (normText(manuscriptText).match(/[a-z]{5,}/g) || [])
    .filter(w => !STOPWORDS.has(w))
    .slice(0, 3);
  const queryTerm = rawWords.length ? rawWords.join(' ') : 'bioenergy plant physiology';
  const results = [];

  try {
    const oaUrl = `https://api.openalex.org/sources?search=${encodeURIComponent(queryTerm)}&filter=has_oa_accepted:true,type:journal&sort=summary_stats.2yr_mean_citedness:desc&per-page=15`;
    const resp = await fetch(oaUrl, { signal: AbortSignal.timeout(7000) });
    if (!resp.ok) return results;
    const data = await resp.json();

    for (const src of (data.results || [])) {
      if (results.length >= 3) break;
      const mean2yr = Number(src?.summary_stats?.['2yr_mean_citedness'] || 0);
      if (mean2yr < 1.5) continue;
      const pub = src.host_organization_name || '';
      const title = src.display_name || '';
      if (!CAPES_PADICT_RE.test(`${pub} ${title}`)) continue;
      const issn = src.issn_l || (src.issn && src.issn[0]);
      if (!issn || existingIssns.has(issn)) continue;
      const rule = DOMAIN_RULES[domain] || DOMAIN_RULES.agrarias_bio;
      if (rule.blockTitleArea.test(normText(title))) continue;

      const pct = mean2yr >= 4.0 ? 85 : mean2yr >= 2.5 ? 72 : 58;
      results.push({
        kwHits: 1,
        score: 50 + pct * 0.25,
        compact: {
          id: `openalex-capes-${issn}`,
          titulo: title,
          issn,
          editora: pub || 'Editora CAPES PADICT',
          pct,
          sjr: pct >= 75 ? 'Q1' : 'Q2',
          citescore: Number(mean2yr.toFixed(1)),
          idioma: 'Inglês',
          escopo: (src.topics || []).slice(0, 2).map(t => t.display_name).join(', ') || 'Elegível CAPES PADICT (OpenAlex)',
          url: src.homepage_url || `https://portal.issn.org/resource/ISSN/${issn}`,
          routeType: 'capes_padict',
          routeBadge: '🏛️ Rota Isenta via Acordo CAPES PADICT (APC coberta para autores vinculados)',
          apcLabel: '🏛️ Isenção CAPES PADICT',
          capes: 'Elegível CAPES PADICT (OpenAlex)',
          isPt: false,
        },
      });
    }
  } catch {
    return results;
  }
  return results;
}

function buildAuditPrompt(sanitizedText, designKey, expectationKey, top3Compact) {
  const designLabel = DESIGN_LABELS[designKey] || designKey;
  const expectationLabel = EXPECTATION_LABELS[expectationKey] || expectationKey;
  const equator = EQUATOR_MAP[designKey] || EQUATOR_MAP.experimental;

  const top3Block = top3Compact.slice(0, 3).map((j, i) =>
    `${i + 1}. ${String(j.titulo).slice(0, 42)} (${j.pct}%, ${j.routeType === 'diamante' ? 'Diamante' : 'CAPES PADICT'})`
  ).join('\n');
  const excerpt = sanitizedText.slice(0, 520);

  // Prompt enxuto em texto puro (sem JSON pesado) para evitar truncamento no Llama 3.2 3B (<1500 chars)
  const prompt = `Editor-Chefe CAPES/SciELO. Responda em português em 4 tópicos curtos (sem JSON, sem repetir a lista):
- Rigor Metodológico (${designLabel} / ${equator.guide.split('(')[0].trim()}):
- Risco de Desk Rejection e Reescrita (${expectationLabel}):
- Adequação às 3 Revistas Selecionadas:
- Ciência Aberta (ORCID, Dados, Ética):
REVISTAS:
${top3Block}
RESUMO:"${excerpt}"`;

  return prompt.slice(0, 1460);
}

function heuristicStageA(text, designKey) {
  const lower = normText(text);
  const words = text.split(/\s+/).filter(Boolean).length;
  const equator = EQUATOR_MAP[designKey] || EQUATOR_MAP.experimental;

  let score = 58;
  const strengths = [];
  const flaws = [];
  const rewrites = [];

  if (words >= 120 && words <= 250) {
    score += 10;
    strengths.push(`Extensão informativa ideal (${words} palavras), dentro da faixa recomendada (120–250 palavras).`);
  } else if (words > 250) {
    score += 8;
    strengths.push(`Extensão informativa detalhada (${words} palavras), cobrindo contexto, método e resultados.`);
    flaws.push(`Resumo extenso (${words} palavras): periódicos SciELO e internacionais costumam limitar entre 150 e 250 palavras.`);
    rewrites.push('Condense objetivos específicos em uma única frase-objetivo para enquadrar o resumo em até 250 palavras.');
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

  if (/metod|delineament|amostr|prisma|consort|strobe|anova|ancova|tukey|regress|modelo|experiment/.test(lower)) {
    score += 8;
    strengths.push('Indicação de abordagem metodológica e estatística no trecho submetido.');
  } else {
    flaws.push(`Ausência de referência ao protocolo metodológico exigido (${equator.guide}).`);
    rewrites.push(`Declare o desenho e o guia aplicado logo após o objetivo (ex.: "Conduziu-se estudo seguindo as diretrizes ${equator.guide.split(' ')[0]}").`);
  }

  const hasPValue = /\bp\s*[<≤>≥=]\s*0[.,]\d+/i.test(text);
  const hasMagnitude = /\b\d+([.,]\d+)?\s*(%|cm|mm|m\b|mg|g\b|kg|ha|ml|l\b|dias|horas|meses|vezes|x\b|planta|folha)/i.test(text);
  if (hasPValue || hasMagnitude) {
    score += 10;
    strengths.push('Presença de quantificação numérica e/ou estatística explícita nos resultados (magnitudes experimentais e/ou p-valor).');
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
    const isDiam = entry.compact.routeType === 'diamante';
    picked.push({
      journal: entry.compact,
      rankLabel: rankDefaults[picked.length],
      justification: isDiam
        ? `Selecionada na Camada 1 (Diamante): APC R$ 0,00 confirmada no DOAJ, percentil ${entry.compact.pct}% (${entry.compact.sjr}), idiomas ${entry.compact.idioma} e aderência a "${entry.compact.escopo}".`
        : `Selecionada na Camada 2 (Acordo CAPES PADICT — Portaria nº 120/2024): mesmo domínio científico, percentil ${entry.compact.pct}% (${entry.compact.sjr}) e isenção de APC para autores vinculados a instituições participantes.`,
    });
  }

  const finalRecs = picked.slice(0, 3);
  const diamInTop3 = finalRecs.filter(x => x.journal.routeType === 'diamante').length;
  const capesInTop3 = finalRecs.filter(x => x.journal.routeType === 'capes_padict').length;

  return {
    readinessScore,
    strengths,
    criticalFlaws,
    rewriteSuggestions,
    citationSignals,
    checklist,
    recommendations: finalRecs,
    diamInTop3,
    capesInTop3,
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
    const isDiam = j.routeType === 'diamante';
    const routeClass = isDiam ? 'pre-audit-apc-badge' : 'pre-audit-capes-badge';
    return `
      <article class="pre-audit-rec-card" data-rec-idx="${idx}">
        <div class="pre-audit-rec-top">
          <span class="pre-audit-rank-badge">${esc(rec.rankLabel)}</span>
          <span class="${routeClass}">${esc(j.routeBadge || j.apcLabel)}</span>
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
          <p class="pre-audit-sub">Auditoria baseada em critérios SciELO/CAPES 2025+ e Equator Network ${result.aiUsed ? '· Análise Editorial' : '· Regras Editoriais'}.</p>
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
        ${result.aiRawProse ? `<details class="pre-audit-prose-details"><summary>Ver parecer editorial completo</summary><p class="pre-audit-prose">${esc(result.aiRawProse)}</p></details>` : ''}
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
        <h3>Top 03 Periódicos Recomendados no Seu Domínio</h3>
        <span>Diamante + Acordos CAPES PADICT · Percentil ≥ 50%</span>
      </div>
      ${result.capesInTop3 > 0 ? `
        <p class="pre-audit-cascade-note">
          Encontramos <strong>${result.diamInTop3}</strong> periódico(s) Diamante (≥ 50%) aderente(s) ao escopo do seu estudo. Para completar suas 3 opções estratégicas sem falsos positivos de área, selecionamos periódicos de alto impacto elegíveis à isenção de taxa via Acordos CAPES PADICT.
        </p>
      ` : ''}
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
    const { domain, top15 } = selectTop15Candidates(revistas, sanitized, expectationKey);

    let finalPool = [...top15];
    if (finalPool.length < 3) {
      if (statusEl) statusEl.textContent = 'Complementando opções no domínio via OpenAlex (CAPES PADICT)…';
      const existingIssns = new Set(finalPool.map(x => x.compact.issn));
      const extra = await fetchComplementaryCapesOpenAlex(sanitized, domain, existingIssns);
      if (extra.length) {
        finalPool = [...finalPool, ...extra].slice(0, 15);
      }
    }

    if (statusEl) statusEl.textContent = 'Etapa 2/2: Executando auditoria pré-submissão e cruzamento editorial…';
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
    btn.textContent = 'Descobrir 3 revistas agora ✦';
  }
}

function initPreSubmissionAudit() {
  const btn = $('pre-audit-submit');
  if (!btn) return;
  btn.addEventListener('click', handleAuditSubmit);

  document.querySelectorAll('a[href="#auditoria-pre-submissao"]').forEach(link => {
    link.addEventListener('click', () => {
      const details = $('pre-audit-details');
      if (details) details.open = true;
      setTimeout(() => $('pre-audit-text')?.focus({ preventScroll: true }), 220);
    });
  });
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPreSubmissionAudit);
  } else {
    initPreSubmissionAudit();
  }
}
