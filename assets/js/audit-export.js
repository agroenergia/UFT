// RigorAtlas — Gerador de PDF Editorial A4 (100% Client-Side via jsPDF) & Compartilhamento WhatsApp

const JSPDF_CDNS = [
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js',
];

let jspdfLoaderPromise = null;

/**
 * Converte Unicode/emojis/LaTeX para texto seguro em fontes padrao WinAnsi do jsPDF.
 */
export function sanitizePdfText(str) {
  let s = String(str ?? '');
  const replacements = [
    [/\u207b\u00b9/g, '^-1'],
    [/\u207b\u00b2/g, '^-2'],
    [/\u00b9/g, '^1'],
    [/\u00b2/g, '^2'],
    [/\u00b3/g, '^3'],
    [/\u2265/g, '>='],
    [/\u2264/g, '<='],
    [/\u2260/g, '!='],
    [/\u00d7/g, 'x'],
    [/[\u2014\u2013]/g, '-'],
    [/[\u201c\u201d]/g, '"'],
    [/[\u2018\u2019]/g, "'"],
    [/[\u00b7\u2022]/g, '-'],
    [/\u2026/g, '...'],
    [/\u2192/g, '->'],
    [/\u2197/g, ''],
    [/R\\\$/g, 'R$'],
    [/\\\$/g, '$'],
    [/\$(\d+\/\d+)\$/g, '$1'],
    [/<[^>]*>/g, ' '],
  ];
  for (const [pat, rep] of replacements) {
    s = s.replace(pat, rep);
  }
  // Remove emojis e simbolos fora de ASCII/Latin-1 imprimivel
  s = s.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '');
  s = s.replace(/[^\x20-\x7E\xA0-\xFF\n]/g, ' ');
  return s.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

function loadJsPdf() {
  if (window.jspdf?.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
  if (jspdfLoaderPromise) return jspdfLoaderPromise;

  jspdfLoaderPromise = new Promise((resolve, reject) => {
    let idx = 0;
    const tryNext = () => {
      if (idx >= JSPDF_CDNS.length) {
        jspdfLoaderPromise = null;
        reject(new Error('Nao foi possivel carregar o gerador de PDF client-side.'));
        return;
      }
      const script = document.createElement('script');
      script.src = JSPDF_CDNS[idx++];
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.onload = () => {
        if (window.jspdf?.jsPDF) resolve(window.jspdf.jsPDF);
        else tryNext();
      };
      script.onerror = () => tryNext();
      document.head.appendChild(script);
    };
    tryNext();
  });
  return jspdfLoaderPromise;
}

export function showExportToast(message) {
  let toast = document.getElementById('rigoratlas-export-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'rigoratlas-export-toast';
    toast.className = 'pre-audit-toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.hidden = false;
  toast.classList.add('visible');
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => {
    toast.classList.remove('visible');
    setTimeout(() => { toast.hidden = true; }, 250);
  }, 5200);
}

export function buildPdfFileName(result) {
  const rawIssn = result?.topVerdict?.compact?.issn || 'RigorAtlas';
  const cleanIssn = String(rawIssn).replace(/[^0-9Xx-]/g, '').slice(0, 12) || 'RigorAtlas';
  return `Parecer-Auditoria-Rigor-${cleanIssn}.pdf`;
}

function humanizeCost(j) {
  if (j.routeType === 'diamante') {
    return 'R$ 0,00 (100% gratuita - sem taxa de submissao ou publicacao)';
  }
  if (j.routeType === 'capes_padict') {
    return 'Isenta via Acordo CAPES PADICT (para autores vinculados a universidades participantes)';
  }
  return j.apcOriginal ? `Taxa APC: ${sanitizePdfText(j.apcOriginal)}` : 'Periodico pago (consultar taxas no site)';
}

function shortCostLabel(j) {
  if (j.routeType === 'diamante') return 'Gratuita (R$ 0,00)';
  if (j.routeType === 'capes_padict') return 'Isenta CAPES PADICT';
  return j.apcOriginal ? `APC: ${sanitizePdfText(j.apcOriginal)}` : 'Com APC';
}

function shortLinkLabel(url) {
  const clean = sanitizePdfText(url).replace(/^https?:\/\/(www\.)?/i, '');
  return clean.length > 34 ? `${clean.slice(0, 31)}...` : clean;
}

export async function generateAuditPdfBlob(result, meta) {
  const JsPDF = await loadJsPdf();
  const doc = new JsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });

  const pageW = 210;
  const pageH = 297;
  const marginX = 18;
  const contentW = pageW - marginX * 2; // 174 mm
  let y = 16;

  const ensureSpace = (needed = 14) => {
    if (y + needed > 272) {
      doc.addPage();
      y = 20;
    }
  };

  const drawTextLines = (text, x, startY, maxW, opts = {}) => {
    const lineH = opts.lineH || 4.3;
    doc.setFont('helvetica', opts.bold ? 'bold' : 'normal');
    doc.setFontSize(opts.size || 9);
    doc.setTextColor(...(opts.color || [51, 65, 85]));
    const lines = doc.splitTextToSize(sanitizePdfText(text), maxW);
    let curY = startY;
    for (const line of lines) {
      if (curY > 272) {
        doc.addPage();
        curY = 20;
      }
      doc.text(line, x, curY);
      curY += lineH;
    }
    return curY;
  };

  // === CABEÇALHO EXECUTIVO (TOPO DA PÁGINA 1) ===
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageW, 24, 'F');
  doc.setFillColor(5, 150, 105);
  doc.rect(0, 22.8, pageW, 1.2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(255, 255, 255);
  doc.text('RigorAtlas - Guia de Submissao e Auditoria Editorial', marginX, 10.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  const nowStr = sanitizePdfText(new Date().toLocaleString('pt-BR'));
  const wordCount = sanitizePdfText(meta.submittedText).split(/\s+/).filter(Boolean).length;
  doc.text(`Emitido em ${nowStr} | ${sanitizePdfText(meta.designLabel)} | ${wordCount} palavras avaliadas`, marginX, 17.5);
  y = 28;

  // Aviso de Ferramenta Experimental no PDF
  doc.setFillColor(255, 251, 235);
  doc.setDrawColor(217, 119, 6);
  doc.roundedRect(marginX, y, contentW, 10, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(120, 53, 15);
  doc.text('AVISO - FERRAMENTA EXPERIMENTAL:', marginX + 3, y + 4.2);
  doc.setFont('helvetica', 'normal');
  doc.text('Este parecer e um apoio inicial a decisao editorial. Confirme escopo, taxas e acordos CAPES no site oficial.', marginX + 3, y + 8.2);
  y += 14;

  // === BLOCO 1: DOIS CARDS LADO A LADO (VEREDITO IMEDIATO) ===
  const bestDiamond = result.diamondTop3?.[0]?.compact || null;
  const allCandidates = [...(result.diamondTop3 || []), ...(result.impactTop3 || [])];
  allCandidates.sort((a, b) => (b.compact?.adherencePct || 0) - (a.compact?.adherencePct || 0));
  const bestOverall = allCandidates[0]?.compact || result.topVerdict?.compact || bestDiamond;

  const drawHighlightCard = (x, cardW, cardH, headerTitle, accentRgb, journal) => {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(...accentRgb);
    doc.setLineWidth(0.4);
    doc.roundedRect(x, y, cardW, cardH, 2.5, 2.5, 'FD');

    doc.setFillColor(...accentRgb);
    doc.roundedRect(x, y, cardW, 7.5, 2, 2, 'F');
    doc.rect(x, y + 4, cardW, 3.5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(255, 255, 255);
    doc.text(sanitizePdfText(headerTitle), x + 3, y + 5.1);

    let cy = y + 12;
    if (!journal) {
      drawTextLines('Nenhuma revista confirmada neste perfil para o tema atual.', x + 3, cy, cardW - 6, { size: 8.5 });
      return;
    }

    cy = drawTextLines(journal.titulo, x + 3, cy, cardW - 6, { bold: true, size: 9.6, color: [15, 23, 42], lineH: 4.2 });
    cy += 1;

    // Aderencia + barra visual
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...accentRgb);
    doc.text(`Aderencia ao seu estudo: ${journal.adherencePct}%`, x + 3, cy);
    cy += 2;
    doc.setFillColor(226, 232, 240);
    doc.roundedRect(x + 3, cy, cardW - 6, 2.4, 1, 1, 'F');
    doc.setFillColor(...accentRgb);
    doc.roundedRect(x + 3, cy, Math.max(4, ((cardW - 6) * journal.adherencePct) / 100), 2.4, 1, 1, 'F');
    cy += 6;

    const pctTxt = typeof journal.pct === 'number'
      ? `Percentil ${journal.pct}% (${journal.sjr}) - Esta entre os ${Math.max(1, 100 - journal.pct)}% melhores da area.`
      : `${journal.sjr} - Periodico indexado na area.`;
    cy = drawTextLines(`Impacto: ${pctTxt}`, x + 3, cy, cardW - 6, { size: 7.9, color: [51, 65, 85], lineH: 3.7 });
    cy += 1;
    cy = drawTextLines(`Custo: ${humanizeCost(journal)}`, x + 3, cy, cardW - 6, { size: 7.9, color: [15, 23, 42], lineH: 3.7 });
    cy += 1.5;

    if (journal.url && journal.url.startsWith('http')) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(30, 58, 138);
      doc.textWithLink('Acessar site oficial da revista ->', x + 3, y + cardH - 4, { url: journal.url });
    }
  };

  const cardGap = 6;
  const cardW = (contentW - cardGap) / 2; // 84 mm
  const cardH = 56;
  drawHighlightCard(marginX, cardW, cardH, 'MELHOR OPCAO 100% GRATUITA (DIAMANTE)', [5, 150, 105], bestDiamond);
  drawHighlightCard(marginX + cardW + cardGap, cardW, cardH, 'MELHOR ADERENCIA TEMATICA GERAL', [30, 58, 138], bestOverall);
  y += cardH + 8;

  // === BLOCO 2: TABELA COMPARATIVA COMPLETA (174 mm) ===
  ensureSpace(26);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Quadro Comparativo das Revistas Indicadas', marginX, y);
  y += 4;

  // Deduplica lista combinada mantendo selo de perfil
  const tableItems = [];
  const seenIssn = new Set();
  const pushItem = (entry, tag) => {
    const j = entry?.compact;
    if (!j) return;
    const key = `${j.issn}|${j.titulo}`;
    if (seenIssn.has(key)) return;
    seenIssn.add(key);
    tableItems.push({ j, tag });
  };
  if (bestDiamond) pushItem({ compact: bestDiamond }, 'Melhor Gratuita');
  if (bestOverall && bestOverall.titulo !== bestDiamond?.titulo) pushItem({ compact: bestOverall }, 'Maior Aderencia');
  (result.diamondTop3 || []).forEach(e => pushItem(e, 'Gratuita (Diamante)'));
  (result.impactTop3 || []).forEach(e => pushItem(e, e.compact.routeType === 'capes_padict' ? 'Alto Impacto CAPES' : 'Alto Impacto'));

  const colW = [54, 38, 36, 46]; // total = 174 mm
  const drawTableHeader = () => {
    doc.setFillColor(15, 23, 42);
    doc.rect(marginX, y, contentW, 7.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);
    const headers = ['Revista & ISSN', 'Aderencia & Impacto', 'Custo / Rota', 'Idioma & Link Direto'];
    let cx = marginX + 2;
    headers.forEach((h, i) => {
      doc.text(h, cx, y + 5);
      cx += colW[i];
    });
    y += 7.5;
  };

  drawTableHeader();

  tableItems.forEach(({ j, tag }, rowIdx) => {
    const c1Lines = doc.splitTextToSize(sanitizePdfText(`${j.titulo}\nISSN: ${j.issn} [${tag}]`), colW[0] - 4);
    const pctLine = typeof j.pct === 'number' ? `Percentil ${j.pct}% - ${j.sjr}` : `${j.sjr}`;
    const c2Lines = doc.splitTextToSize(sanitizePdfText(`Aderencia: ${j.adherencePct}%\n${pctLine}`), colW[1] - 4);
    const c3Lines = doc.splitTextToSize(sanitizePdfText(shortCostLabel(j)), colW[2] - 4);
    const c4LangLines = doc.splitTextToSize(sanitizePdfText(j.idioma), colW[3] - 4);
    const maxLines = Math.max(c1Lines.length, c2Lines.length, c3Lines.length, c4LangLines.length + 1);
    const rowH = Math.max(11, maxLines * 3.8 + 4);

    if (y + rowH > 272) {
      doc.addPage();
      y = 20;
      drawTableHeader();
    }

    if (rowIdx % 2 === 0) {
      doc.setFillColor(248, 250, 252);
      doc.rect(marginX, y, contentW, rowH, 'F');
    }
    doc.setDrawColor(226, 232, 240);
    doc.rect(marginX, y, contentW, rowH, 'S');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(15, 23, 42);
    doc.text(c1Lines, marginX + 2, y + 4);
    doc.setTextColor(51, 65, 85);
    doc.text(c2Lines, marginX + colW[0] + 2, y + 4);
    doc.text(c3Lines, marginX + colW[0] + colW[1] + 2, y + 4);

    const x4 = marginX + colW[0] + colW[1] + colW[2] + 2;
    doc.text(c4LangLines, x4, y + 4);
    if (j.url && j.url.startsWith('http')) {
      const linkY = y + 4 + c4LangLines.length * 3.8;
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(30, 58, 138);
      doc.textWithLink(shortLinkLabel(j.url), x4, linkY, { url: j.url });
    }
    y += rowH;
  });

  y += 8;

  // === BLOCO 3: O QUE ISSO SIGNIFICA NA PRÁTICA (GUIA HUMANIZADO) ===
  const drawSectionBanner = title => {
    ensureSpace(16);
    doc.setFillColor(236, 253, 245);
    doc.roundedRect(marginX, y, contentW, 8, 1.5, 1.5, 'F');
    doc.setFillColor(5, 150, 105);
    doc.rect(marginX, y, 1.4, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(6, 78, 59);
    doc.text(sanitizePdfText(title), marginX + 4, y + 5.4);
    y += 11;
  };

  drawSectionBanner('O Que Isso Significa na Pratica (Guia para Sua Submissao)');

  y = drawTextLines('1. Por que indicamos essas revistas para voce', marginX, y, contentW, { bold: true, size: 9.5, color: [15, 23, 42] });
  y = drawTextLines(
    `Detectamos o perfil principal do estudo em ${result.domainLabel || 'sua area cientifica'} e filtramos revistas com qualidade internacional reconhecida (percentil >= 50%), bloqueando areas incompativeis. Priorizamos revistas 100% gratuitas (Diamante) e opcoes de alto impacto elegiveis a isencao via CAPES PADICT.`,
    marginX, y + 1, contentW, { size: 8.8, lineH: 4.2 }
  );
  y += 3;

  if (result.rejectionRisks?.length) {
    ensureSpace(22);
    y = drawTextLines('Revistas com Alto Risco de Recusa (Por que evitar como 1a opcao):', marginX, y, contentW, { bold: true, size: 9.2, color: [153, 27, 27] });
    for (const rk of result.rejectionRisks) {
      y = drawTextLines(`[!] ${rk.titulo} (ISSN ${rk.issn} - ${rk.riskLevel}): ${rk.reason}`, marginX + 2, y + 0.8, contentW - 4, { size: 8.3, color: [127, 29, 29], lineH: 4 });
    }
    y += 3;
  }

  ensureSpace(24);
  y = drawTextLines(
    `2. Como funciona a avaliacao do seu resumo (Nota ${result.stageA.readinessScore}/100)`,
    marginX, y, contentW, { bold: true, size: 9.5, color: [15, 23, 42] }
  );
  y += 1;
  y = drawTextLines('O que ja esta otimo no seu texto:', marginX, y, contentW, { bold: true, size: 8.7, color: [4, 120, 87] });
  for (const s of result.stageA.strengths) {
    y = drawTextLines(`[OK] ${s}`, marginX + 2, y + 0.5, contentW - 4, { size: 8.5, lineH: 4 });
  }
  y += 1.5;

  y = drawTextLines('O que ajustar antes de enviar:', marginX, y, contentW, { bold: true, size: 8.7, color: [180, 83, 9] });
  for (const f of result.stageA.criticalFlaws) {
    y = drawTextLines(`[!] ${f}`, marginX + 2, y + 0.5, contentW - 4, { size: 8.5, lineH: 4 });
  }
  for (const rw of result.stageA.rewriteSuggestions) {
    y = drawTextLines(`Dica pratica: ${rw}`, marginX + 2, y + 0.5, contentW - 4, { size: 8.5, color: [30, 58, 138], lineH: 4 });
  }
  y += 3;

  ensureSpace(32);
  y = drawTextLines('3. Checklist Pratico Antes de Submeter (Passo a Passo)', marginX, y, contentW, { bold: true, size: 9.5, color: [15, 23, 42] });
  y += 1.5;

  const practicalSteps = [
    'Conferir as Instrucoes aos Autores no link da tabela acima (formatacao, estilo de referencias e limite de palavras).',
    'Garantir que voce e seus coautores tenham cadastro ativo no ORCID e, se usar acordo CAPES PADICT, submeter com e-mail institucional da universidade participante.',
    'Verificar aderencia aos itens essenciais de relato do seu desenho de estudo (ex.: delineamento experimental, repeticoes e analise estatistica).',
    'Confirmar aprovacao em comite de etica (CEP/CEUA, se aplicavel) e preparar a declaracao de disponibilidade dos dados (Zenodo, Figshare ou SciELO Data).',
    'Confirmar na pagina oficial da revista que o ISSN e a politica de isencao de taxas estao vigentes no momento do envio.',
  ];

  practicalSteps.forEach((step, idx) => {
    const isDone = Boolean(meta.checklistState?.[`chk_${idx}`]);
    const lines = doc.splitTextToSize(sanitizePdfText(step), contentW - 8);
    ensureSpace(lines.length * 4 + 3);
    doc.setDrawColor(100, 116, 139);
    doc.rect(marginX + 1, y - 2.8, 3.2, 3.2, 'S');
    if (isDone) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(5, 150, 105);
      doc.text('X', marginX + 1.6, y - 0.3);
    }
    y = drawTextLines(step, marginX + 6.5, y, contentW - 7.5, { size: 8.5, lineH: 4 });
    y += 1;
  });

  // === BLOCO 4: 10 OUTRAS REVISTAS PRÓXIMAS AO TEMA ===
  if (result.otherTenRelated?.length) {
    y += 4;
    drawSectionBanner('10 Outras Revistas Proximas ao Tema (Para Avaliar com Cautela)');
    const col10 = [54, 24, 34, 62]; // 174 mm
    const draw10Header = () => {
      doc.setFillColor(30, 58, 138);
      doc.rect(marginX, y, contentW, 7, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(255, 255, 255);
      let x = marginX + 2;
      ['Revista & ISSN', 'Impacto', 'Custo / Rota', 'Risco a Analisar & Link'].forEach((h, idx) => {
        doc.text(h, x, y + 4.8);
        x += col10[idx];
      });
      y += 7;
    };
    ensureSpace(22);
    draw10Header();
    result.otherTenRelated.forEach((o, rIdx) => {
      const c1 = doc.splitTextToSize(sanitizePdfText(`${o.titulo} (${o.issn})`), col10[0] - 4);
      const c2 = doc.splitTextToSize(sanitizePdfText(`${o.pct}${typeof o.pct === 'number' ? '%' : ''} - ${o.sjr}`), col10[1] - 4);
      const c3 = doc.splitTextToSize(sanitizePdfText(o.costLabel), col10[2] - 4);
      const c4 = doc.splitTextToSize(sanitizePdfText(o.riskNote), col10[3] - 4);
      const maxL = Math.max(c1.length, c2.length, c3.length, c4.length + 1);
      const rH = Math.max(10, maxL * 3.6 + 3.5);
      if (y + rH > 272) {
        doc.addPage();
        y = 20;
        draw10Header();
      }
      if (rIdx % 2 === 0) {
        doc.setFillColor(248, 250, 252);
        doc.rect(marginX, y, contentW, rH, 'F');
      }
      doc.setDrawColor(226, 232, 240);
      doc.rect(marginX, y, contentW, rH, 'S');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.4);
      doc.setTextColor(15, 23, 42);
      doc.text(c1, marginX + 2, y + 3.8);
      doc.setTextColor(51, 65, 85);
      doc.text(c2, marginX + col10[0] + 2, y + 3.8);
      doc.text(c3, marginX + col10[0] + col10[1] + 2, y + 3.8);
      const x4 = marginX + col10[0] + col10[1] + col10[2] + 2;
      doc.text(c4, x4, y + 3.8);
      if (o.url && o.url.startsWith('http')) {
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(30, 58, 138);
        doc.textWithLink(shortLinkLabel(o.url), x4, y + 3.8 + c4.length * 3.6, { url: o.url });
      }
      y += rH;
    });
  }

  // === RODAPÉ EM TODAS AS PÁGINAS ===
  const pageCount = doc.internal.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(marginX, 282, pageW - marginX, 282);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(100, 116, 139);
    doc.text('RigorAtlas - Apoio editorial ao pesquisador. Confira sempre as diretrizes oficiais antes da submissao.', marginX, 287);
    doc.text(`Pagina ${p} de ${pageCount}`, pageW - marginX - 18, 287);
  }

  return doc.output('blob');
}

export async function handleDownloadAuditPdf(result, meta, btnEl) {
  if (!result) return;
  const origHtml = btnEl?.innerHTML;
  if (btnEl) {
    btnEl.disabled = true;
    btnEl.textContent = 'Gerando PDF...';
  }
  try {
    const blob = await generateAuditPdfBlob(result, meta);
    const filename = buildPdfFileName(result);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showExportToast(`Parecer salvo: ${filename}`);
  } catch (err) {
    showExportToast(`Erro ao gerar PDF: ${err.message}`);
  } finally {
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.innerHTML = origHtml;
    }
  }
}

export async function handleShareAuditWhatsApp(result, meta, btnEl) {
  if (!result) return;
  const origHtml = btnEl?.innerHTML;
  if (btnEl) {
    btnEl.disabled = true;
    btnEl.textContent = 'Preparando envio...';
  }

  try {
    const blob = await generateAuditPdfBlob(result, meta);
    const filename = buildPdfFileName(result);
    const pdfFile = new File([blob], filename, { type: 'application/pdf' });

    const v = result.topVerdict?.compact;
    const diamList = result.diamondTop3.map(e => `• ${e.compact.titulo} (ISSN ${e.compact.issn}, ${e.compact.pct}%)`).join('\n');
    const impactList = result.impactTop3.map(e => `• ${e.compact.titulo} (ISSN ${e.compact.issn}, ${e.compact.pct}%, ${e.compact.financialBadge})`).join('\n');

    const waSummary = [
      '*RigorAtlas — Parecer Pré-Submissão*',
      `📊 *Nota de Rigor:* ${result.stageA.readinessScore}/100`,
      v ? `🏆 *1ª Escolha Ideal:* ${v.titulo} (ISSN ${v.issn} · ${v.sjr} · ${v.financialBadge})` : '',
      diamList ? `\n💎 *Rota Diamante (APC Zero):*\n${diamList}` : '',
      impactList ? `\n🚀 *Rota Alto Impacto / CAPES PADICT:*\n${impactList}` : '',
      '\n📎 _Parecer completo em PDF anexo/baixado._',
    ].filter(Boolean).join('\n');

    if (navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
      await navigator.share({
        files: [pdfFile],
        title: 'Parecer Técnico RigorAtlas',
        text: waSummary,
      });
      showExportToast('Parecer PDF compartilhado via sistema nativo!');
      return;
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);

    const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(waSummary)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
    showExportToast('PDF baixado! Basta arrastá-lo para a conversa aberta no WhatsApp.');
  } catch (err) {
    if (err?.name !== 'AbortError') {
      showExportToast(`Não foi possível compartilhar: ${err.message}`);
    }
  } finally {
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.innerHTML = origHtml;
    }
  }
}
