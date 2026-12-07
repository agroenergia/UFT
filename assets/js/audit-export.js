// RigorAtlas — Exportação Client-Side de Parecer Técnico em PDF (jsPDF) & Compartilhamento Híbrido WhatsApp
// Zero Data Leak: todo o processamento ocorre exclusivamente no navegador do pesquisador.

const JSPDF_CDNS = [
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js',
];

let jspdfLoaderPromise = null;

function sanitizeForPdf(raw) {
  return String(raw ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function loadJsPdf() {
  if (window.jspdf?.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
  if (jspdfLoaderPromise) return jspdfLoaderPromise;

  jspdfLoaderPromise = new Promise((resolve, reject) => {
    let idx = 0;
    const tryNext = () => {
      if (idx >= JSPDF_CDNS.length) {
        jspdfLoaderPromise = null;
        reject(new Error('Não foi possível carregar o gerador de PDF client-side.'));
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

export async function generateAuditPdfBlob(result, meta) {
  const JsPDF = await loadJsPdf();
  const doc = new JsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const pageW = 210;
  const pageH = 297;
  const margin = 15;
  const contentW = pageW - margin * 2;
  let y = 16;

  const checkPage = (needed = 14) => {
    if (y + needed > pageH - 18) {
      doc.addPage();
      y = 16;
    }
  };

  const addSectionTitle = (num, title) => {
    checkPage(16);
    doc.setFillColor(236, 253, 245); // #ecfdf5
    doc.setDrawColor(5, 150, 105);   // #059669
    doc.roundedRect(margin, y, contentW, 8.5, 1.5, 1.5, 'F');
    doc.setLineWidth(0.8);
    doc.line(margin, y, margin, y + 8.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(6, 78, 59);
    doc.text(`${num}. ${sanitizeForPdf(title)}`, margin + 3.5, y + 5.7);
    y += 12;
  };

  const addParagraph = (text, opts = {}) => {
    const fontSize = opts.size || 9.2;
    const color = opts.color || [51, 65, 85];
    const lineH = opts.lineH || 4.4;
    doc.setFont('helvetica', opts.bold ? 'bold' : 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(...color);
    const lines = doc.splitTextToSize(sanitizeForPdf(text), contentW - (opts.indent || 0));
    for (const line of lines) {
      checkPage(lineH + 2);
      doc.text(line, margin + (opts.indent || 0), y);
      y += lineH;
    }
    y += opts.after ?? 2;
  };

  const addBulletList = (items, bulletPrefix = '•') => {
    for (const item of items) {
      const lines = doc.splitTextToSize(`${bulletPrefix} ${sanitizeForPdf(item)}`, contentW - 4);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(51, 65, 85);
      for (let i = 0; i < lines.length; i++) {
        checkPage(5);
        doc.text(lines[i], margin + (i === 0 ? 2 : 5), y);
        y += 4.3;
      }
      y += 1;
    }
    y += 1.5;
  };

  // Cabeçalho Editorial (Verde-Esmeralda & Ardósia)
  doc.setFillColor(15, 23, 42); // #0f172a
  doc.rect(0, 0, pageW, 28, 'F');
  doc.setFillColor(5, 150, 105); // #059669
  doc.rect(0, 26.5, pageW, 1.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(255, 255, 255);
  doc.text('RigorAtlas — Parecer Técnico de Auditoria Pré-Submissão', margin, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(203, 213, 225);
  const nowStr = new Date().toLocaleString('pt-BR');
  doc.text(`Emitido em ${nowStr} | Processamento 100% Client-Side (Privacidade Preservada)`, margin, 19.5);
  y = 35;

  // SEÇÃO 1: Identificação da Submissão & Parâmetros Analisados
  addSectionTitle('1', 'Identificação da Submissão & Parâmetros Analisados');
  const wordCount = sanitizeForPdf(meta.submittedText).split(/\s+/).filter(Boolean).length;
  addParagraph(
    `Desenho do Estudo: ${meta.designLabel}   |   Expectativa Principal: ${meta.expectationLabel}   |   Extensão: ${wordCount} palavras`,
    { bold: true, size: 9.2, color: [15, 23, 42], after: 3 }
  );
  addParagraph('Texto / Resumo Analisado:', { bold: true, size: 9, color: [30, 58, 138], after: 1.5 });
  addParagraph(meta.submittedText, { size: 8.6, color: [51, 65, 85], indent: 2, lineH: 4.1, after: 4 });

  // SEÇÃO 2: Racional da Auditoria de Rigor (Score 0-100)
  addSectionTitle('2', `Racional da Auditoria de Rigor (Score ${result.stageA.readinessScore}/100)`);
  addParagraph(
    `Índice de Prontidão: ${result.stageA.readinessScore}/100 — Prevenção de Desk Rejection (Critérios SciELO/CAPES 2025+ e Equator Network).`,
    { bold: true, size: 9.5, color: [5, 150, 105], after: 2 }
  );
  addParagraph(
    'Fundamentação Técnica: A pontuação pondera extensão estrutural (150–250 palavras), explicitação do objetivo, clareza do delineamento metodológico/estatístico, quantificação numérica de resultados (magnitudes e p-valores) e aderência a guias internacionais de relato.',
    { size: 8.8, after: 3 }
  );

  addParagraph('Pontos Fortes Comprovados:', { bold: true, color: [4, 120, 87], after: 1.5 });
  addBulletList(result.stageA.strengths);

  addParagraph('Falhas Críticas & Riscos de Rejeição:', { bold: true, color: [180, 83, 9], after: 1.5 });
  addBulletList(result.stageA.criticalFlaws);

  addParagraph('Sugestões Práticas de Reescrita:', { bold: true, color: [30, 58, 138], after: 1.5 });
  addBulletList(result.stageA.rewriteSuggestions);

  addParagraph(`Análise de Sinais de Referências: ${result.stageA.citationSignals}`, { size: 8.8, after: 4 });

  // SEÇÃO 3: Justificativa Racional das Recomendações de Periódicos
  addSectionTitle('3', 'Justificativa Racional das Recomendações de Periódicos');
  addParagraph(
    'Lógica de Seleção em Camadas: O motor aplica trava estrita de domínio científico (bloqueando áreas incompatíveis), prioriza na Camada 1 periódicos Acesso Aberto Diamante confirmados no DOAJ (APC R$ 0,00) e complementa na Camada 2 com periódicos de alto impacto (≥ 50%) elegíveis aos Acordos Transformativos CAPES PADICT (Portaria nº 120/2024) ou Gold OA.',
    { size: 8.8, after: 3 }
  );

  const renderPdfJournal = (label, entry, rationale) => {
    if (!entry?.compact) return;
    const j = entry.compact;
    checkPage(22);
    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(margin, y, contentW, 4, 1, 1, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(15, 23, 42);
    doc.text(`${sanitizeForPdf(label)}: ${sanitizeForPdf(j.titulo)} (${j.adherencePct}% aderência)`, margin + 2, y + 3);
    y += 6;
    addParagraph(
      `ISSN: ${j.issn}  |  Editora: ${j.editora}  |  ${j.sjr} (Percentil ${j.pct}%)  |  ${j.financialBadge}  |  Idiomas: ${j.idioma}`,
      { size: 8.4, color: [71, 85, 105], indent: 2, after: 1.2 }
    );
    addParagraph(`Racional Editorial: ${rationale}`, { size: 8.6, indent: 2, after: 3 });
  };

  if (result.topVerdict) {
    renderPdfJournal(
      '1ª Escolha Ideal (Veredito Principal)',
      result.topVerdict,
      `Maior equilíbrio entre aderência temática ao manuscrito, estrato bibliométrico (${result.topVerdict.compact.sjr}) e viabilidade financeira (${result.topVerdict.compact.financialBadge}). Escopo: ${result.topVerdict.compact.escopo}.`
    );
  }
  result.diamondTop3.forEach((e, idx) => {
    renderPdfJournal(
      `Rota Diamante #${idx + 1} (APC Zero)`,
      e,
      `Periódico 100% gratuito confirmado no DOAJ (Camada 1), aderente ao domínio científico do estudo. Escopo: ${e.compact.escopo}.`
    );
  });
  result.impactTop3.forEach((e, idx) => {
    renderPdfJournal(
      `Rota Alto Impacto #${idx + 1}`,
      e,
      `Selecionado na Camada 2 por alto percentil (${e.compact.pct}%) e alinhamento temático (${e.compact.capes}). Escopo: ${e.compact.escopo}.`
    );
  });

  if (result.diamondRadar?.length) {
    checkPage(16);
    addParagraph('Outros Periódicos Diamante Relacionados (Radar Extra):', { bold: true, color: [4, 120, 87], after: 1.5 });
    const radarLines = result.diamondRadar.slice(0, 8).map(
      e => `${e.compact.titulo} | ISSN: ${e.compact.issn} | Pct: ${e.compact.pct}% | ${e.compact.idioma}`
    );
    addBulletList(radarLines, '▪');
  }

  // SEÇÃO 4: Checklist Obrigatório Pré-Submissão
  addSectionTitle('4', 'Checklist Obrigatório Pré-Submissão');
  const chkLines = result.stageA.checklist.map((item, i) => {
    const mark = meta.checklistState?.[`chk_${i}`] ? '[x]' : '[ ]';
    return `${mark} ${item}`;
  });
  addBulletList(chkLines, '');

  // SEÇÃO 5: Rodapé de Transparência & Aviso Metodológico
  addSectionTitle('5', 'Transparência & Aviso Metodológico');
  addParagraph(
    'Os indicadores bibliométricos e financeiros exibidos neste parecer (DOAJ, Scopus CiteScore, Web of Science JCR/JCI e Acordos CAPES PADICT) constituem apoio técnico à decisão editorial. Recomenda-se conferir integralmente as diretrizes para autores, políticas de taxa (APC) e cobertura institucional vigente no portal oficial do periódico selecionado antes da submissão definitiva.',
    { size: 8.4, color: [71, 85, 105], after: 2 }
  );

  return doc.output('blob');
}

export async function handleDownloadAuditPdf(result, meta, btnEl) {
  if (!result) return;
  const origHtml = btnEl?.innerHTML;
  if (btnEl) {
    btnEl.disabled = true;
    btnEl.textContent = 'Gerando PDF…';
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
    btnEl.textContent = 'Preparando envio…';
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

    // Fluxo Híbrido: Web Share API Level 2 (anexa o PDF diretamente no mobile compatível)
    if (navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
      await navigator.share({
        files: [pdfFile],
        title: 'Parecer Técnico RigorAtlas',
        text: waSummary,
      });
      showExportToast('Parecer PDF compartilhado via sistema nativo!');
      return;
    }

    // Fallback Desktop: baixa o PDF automaticamente + abre WhatsApp Web com resumo + toast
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
