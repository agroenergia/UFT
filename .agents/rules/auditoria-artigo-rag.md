---
trigger: manual
---

# Regra: Auditoria Cruzada Artigo Científico vs. Repositório (RAG)

Quando acionado manualmente via `@auditoria-artigo-rag`, execute o seguinte protocolo de verificação factual:

1. **Coleta de Evidências no Repositório:**
   - Consultar `git log --stat`, `docs/historico/CHANGELOG_CIENTIFICO.md` e `docs/historico/ARQUITETURA_E_METRICAS_ATUAIS.md`.
   - Recalcular diretamente de `assets/data/revistas.json` os totais reais (total de periódicos, indexados Scopus, indexados WoS, cobertura CAPES, periódicos Diamante confirmados) e de `assets/data/checklist.json` (total de etapas).

2. **Cruzamento com o Manuscrito e Base RAG (`PROJETO_RIGORATLAS_ARTIGO`):**
   - Comparar cada afirmação numérica, nome de arquivo/módulo, arquitetura de APIs, fluxo de auditoria pré-submissão e decisão de Design Science Research (DSR) presente no manuscrito (`Artigo_WTICIFES_Revisado`) contra o código-fonte real e os diffs.
   - Verificar se o manuscrito reflete corretamente a política de independência institucional vigente desde `24/11/2026` e os controles de LGPD (`tests/compliance.test.mjs`).

3. **Relatório de Divergências:**
   - Listar explicitamente qualquer discrepância encontrada (ex.: números desatualizados de 68/118/365 vs. 433 periódicos, nomes de módulos alterados ou recursos novos ainda não descritos), indicando arquivo, linha e valor auditado para correção.
