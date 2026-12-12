// RigorAtlas — Matchmaking Duplo (Diamante vs CAPES PADICT/Pagos) & Auditoria Pré-Submissão
import { handleDownloadAuditPdf, handleShareAuditWhatsApp } from './audit-export.js?v=20261207s';

const WORKER_URL = 'https://ppg-ia-gateway.mdqmichael.workers.dev/';
const DATA_URL = './assets/data/revistas.json';
const SHORTLIST_KEY = 'rigoratlas_shortlist_v1';
const CHECKLIST_STORAGE_KEY = 'rigoratlas_pre_checklist_v1';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

let catalogCache = null;
let lastRenderedResult = null;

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
  macauba: ['acrocomia', 'oilseed', 'biofuel', 'biomass', 'agricult'],
  grafeno: ['nanomater', 'carbon', 'biotech', 'plant'],
  fotossintese: ['plant', 'physiol', 'crop', 'botan', 'agricult'],
  mudas: ['forest', 'agricult', 'agronom', 'crop', 'plant'],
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

const CAPES_PADICT_RE = /(springer|elsevier|wiley|ieee|acm\b|association for computing machinery|american chemical society|\bacs\b|royal society)/i;

const DOMAIN_RULES = {
  fitotecnia_fisiologia: {
    label: 'Ciências Agrárias, Fitotecnia & Fisiologia Vegetal',
    pos: /(agricult|agronom|fitotecn|muda|viveiro|fotossintes|estomat|rizosfer|macauba|acrocomia|solo|soil|planta|plant|florest|silvicult|cultivar|germinac|semente|irrigac|adubac|horticult|botan|crop|nanomater|grafeno|arbolina|agroecolog|agropecuar|biolog|biotecnolog)/i,
    blockTitleArea: /(management|administrac|gestao|negocio|business|econom|financa|contab|politica|direito|juridic|sociolog|pedagog|turismo|marketing|oral\b|dentist|odontolog|psychiatr|psiquiatr|enferm|nursing|pediatr|cirurg|oncol|cardiol|mechatronic|vehicular|electrical power|power electronics|photovoltaic|solar cell|wind turbine|power grid|combustion|thermodynamic|applied energy|renewable energy|clean energy|ienergy|next energy|energy material|computer|software|telecom)/i,
    riskTitleRe: /(mechatronic|vehicular|electrical power|applied energy|renewable energy|clean energy|ienergy|next energy|energy material|solar energy|agricultural engineering|industrial microbiology)/i,
  },
  energia_engenharia: {
    label: 'Engenharia de Energia, Biocombustíveis & Biorrefinaria',
    pos: /(biodiesel|transesterific|pirolise|gaseific|biogas|biometan|etanol|biofuel|biorefin|bioenerg|renewable|energia|energy|solar|photovoltaic|wind|power|turbine|reactor|combustion|thermodynamic|fuel|catalis|process|chemical engineering)/i,
    blockTitleArea: /(management|administrac|gestao|negocio|business|econom|financa|contab|politica|direito|juridic|sociolog|pedagog|turismo|marketing|oral\b|dentist|odontolog|psychiatr|psiquiatr|enferm|nursing|pediatr|cirurg|oncol|cardiol)/i,
    riskTitleRe: /(viveiro|horticult|entomol|fitopatol|zootecn|veterinar)/i,
  },
  biotecnologia_alimentos: {
    label: 'Biotecnologia, Microbiologia & Ciência de Alimentos',
    pos: /(biotecnolog|biotech|microbiolog|enzim|ferment|levedura|bacter|fung|alimento|food|nutric|agroindust|bioquim|bioprocess|lwt|dairy)/i,
    blockTitleArea: /(management|administrac|gestao|negocio|business|econom|financa|contab|politica|direito|juridic|sociolog|pedagog|turismo|marketing|oral\b|dentist|odontolog|psychiatr|psiquiatr|mechatronic|vehicular|electrical power)/i,
    riskTitleRe: /(solar|photovoltaic|wind|vehicular|mechatronic)/i,
  },
  gestao_econ: {
    label: 'Administração, Economia & Políticas Públicas',
    pos: /(administrac|gestao|management|business|econom|financa|contab|politica|direito|juridic|sociolog|inovacao|empreend|governanca|mercado)/i,
    blockTitleArea: /(biolog|agronom|florest|viveiro|botan|odontolog|psiquiatr|enferm|veterinar|zootecn|quimica|fisica|mechatronic)/i,
    riskTitleRe: /(engineering|energy|agricult|biotech)/i,
  },
  saude_clinica: {
    label: 'Ciências da Saúde & Clínica',
    pos: /(medic|clinic|odontolog|oral\b|enferm|nursing|psiquiatr|psychiatr|saude publica|hospital|cirurg|pacient|terapia|epidemiol)/i,
    blockTitleArea: /(management|administrac|econom|agronom|florest|viveiro|energia|biofuel|mechatronic)/i,
    riskTitleRe: /(agricult|forest|energy)/i,
  },
};

export function sanitizeManuscriptText(raw) {
  return String(raw || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 2200);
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
  return !r.quarentenaComercial && r.apcBRL === 0 && r.apc_confirmado === true;
}

function hasDiamanteQuality(r) {
  if (getPercentil(r) >= 50) return true;
  const act = r.evidenciasMetricas?.atividade;
  return Boolean(act && ((Number(act.openAlexMean2yr) || 0) >= 2.0 || (Number(act.openAlexHIndex) || 0) >= 25));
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

function isCapesPadictEligible(r) {
  return Boolean(hasCapesStatus(r) || CAPES_PADICT_RE.test(`${r.editora || ''} ${r.titulo || ''}`));
}

export function detectManuscriptDomain(text) {
  const n = normText(text);
  const fitoHits = (n.match(/(muda|viveiro|fotossintes|estomat|rizosfer|macauba|acrocomia|fitotecn|agronom|cultivar|germinac|semente|adubac|silvicult|florest|folha|planta)/gi) || []).length;
  const engHits = (n.match(/(transesterific|pirolise|gaseific|biodigestor|reator|turbina|photovoltaic|kilowatt|kwh|combustao|engine|vehicular|electrical power|process simulation)/gi) || []).length;
  const bioHits = (n.match(/(fermentac|enzim|levedura|microbiolog|bacter|fung|in vitro|alimento|food|lacteo)/gi) || []).length;
  const gestHits = (n.match(new RegExp(DOMAIN_RULES.gestao_econ.pos.source, 'gi')) || []).length;
  const saudeHits = (n.match(new RegExp(DOMAIN_RULES.saude_clinica.pos.source, 'gi')) || []).length;

  if (saudeHits >= 3 && saudeHits > fitoHits) return 'saude_clinica';
  if (gestHits >= 3 && gestHits > fitoHits && fitoHits === 0) return 'gestao_econ';
  if (fitoHits >= 2 && fitoHits >= engHits) return 'fitotecnia_fisiologia';
  if (engHits > fitoHits && engHits >= 2) return 'energia_engenharia';
  if (bioHits >= 2 && fitoHits === 0) return 'biotecnologia_alimentos';
  if (fitoHits > 0) return 'fitotecnia_fisiologia';
  if (engHits > 0) return 'energia_engenharia';
  return 'fitotecnia_fisiologia';
}

function scoreJournalForDomain(r, domain, keywords, expectation) {
  const titleArea = normText(`${r.titulo || ''} ${r.area || ''}`);
  const fullHay = normText(`${r.titulo || ''} ${r.area || ''} ${r.escopo || ''} ${r.alinhamento || ''} ${r.editora || ''}`);
  const rule = DOMAIN_RULES[domain] || DOMAIN_RULES.fitotecnia_fisiologia;

  if (rule.blockTitleArea.test(titleArea)) {
    return { allowed: false, domainScore: 0, kwHits: 0, score: -1, adherencePct: 0 };
  }

  const domainMatches = fullHay.match(new RegExp(rule.pos.source, 'gi')) || [];
  const domainScore = domainMatches.length;
  if (domainScore === 0) {
    return { allowed: false, domainScore: 0, kwHits: 0, score: -1, adherencePct: 0 };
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

  const adherencePct = Math.min(98, Math.max(66, Math.round(62 + Math.min(6, kwHits) * 4 + pct * 0.14)));
  return { allowed: true, domainScore, kwHits, score, adherencePct };
}

function toCompactJournal(r, routeType, adherencePct = 82) {
  const pct = getPercentil(r);
  const isDiam = routeType === 'diamante';
  const isPadict = routeType === 'capes_padict';

  let financialBadge = '💳 APC Pago';
  if (isDiam) financialBadge = '💎 APC Zero';
  else if (isPadict) financialBadge = '🏛️ Isento CAPES PADICT';

  return {
    id: String(r.id),
    titulo: r.titulo,
    issn: r.issn || 'ISSN em conferência',
    editora: r.editora || 'Editora acadêmica',
    pct: pct || '—',
    pctNum: pct,
    sjr: r.sjr || (pct >= 75 ? 'Q1' : pct >= 50 ? 'Q2' : 'Q3'),
    citescore: r.citescore ?? null,
    idioma: r.idioma || 'Inglês',
    escopo: String(r.escopo || r.alinhamento || r.area || '').slice(0, 150),
    url: r.url || r.doajUrl || '#',
    apcOriginal: r.apcOriginal || '',
    routeType,
    financialBadge,
    adherencePct,
    capes: isDiam
      ? 'Acesso Aberto Diamante (DOAJ)'
      : isPadict
        ? 'CAPES PADICT (Portaria 120/2024)'
        : (r.apcOriginal ? `APC: ${r.apcOriginal}` : 'Gold OA (Com APC)'),
    isPt: isPortugueseFriendly(r),
  };
}

async function loadCatalog() {
  if (catalogCache) return catalogCache;
  const resp = await fetch(DATA_URL, { cache: 'no-store' });
  if (!resp.ok) throw new Error('Falha ao carregar o catálogo interno de periódicos.');
  const json = await resp.json();
  catalogCache = Array.isArray(json.revistas) ? json.revistas : [];
  return catalogCache;
}

function buildRejectionRiskWarnings(revistas, domain, keywords) {
  const rule = DOMAIN_RULES[domain] || DOMAIN_RULES.fitotecnia_fisiologia;
  const risks = [];
  const seen = new Set();

  for (const r of revistas) {
    if (risks.length >= 4) break;
    const title = String(r.titulo || '');
    const tNorm = normText(title);
    if (seen.has(tNorm)) continue;

    // Identifica revistas que compartilham alguma palavra-chave mas apresentam alto risco de recusa por subdominio
    const hay = normText(`${title} ${r.area || ''} ${r.escopo || ''}`);
    const hasKwOverlap = keywords.some(k => hay.includes(k));
    if (!hasKwOverlap && !rule.riskTitleRe?.test(tNorm)) continue;

    if (/mechatronic|vehicular|electrical power/i.test(tNorm)) {
      seen.add(tNorm);
      risks.push({
        titulo: title,
        issn: r.issn || '-',
        riskLevel: 'Risco Muito Alto (~95%)',
        reason: 'Foco em mecatrônica, potência elétrica e engenharia veicular; coincide apenas pela palavra "energy/power", gerando rejeição imediata fora de escopo.',
      });
    } else if (domain === 'fitotecnia_fisiologia' && /(applied energy|renewable energy|clean energy|ienergy|next energy)/i.test(tNorm)) {
      seen.add(tNorm);
      risks.push({
        titulo: title,
        issn: r.issn || '-',
        riskLevel: 'Risco Alto (85%-95%)',
        reason: 'Periódico de engenharia de sistemas energéticos e conversão em escala; ensaios de viveiro/fisiologia vegetal sem conversão em combustível costumam sofrer desk rejection.',
      });
    } else if (domain === 'fitotecnia_fisiologia' && /research in agricultural engineering/i.test(tNorm)) {
      seen.add(tNorm);
      risks.push({
        titulo: title,
        issn: r.issn || '-',
        riskLevel: 'Risco Moderado-Alto (50%-60%)',
        reason: 'Foco em mecanização, hidráulica e engenharia rural; estudos puramente fisiológicos sem componente de engenharia ou instrumentação podem ser barrados.',
      });
    }
  }
  return risks;
}

function buildOtherTenRelated(revistas, domain, keywords, excludeIds) {
  const rule = DOMAIN_RULES[domain] || DOMAIN_RULES.fitotecnia_fisiologia;
  const broadAgroBio = /(agricult|agronom|agroenerg|bioenerg|biomas|biofuel|florest|forest|plant|solo|soil|biotecn|biotech|biolog|ecolog|sustentab|ambient|environ|crop|botan)/i;
  const hardBlock = /(management|administrac|gestao|econom|direito|psiquiatr|psychiatr|odontolog|oral\b|enferm|nursing|mechatronic|vehicular|electrical power)/i;

  const pool = [];
  for (const r of revistas) {
    const idStr = String(r.id);
    if (excludeIds.has(idStr)) continue;
    const titleArea = normText(`${r.titulo || ''} ${r.area || ''}`);
    const fullHay = normText(`${titleArea} ${r.escopo || ''} ${r.alinhamento || ''}`);
    if (hardBlock.test(titleArea) || rule.blockTitleArea.test(titleArea)) continue;
    if (!broadAgroBio.test(fullHay)) continue;

    let kwHits = 0;
    for (const kw of keywords) {
      if (fullHay.includes(kw)) kwHits += 1;
    }
    const pct = getPercentil(r);
    const isDiam = isDiamante(r);
    const isPadict = isCapesPadictEligible(r);

    let riskNote = 'Risco Moderado: conferir escopo detalhado e limite de palavras nas diretrizes.';
    if (isDiam && pct >= 50) riskNote = 'Risco Baixo-Moderado: gratuita (Diamante) com bom impacto internacional.';
    else if (isDiam) riskNote = 'Risco Baixo de escopo: gratuita nacional/regional (percentil < 50%).';
    else if (isPadict) riskNote = 'Risco Moderado: exige confirmar cota/vínculo institucional CAPES PADICT.';
    else if (r.apcOriginal) riskNote = `Risco Financeiro/Escopo: cobra APC (${r.apcOriginal}); avaliar custo-benefício.`;

    const costLabel = isDiam ? 'Gratuita (R$ 0,00)' : isPadict ? 'Isenta CAPES PADICT' : (r.apcOriginal ? `APC: ${r.apcOriginal}` : 'Consultar taxas');
    const score = (isDiam ? 30 : 0) + (isPadict ? 15 : 0) + kwHits * 10 + pct * 0.2;

    pool.push({
      score,
      titulo: r.titulo,
      issn: r.issn || '-',
      pct: pct || '-',
      sjr: r.sjr || (pct >= 75 ? 'Q1' : pct >= 50 ? 'Q2' : 'Q3'),
      idioma: r.idioma || 'Inglês',
      costLabel,
      riskNote,
      url: r.url || r.doajUrl || '#',
    });
  }

  pool.sort((a, b) => b.score - a.score);
  return pool.slice(0, 10);
}

export function buildDualTrackCandidates(revistas, manuscriptText, expectation, financeKey = 'todas_sem_taxa') {
  const keywords = extractKeywords(manuscriptText);
  const domain = detectManuscriptDomain(manuscriptText);

  const diamondMatches = [];
  const impactMatches = [];

  for (const r of revistas) {
    const evalRes = scoreJournalForDomain(r, domain, keywords, expectation);
    if (!evalRes.allowed) continue;

    if (isDiamante(r)) {
      if (!hasDiamanteQuality(r)) continue;
      const pctBoost = getPercentil(r) >= 50 ? 40 : 15;
      diamondMatches.push({
        raw: r,
        ...evalRes,
        score: evalRes.score + pctBoost,
        compact: toCompactJournal(r, 'diamante', evalRes.adherencePct),
      });
    } else if (getPercentil(r) >= 50) {
      const routeType = isCapesPadictEligible(r) ? 'capes_padict' : 'paid_apc';
      if (financeKey === 'capes' && routeType !== 'capes_padict') continue;
      const padictBoost = routeType === 'capes_padict' ? 22 : 0;
      impactMatches.push({
        raw: r,
        ...evalRes,
        score: evalRes.score + padictBoost,
        compact: toCompactJournal(r, routeType, evalRes.adherencePct),
      });
    }
  }

  diamondMatches.sort((a, b) => b.score - a.score);
  impactMatches.sort((a, b) => b.score - a.score);

  const diamondTop3 = diamondMatches.slice(0, 3);
  const diamondRadar = diamondMatches.slice(3, 15);
  const impactTop3 = impactMatches.slice(0, 3);

  let topVerdict = diamondTop3[0] || impactTop3[0];
  if (financeKey === 'capes' && impactTop3[0]) {
    topVerdict = impactTop3[0];
  } else if (financeKey !== 'diamante' && diamondTop3[0] && diamondTop3[0].compact.pctNum < 50 && impactTop3[0] && impactTop3[0].compact.pctNum >= 75) {
    topVerdict = impactTop3[0];
  }

  const excludeIds = new Set([...diamondTop3, ...impactTop3].map(x => String(x.compact.id)));
  const rejectionRisks = buildRejectionRiskWarnings(revistas, domain, keywords);
  const otherTenRelated = buildOtherTenRelated(revistas, domain, keywords, excludeIds);

  return {
    domain,
    domainLabel: DOMAIN_RULES[domain]?.label || 'Ciências Agrárias & Bioenergia',
    keywords,
    topVerdict,
    diamondTop3,
    diamondRadar,
    impactTop3,
    rejectionRisks,
    otherTenRelated,
    totalDiamondFound: diamondMatches.length,
  };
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
        adherencePct: 84,
        compact: {
          id: `openalex-capes-${issn}`,
          titulo: title,
          issn,
          editora: pub || 'Editora CAPES PADICT',
          pct,
          pctNum: pct,
          sjr: pct >= 75 ? 'Q1' : 'Q2',
          citescore: Number(mean2yr.toFixed(1)),
          idioma: 'Inglês',
          escopo: (src.topics || []).slice(0, 2).map(t => t.display_name).join(', ') || 'Elegível CAPES PADICT (OpenAlex)',
          url: src.homepage_url || `https://portal.issn.org/resource/ISSN/${issn}`,
          apcOriginal: '',
          routeType: 'capes_padict',
          financialBadge: '🏛️ Isento CAPES PADICT',
          adherencePct: 84,
          capes: 'CAPES PADICT (OpenAlex)',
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
    `${i + 1}. ${String(j.titulo).slice(0, 42)} (${j.pct}%, ${j.financialBadge})`
  ).join('\n');
  const excerpt = sanitizedText.slice(0, 500);

  const prompt = `Editor-Chefe CAPES/SciELO. Responda em português em 4 tópicos curtos (sem JSON):
- Rigor Metodológico (${designLabel} / ${equator.guide.split('(')[0].trim()}):
- Risco de Desk Rejection e Reescrita (${expectationLabel}):
- Adequação às Revistas Selecionadas:
- Ciência Aberta (ORCID, Dados, Ética):
REVISTAS:
${top3Block}
RESUMO:"${excerpt}"`;

  return prompt.slice(0, 1460);
}

function buildCondensedVersion(text) {
  const clean = text.replace(/^RESUMO\s*/i, '').trim();
  const sentences = clean.split(/(?<=[.!?])\s+/).filter(Boolean);
  if (sentences.length <= 3) return clean;
  const kept = [];
  let count = 0;
  for (const s of sentences) {
    const w = s.split(/\s+/).length;
    if (count + w <= 220 || kept.length < 3) {
      kept.push(s);
      count += w;
    }
  }
  return kept.join(' ');
}

function heuristicStageA(text, designKey, topVerdictJournal) {
  const lower = normText(text);
  const words = text.split(/\s+/).filter(Boolean).length;
  const equator = EQUATOR_MAP[designKey] || EQUATOR_MAP.experimental;
  const refJournalName = topVerdictJournal?.titulo || 'periódicos SciELO/Scopus';

  let score = 58;
  const strengths = [];
  const flaws = [];
  const rewrites = [];

  if (words >= 120 && words <= 250) {
    score += 10;
    strengths.push(`Extensão ideal (${words} palavras) para o padrão de submissão de ${refJournalName} (150–250 palavras).`);
  } else if (words > 250) {
    score += 8;
    strengths.push(`Extensão detalhada (${words} palavras), cobrindo contexto, método e resultados.`);
    flaws.push(`Resumo extenso (${words} palavras) frente ao limite típico de ${refJournalName} (até 250 palavras).`);
    rewrites.push('Condense objetivos específicos em uma única frase-objetivo para enquadrar o resumo em até 250 palavras sem perder métricas.');
  } else {
    flaws.push(`Trecho curto (${words} palavras): resumos abaixo de 120 palavras costumam omitir delineamento ou métricas.`);
    rewrites.push('Expanda o texto incluindo: (1) lacuna científica, (2) delineamento e n amostral, (3) principal resultado numérico e (4) conclusão.');
  }

  if (/objetivo|aim|purpose|investig|avaliar|analisar/.test(lower)) {
    score += 8;
    strengths.push('Presença de marcador explícito de objetivo de pesquisa.');
  } else {
    flaws.push('Objetivo da pesquisa pouco explícito ou diluído.');
    rewrites.push('Inicie a declaração de objetivo com verbo preciso no infinitivo: "Objetivou-se avaliar/quantificar..."');
  }

  if (/metod|delineament|amostr|prisma|consort|strobe|anova|ancova|tukey|regress|modelo|experiment/.test(lower)) {
    score += 8;
    strengths.push('Indicação clara de delineamento experimental e análise estatística.');
  } else {
    flaws.push(`Ausência de referência ao protocolo metodológico exigido (${equator.guide}).`);
    rewrites.push(`Declare o desenho e o guia aplicado (${equator.guide.split(' ')[0]}).`);
  }

  const hasPValue = /\bp\s*[<≤>≥=]\s*0[.,]\d+/i.test(text);
  const hasMagnitude = /\b\d+([.,]\d+)?\s*(%|cm|mm|m\b|mg|g\b|kg|ha|ml|l\b|dias|horas|meses|vezes|x\b|planta|folha)/i.test(text);
  if (hasPValue || hasMagnitude) {
    score += 10;
    strengths.push('Quantificação numérica e estatística explícita nos resultados (magnitudes experimentais e/ou p-valor).');
  } else {
    flaws.push('Resultados principais sem quantificação numérica, fator comum de desk rejection.');
    rewrites.push('Substitua conclusões genéricas por magnitudes observadas (variação percentual, intervalo de confiança ou p-valor).');
  }

  const hasCitations = /\(\s*[A-Z][a-z]+.*\d{4}\s*\)|\[\d+\]/.test(text);
  const citationSignals = hasCitations
    ? `Foram detectadas citações no trecho. Alinhe as referências finais com estudos recentes de ${refJournalName}.`
    : `Ao preparar o manuscrito completo para ${refJournalName}, cite 3 a 5 artigos recentes do próprio periódico para demonstrar diálogo com o escopo.`;

  const checklist = [
    `Protocolo metodológico (${equator.guide.split('(')[0].trim()}): verificar aderência integral aos itens obrigatórios.`,
    `Registro prévio: ${equator.registry}.`,
    'Conformidade ética e autoria: protocolo CEP/CEUA (se aplicável) e ORCID de todos os coautores.',
    'Ciência Aberta: redigir Data Availability Statement indicando repositório público (Zenodo, Figshare ou SciELO Data).',
    'Auditoria de ISSN: confirmar ISSN ativo no DOAJ/Scopus/WoS e regras de APC na página oficial.',
  ];

  return {
    readinessScore: Math.min(94, Math.max(45, score)),
    strengths,
    criticalFlaws: flaws.length ? flaws : ['Refinar concisão da lacuna científica e explicitar disponibilidade de dados brutos.'],
    rewriteSuggestions: rewrites.length ? rewrites : ['Verifique se a conclusão responde diretamente ao objetivo sem extrapolar os dados.'],
    condensedText: words > 250 ? buildCondensedVersion(text) : '',
    citationSignals,
    checklist,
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

function getChecklistState() {
  try {
    return JSON.parse(localStorage.getItem(CHECKLIST_STORAGE_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

function saveChecklistState(state) {
  localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(state));
}

function renderTrackCard(entry, rankLabel) {
  const j = entry.compact;
  const shortlist = getShortlistSet();
  const isSaved = shortlist.has(String(j.id));
  const badgeClass = j.routeType === 'diamante'
    ? 'pre-audit-apc-badge'
    : j.routeType === 'capes_padict'
      ? 'pre-audit-capes-badge'
      : 'pre-audit-paid-badge';

  return `
    <article class="pre-audit-rec-card">
      <div class="pre-audit-rec-top">
        <span class="pre-audit-rank-badge">${esc(rankLabel)} · ${j.adherencePct}% aderência</span>
        <span class="${badgeClass}">${esc(j.financialBadge)}</span>
      </div>
      <h4>${esc(j.titulo)}</h4>
      <p class="pre-audit-rec-meta">ISSN: <code>${esc(j.issn)}</code> · ${esc(j.editora)}</p>
      <div class="pre-audit-metrics">
        <span>Percentil ${esc(j.pct)}${typeof j.pct === 'number' ? '%' : ''}</span>
        <span>${esc(j.sjr)}</span>
        <span>${esc(j.capes)}</span>
        <span>${esc(j.idioma)}</span>
      </div>
      <p class="pre-audit-just">${esc(j.escopo || 'Escopo compatível com o domínio científico do manuscrito.')}</p>
      <div class="pre-audit-rec-actions">
        <a href="${esc(j.url)}" target="_blank" rel="noopener noreferrer" class="pre-audit-link-btn">Site Oficial ↗</a>
        <button type="button" class="pre-audit-catalog-btn" data-find-title="${esc(j.titulo)}">Ver no Catálogo</button>
        <button type="button" class="pre-audit-save-btn ${isSaved ? 'saved' : ''}" data-save-id="${esc(j.id)}">
          ${isSaved ? '★ Salva' : '☆ Shortlist'}
        </button>
      </div>
    </article>
  `;
}

function exportMarkdownReport(result) {
  const lines = [
    '# Relatório de Revistas Recomendadas — RigorAtlas',
    '',
    `- **Score de Prontidão:** ${result.stageA.readinessScore}/100`,
    `- **1ª Escolha Ideal:** ${result.topVerdict?.compact.titulo || '—'} (ISSN: ${result.topVerdict?.compact.issn || '—'}) · ${result.topVerdict?.compact.financialBadge || ''}`,
    '',
    '## Rota Diamante (APC Zero)',
    ...result.diamondTop3.map((e, i) => `${i + 1}. **${e.compact.titulo}** (${e.compact.issn}) — ${e.compact.pct}% · ${e.compact.idioma}`),
    '',
    '## Rota Alto Impacto (Pagos & CAPES PADICT)',
    ...result.impactTop3.map((e, i) => `${i + 1}. **${e.compact.titulo}** (${e.compact.issn}) — ${e.compact.pct}% · ${e.compact.financialBadge}`),
    '',
    '## Pontos Fortes',
    ...result.stageA.strengths.map(s => `- ${s}`),
    '',
    '## Riscos Críticos de Desk Rejection',
    ...result.stageA.criticalFlaws.map(s => `- ${s}`),
    '',
    '## Plano de Reescrita',
    ...result.stageA.rewriteSuggestions.map(s => `- ${s}`),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'parecer-rigoratlas.md';
  a.click();
  URL.revokeObjectURL(a.href);
}

function renderAuditResult(result) {
  const wrap = $('pre-audit-results');
  if (!wrap) return;
  lastRenderedResult = result;

  const v = result.topVerdict?.compact;
  const shortlist = getShortlistSet();
  const isVerdictSaved = v ? shortlist.has(String(v.id)) : false;
  const chkState = getChecklistState();
  const scoreTone = result.stageA.readinessScore >= 78 ? 'high' : result.stageA.readinessScore >= 60 ? 'mid' : 'low';

  const diamCountLabel = result.diamondTop3.length === 3
    ? '3 de 3 encontrados'
    : `${result.diamondTop3.length} encontrado(s) no escopo exato`;

  const impactCountLabel = result.impactTop3.length
    ? `${result.impactTop3.length} de 3 encontrados`
    : 'Nenhuma opção adicional';

  const radarRows = result.diamondRadar.map(e => {
    const j = e.compact;
    return `
      <tr>
        <td><strong>${esc(j.titulo)}</strong></td>
        <td><code>${esc(j.issn)}</code></td>
        <td>${esc(j.pct)}${typeof j.pct === 'number' ? '%' : ''}</td>
        <td>${esc(j.idioma)}</td>
        <td><a href="${esc(j.url)}" target="_blank" rel="noopener noreferrer">Acessar ↗</a></td>
      </tr>
    `;
  }).join('');

  const checkedCount = result.stageA.checklist.filter((_, i) => chkState[`chk_${i}`]).length;
  const chkPct = Math.round((checkedCount / result.stageA.checklist.length) * 100);

function shareActionBarHTML(pos) {
  return `
    <div class="pre-audit-share-bar pre-audit-share-bar--${pos}" role="group" aria-label="Exportar e compartilhar parecer">
      <button type="button" class="pre-audit-pdf-btn">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zm1 7V3.5L18.5 7H15zm-3 8.5L8.5 14H11v-3h2v3h2.5L12 17.5z"/></svg>
        <span>Baixar Parecer Completo (.PDF)</span>
      </button>
      <button type="button" class="pre-audit-wa-btn">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.04 2a9.9 9.9 0 0 0-8.44 15.1L2 22l5.05-1.56A9.92 9.92 0 1 0 12.04 2zm5.77 14.07c-.24.68-1.42 1.3-1.95 1.38-.52.08-1.18.11-1.91-.12-.44-.14-1-.33-1.73-.64-3.05-1.32-5.04-4.41-5.19-4.61-.15-.2-1.24-1.65-1.24-3.15s.78-2.23 1.06-2.54c.28-.3.61-.38.81-.38h.59c.19 0 .44-.07.69.53.25.61.87 2.1.94 2.25.08.15.13.33.03.53-.1.2-.15.33-.3.5-.15.18-.32.4-.46.53-.15.15-.31.32-.13.62.18.3.8 1.32 1.72 2.14 1.18 1.05 2.18 1.38 2.48 1.53.3.15.48.13.66-.08.18-.2.76-.88.96-1.18.2-.3.4-.25.68-.15.28.1 1.77.83 2.07.98.3.15.5.23.58.35.08.13.08.73-.16 1.41z"/></svg>
        <span>Enviar Cópia no WhatsApp</span>
      </button>
    </div>
  `;
}

  wrap.hidden = false;
  wrap.innerHTML = `
    ${shareActionBarHTML('top')}
    ${v ? `
      <section class="pre-audit-verdict-hero" aria-label="Veredito Principal">
        <div class="pre-audit-verdict-head">
          <span class="pre-audit-verdict-kicker">🏆 VEREDITO PRINCIPAL · 1ª ESCOLHA IDEAL PARA PUBLICAÇÃO</span>
          <span class="pre-audit-adherence-pill">${v.adherencePct}% de Aderência</span>
        </div>
        <div class="pre-audit-verdict-main">
          <div>
            <h3>${esc(v.titulo)}</h3>
            <p class="pre-audit-rec-meta">ISSN: <code>${esc(v.issn)}</code> · ${esc(v.editora)}</p>
            <div class="pre-audit-metrics">
              <span>${esc(v.financialBadge)}</span>
              <span>${esc(v.sjr)} · Percentil ${esc(v.pct)}${typeof v.pct === 'number' ? '%' : ''}</span>
              <span>${esc(v.capes)}</span>
              <span>${esc(v.idioma)}</span>
            </div>
            <p class="pre-audit-just"><strong>Justificativa do Match:</strong> Radicais detectados no texto (<code>${esc((result.keywords || []).slice(0, 6).join(', ') || 'escopo geral')}</code>) alinhados ao domínio <em>${esc(result.domainLabel)}</em>, rigor bibliométrico (${esc(v.sjr)}) e viabilidade financeira (${esc(v.financialBadge)}).</p>
          </div>
          <div class="pre-audit-verdict-actions">
            <a href="ficha-revista.html?id=${encodeURIComponent(v.id)}" class="pre-audit-submit-btn" style="text-decoration:none;text-align:center">Ficha Completa ↗</a>
            <a href="${esc(result.topVerdict?.raw?.urlInstrucoes || v.url)}" target="_blank" rel="noopener noreferrer" class="pre-audit-catalog-btn" style="text-decoration:none;text-align:center">Instruções / Site Oficial ↗</a>
            <button type="button" class="pre-audit-save-btn ${isVerdictSaved ? 'saved' : ''}" data-save-id="${esc(v.id)}">
              ${isVerdictSaved ? '★ Salva na Shortlist' : '☆ Salvar na Shortlist'}
            </button>
          </div>
        </div>
      </section>
    ` : ''}

    <section class="pre-audit-dual-track" aria-label="Trilha Dupla de Recomendação">
      <div class="pre-audit-track-col">
        <div class="pre-audit-track-head diam">
          <h4>💎 Rota Diamante (100% Gratuita · APC Zero)</h4>
          <span>${esc(diamCountLabel)}</span>
        </div>
        <div class="pre-audit-rec-grid">
          ${result.diamondTop3.length
            ? result.diamondTop3.map((e, i) => renderTrackCard(e, `${i + 1}ª Diamante`)).join('')
            : '<p class="pre-audit-empty-track">Nenhum periódico Diamante exato encontrado nesta área; veja a rota CAPES PADICT ao lado.</p>'}
        </div>
      </div>

      <div class="pre-audit-track-col">
        <div class="pre-audit-track-head impact">
          <h4>🚀 Rota Alto Impacto (Pagos &amp; CAPES PADICT)</h4>
          <span>${esc(impactCountLabel)}</span>
        </div>
        <div class="pre-audit-rec-grid">
          ${result.impactTop3.length
            ? result.impactTop3.map((e, i) => renderTrackCard(e, `${i + 1}ª Alto Impacto`)).join('')
            : '<p class="pre-audit-empty-track">Nenhum periódico adicional encontrado neste recorte.</p>'}
        </div>
      </div>
    </section>

    ${result.diamondRadar.length ? `
      <details class="pre-audit-radar">
        <summary>+ Ver outros periódicos Diamante relacionados (Lista Rápida · ${result.diamondRadar.length})</summary>
        <div class="pre-audit-radar-table-wrap">
          <table class="pre-audit-radar-table">
            <thead><tr><th>Revista</th><th>ISSN</th><th>Percentil</th><th>Idioma</th><th>Link</th></tr></thead>
            <tbody>${radarRows}</tbody>
          </table>
        </div>
      </details>
    ` : ''}

    ${result.rejectionRisks?.length ? `
      <section class="pre-audit-risk-section" aria-label="Revistas com Alto Risco de Recusa">
        <h4>⚠️ Revistas Que Podem Recusar Este Manuscrito (Riscos a Avaliar)</h4>
        <ul>
          ${result.rejectionRisks.map(rk => `
            <li><strong>${esc(rk.titulo)}</strong> (ISSN <code>${esc(rk.issn)}</code> · <em>${esc(rk.riskLevel)}</em>): ${esc(rk.reason)}</li>
          `).join('')}
        </ul>
      </section>
    ` : ''}

    ${result.otherTenRelated?.length ? `
      <details class="pre-audit-top10-extra">
        <summary>+ Ver 10 Outras Revistas Próximas ao Tema (Alternativas com Riscos a Analisar)</summary>
        <p class="pre-audit-top10-note">Opções adicionais próximas à sua área para ampliar sua estratégia de submissão, com indicação de custo e risco editorial.</p>
        <div class="pre-audit-radar-table-wrap">
          <table class="pre-audit-radar-table">
            <thead><tr><th>Revista &amp; ISSN</th><th>Percentil</th><th>Custo / Rota</th><th>Risco / Observação</th><th>Link</th></tr></thead>
            <tbody>
              ${result.otherTenRelated.map(o => `
                <tr>
                  <td><strong>${esc(o.titulo)}</strong><br><small><code>${esc(o.issn)}</code></small></td>
                  <td>${esc(o.pct)}${typeof o.pct === 'number' ? '%' : ''} · ${esc(o.sjr)}</td>
                  <td>${esc(o.costLabel)}</td>
                  <td>${esc(o.riskNote)}</td>
                  <td><a href="${esc(o.url)}" target="_blank" rel="noopener noreferrer">Abrir ↗</a></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </details>
    ` : ''}

    <details class="pre-audit-disclosure">
      <summary>+ Adequação do Artigo (EQUATOR/PRISMA) &amp; Checklist de Submissão (${result.stageA.readinessScore}/100)</summary>
    <section class="pre-audit-diag" aria-label="Análise do Resumo e Adequação" style="margin-top:12px">
      <div class="pre-audit-score-row">
        <div class="pre-audit-score-pill tone-${scoreTone}">
          <strong>${result.stageA.readinessScore}</strong><span>/100</span>
        </div>
        <div>
          <h3>Análise do Resumo &amp; Dicas para Evitar Recusa</h3>
          <p class="pre-audit-sub">Critérios SciELO/CAPES 2025+ e Equator Network ${result.aiUsed ? '· Análise Editorial' : '· Regras Editoriais'}.</p>
        </div>
      </div>

      <div class="pre-audit-cols">
        <div class="pre-audit-box ok">
          <h4>Pontos Fortes Comprovados</h4>
          <ul>${result.stageA.strengths.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
        </div>
        <div class="pre-audit-box warn">
          <h4>Riscos Críticos de Desk Rejection</h4>
          <ul>${result.stageA.criticalFlaws.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
        </div>
      </div>

      <div class="pre-audit-box rewrite">
        <div class="pre-audit-rewrite-head">
          <h4>Plano de Ação &amp; Reescrita Pronta</h4>
          <div class="pre-audit-rewrite-btns">
            <button type="button" id="pre-audit-copy-rewrite" class="pre-audit-mini-btn">Copiar Sugestão</button>
            ${result.stageA.condensedText ? '<button type="button" id="pre-audit-toggle-condensed" class="pre-audit-mini-btn">Comparar Versão Enxuta</button>' : ''}
          </div>
        </div>
        <ul>${result.stageA.rewriteSuggestions.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
        ${result.stageA.condensedText ? `
          <div id="pre-audit-condensed-box" class="pre-audit-condensed-box" hidden>
            <strong>Sugestão Enxuta (&le; 220 palavras):</strong>
            <p>${esc(result.stageA.condensedText)}</p>
          </div>
        ` : ''}
        <p class="pre-audit-citations"><strong>Sinais de Referências:</strong> ${esc(result.stageA.citationSignals)}</p>
        ${result.aiRawProse ? `<details class="pre-audit-prose-details"><summary>Ver parecer editorial completo</summary><p class="pre-audit-prose">${esc(result.aiRawProse)}</p></details>` : ''}
      </div>

      <div class="pre-audit-checklist">
        <div class="pre-audit-chk-head">
          <h4>Checklist Interativo Pré-Envio</h4>
          <span id="pre-audit-chk-progress-txt">${checkedCount}/${result.stageA.checklist.length} concluídos (${chkPct}%)</span>
        </div>
        <div class="pre-audit-chk-bar"><div id="pre-audit-chk-fill" style="width:${chkPct}%"></div></div>
        <ul>
          ${result.stageA.checklist.map((item, i) => `
            <li>
              <label>
                <input type="checkbox" class="pre-audit-chk-input" data-chk-idx="${i}" ${chkState[`chk_${i}`] ? 'checked' : ''}>
                <span>${esc(item)}</span>
              </label>
            </li>
          `).join('')}
        </ul>
      </div>

      <div class="pre-audit-retention-bar">
        ${shareActionBarHTML('footer')}
        <a href="checklist.html" class="pre-audit-link-btn" style="text-decoration:none">Checklist Completo (32 itens) ↗</a>
        <button type="button" id="pre-audit-compare-go" class="pre-audit-link-btn">⚖ Comparar Revistas Selecionadas</button>
        <button type="button" id="pre-audit-reset-btn" class="pre-audit-link-btn">↻ Testar Novo Resumo</button>
      </div>
    </section>
    </details>
  `;

  wrap.querySelectorAll('.pre-audit-save-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const saved = toggleShortlistId(btn.dataset.saveId);
      btn.classList.toggle('saved', saved);
      btn.textContent = saved ? '★ Salva' : '☆ Shortlist';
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
      $('revistas')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  $('pre-audit-copy-rewrite')?.addEventListener('click', async e => {
    const txt = result.stageA.condensedText || result.stageA.rewriteSuggestions.join('\n');
    try {
      await navigator.clipboard.writeText(txt);
      e.target.textContent = '✓ Copiado!';
      setTimeout(() => { e.target.textContent = 'Copiar Sugestão'; }, 1800);
    } catch {
      e.target.textContent = 'Selecione manualmente';
    }
  });

  $('pre-audit-toggle-condensed')?.addEventListener('click', () => {
    const box = $('pre-audit-condensed-box');
    if (box) box.hidden = !box.hidden;
  });

  wrap.querySelectorAll('.pre-audit-chk-input').forEach(inp => {
    inp.addEventListener('change', () => {
      const st = getChecklistState();
      st[`chk_${inp.dataset.chkIdx}`] = inp.checked;
      saveChecklistState(st);
      const total = result.stageA.checklist.length;
      const done = Array.from(wrap.querySelectorAll('.pre-audit-chk-input')).filter(x => x.checked).length;
      const pct = Math.round((done / total) * 100);
      if ($('pre-audit-chk-progress-txt')) $('pre-audit-chk-progress-txt').textContent = `${done}/${total} concluídos (${pct}%)`;
      if ($('pre-audit-chk-fill')) $('pre-audit-chk-fill').style.width = `${pct}%`;
    });
  });

  wrap.querySelectorAll('.pre-audit-pdf-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!lastRenderedResult) return;
      handleDownloadAuditPdf(lastRenderedResult, {
        ...lastRenderedResult.exportMeta,
        checklistState: getChecklistState(),
      }, btn);
    });
  });

  wrap.querySelectorAll('.pre-audit-wa-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!lastRenderedResult) return;
      handleShareAuditWhatsApp(lastRenderedResult, {
        ...lastRenderedResult.exportMeta,
        checklistState: getChecklistState(),
      }, btn);
    });
  });

  $('pre-audit-export-md')?.addEventListener('click', () => {
    if (lastRenderedResult) exportMarkdownReport(lastRenderedResult);
  });

  $('pre-audit-compare-go')?.addEventListener('click', () => {
    $('comparar')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  $('pre-audit-reset-btn')?.addEventListener('click', () => {
    const textEl = $('pre-audit-text');
    if (textEl) {
      textEl.value = '';
      textEl.dispatchEvent(new Event('input'));
      textEl.focus();
    }
    wrap.hidden = true;
    if ($('pre-audit-status')) $('pre-audit-status').textContent = '';
    $('auditoria-pre-submissao')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
  const financeKey = $('pre-audit-finance')?.value || 'todas_sem_taxa';
  const expectationKey = expEl?.value || 'impacto';

  btn.disabled = true;
  btn.textContent = 'Analisando manuscrito e trilhas…';
  if (statusEl) {
    statusEl.textContent = 'Etapa 1/2: Cruzando domínio científico (Diamante + CAPES PADICT)…';
    statusEl.className = 'pre-audit-status loading';
  }

  try {
    const revistas = await loadCatalog();
    const dual = buildDualTrackCandidates(revistas, sanitized, expectationKey, financeKey);

    if (dual.impactTop3.length < 3) {
      const existingIssns = new Set([...dual.diamondTop3, ...dual.impactTop3].map(x => x.compact.issn));
      const extra = await fetchComplementaryCapesOpenAlex(sanitized, dual.domain, existingIssns);
      if (extra.length) {
        dual.impactTop3 = [...dual.impactTop3, ...extra].slice(0, 3);
      }
    }

    if (statusEl) statusEl.textContent = 'Etapa 2/2: Gerando auditoria editorial e prevenção de desk rejection…';
    const top3ForPrompt = [
      dual.topVerdict?.compact,
      dual.diamondTop3[0]?.compact,
      dual.impactTop3[0]?.compact,
    ].filter(Boolean);
    const prompt = buildAuditPrompt(sanitized, designKey, expectationKey, top3ForPrompt);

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

    const stageA = heuristicStageA(sanitized, designKey, dual.topVerdict?.compact);
    const result = {
      ...dual,
      stageA,
      exportMeta: {
        submittedText: sanitized,
        designLabel: DESIGN_LABELS[designKey] || designKey,
        expectationLabel: EXPECTATION_LABELS[expectationKey] || expectationKey,
      },
      aiUsed: Boolean(aiAnswer.trim().length > 20),
      aiRawProse: aiAnswer.trim().length > 20 ? aiAnswer.trim() : '',
    };

    renderAuditResult(result);
    $('pre-audit-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

    if (statusEl) {
      statusEl.textContent = 'Auditoria concluída: Veredito Principal, Trilha Dupla e Checklist prontos abaixo.';
      statusEl.className = 'pre-audit-status ok';
    }
  } catch (err) {
    if (statusEl) {
      statusEl.textContent = `Não foi possível concluir a auditoria: ${err.message}`;
      statusEl.className = 'pre-audit-status error';
    }
  } finally {
    btn.disabled = false;
    btn.textContent = 'Encontrar Melhores Revistas';
  }
}

function updateWordMeter() {
  const textEl = $('pre-audit-text');
  const countEl = $('pre-audit-word-count');
  const fillEl = $('pre-audit-quality-fill');
  const labelEl = $('pre-audit-quality-label');
  if (!textEl || !countEl || !fillEl || !labelEl) return;

  const words = textEl.value.trim() ? textEl.value.trim().split(/\s+/).length : 0;
  countEl.textContent = `${words} palavra${words === 1 ? '' : 's'}`;

  let pct = 0;
  let cls = 'empty';
  let msg = 'Cole seu resumo para iniciar';
  if (words > 0 && words < 80) {
    pct = 30; cls = 'short'; msg = 'Contexto curto — adicione método e resultados';
  } else if (words >= 80 && words < 150) {
    pct = 65; cls = 'good'; msg = 'Bom contexto — pronto para busca';
  } else if (words >= 150 && words <= 250) {
    pct = 100; cls = 'ideal'; msg = 'Extensão ideal (150–250 palavras)';
  } else if (words > 250) {
    pct = 88; cls = 'long'; msg = 'Extenso (> 250 palavras — geraremos versão enxuta)';
  }

  fillEl.style.width = `${pct}%`;
  fillEl.className = `pre-audit-quality-fill state-${cls}`;
  labelEl.textContent = msg;

  const stemsEl = $('pre-audit-stems-meter');
  if (stemsEl) {
    const stems = extractKeywords(textEl.value).slice(0, 8);
    stemsEl.textContent = '';
    const lead = document.createElement('span');
    lead.textContent = `${stems.length} ${stems.length === 1 ? 'radical temático detectado' : 'radicais temáticos detectados'}${stems.length ? ':' : ''}`;
    stemsEl.appendChild(lead);
    for (const s of stems) {
      const chip = document.createElement('span');
      chip.className = 'pre-audit-stem-chip';
      chip.textContent = s;
      stemsEl.appendChild(chip);
    }
  }
}

function initSegmentedControls() {
  document.querySelectorAll('.pre-audit-seg-group').forEach(group => {
    const targetId = group.dataset.targetSelect;
    const select = $(targetId);
    group.querySelectorAll('.pre-audit-seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        group.querySelectorAll('.pre-audit-seg-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        if (select) select.value = btn.dataset.value;
      });
    });
  });
}

function initPreSubmissionAudit() {
  const btn = $('pre-audit-submit');
  if (!btn) return;
  btn.addEventListener('click', handleAuditSubmit);
  const textEl = $('pre-audit-text');
  textEl?.addEventListener('input', updateWordMeter);
  textEl?.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      handleAuditSubmit();
    }
  });
  $('pre-audit-example-btn')?.addEventListener('click', () => {
    if (!textEl) return;
    textEl.value = 'Avaliação da produção de etanol de segunda geração e biogás a partir da biomassa residual de mandioca e macaúba em biorrefinaria integrada. O delineamento experimental em blocos ao acaso avaliou diferentes concentrações enzimáticas, rendimento fermentativo (p < 0,05) e balanço energético sustentável para agroenergia renovável.';
    updateWordMeter();
    handleAuditSubmit();
  });
  updateWordMeter();
  initSegmentedControls();

  loadCatalog().then(revistas => {
    const statsEl = $('hero-live-stats');
    if (!statsEl || !Array.isArray(revistas)) return;
    const total = revistas.length;
    const diam = revistas.filter(isDiamante).length;
    const capes = revistas.filter(r => r.acordoCapes === true).length;
    const scopus = revistas.filter(r => r.indexacaoScopus === true).length;
    const wos = revistas.filter(r => r.indexacaoWos === true).length;
    statsEl.innerHTML = `Base auditada: <strong>${total}</strong> periódicos · <strong>${diam}</strong> Diamante (APC R$ 0) · <strong>${capes}</strong> Acordo CAPES · <strong>${scopus}</strong> Scopus® · <strong>${wos}</strong> Web of Science™`;
  }).catch(() => {});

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
