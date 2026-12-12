# GEMINI.md — Arquitetura Cognitiva e Governança do Projeto RigorAtlas

## 1. Propósito do Projeto
O **RigorAtlas** (`https://agroenergia.github.io/UFT/` | repositório `agroenergia/UFT`) é um portal acadêmico estático de apoio à decisão para publicação científica, concebido originalmente no contexto do **PPGAD/UFT** e reestruturado em `24/11/2026` como plataforma independente e sem fins lucrativos para consulta de periódicos, indicadores bibliométricos (**Scopus®** e **Web of Science™**), cobertura de **Acordos CAPES PADICT (Read & Publish)**, auditoria pré-submissão, matchmaking **Diamante (APC Zero)** e painel executivo de **Business Intelligence (BI)**.

---

## 2. Stack Tecnológica (*Zero-Build Static Web Application*)
- **Front-end:** HTML5 semântico + ARIA, CSS3 nativo (Grid, Flexbox, tokens 60-30-10, `@media print`), JavaScript ES2022+ (`<script type="module">`) sem bundler ou servidor dedicado.
- **Dados estáticos:** JSON versionado em `assets/data/` (`revistas.json`, `checklist.json`, `atualizacoes-log.json`, `capes-relatorio-trimestral.json`, `openalex-snapshot.json`).
- **Automação e curadoria:** Python 3.12 (`scripts/atualizacao_semanal_openalex.py`, `scripts/atualizacao_trimestral_capes.py`, `auditar_apc_base.py`, `curar_diamante_br_agro.py`) + GitHub Actions (`pages.yml`, `atualizacao-semanal-revistas.yml`, `atualizacao-trimestral-capes.yml`).
- **IA e APIs abertas:** Cloudflare Workers AI (`https://ppg-ia-gateway.mdqmichael.workers.dev/`), OpenAlex, Crossref REST, DOAJ API, ORCID Public API e NCBI PubMed E-utilities.
- **Testes:** Suíte nativa em Node.js (`node --test tests/*.test.mjs`).

---

## 3. Princípios Invioláveis
1. **Rigor Epistemológico e Rastreabilidade:**
   - **Nunca** inventar, estimar ou preencher com `0` ou `false` métricas ausentes de periódicos (`CiteScore`, `JIF`, `percentilCiteScore`, `percentilJif`, `percentilH`, `estrato`, `acordoCapes`, `apcBRL`). Campos desconhecidos devem permanecer explicitamente como `null`.
   - Rota por assinatura **não** é APC Zero; classificação como periódico **Diamante** exige `apcBRL === 0` e `apc_confirmado === true` verificados no DOAJ ou portal oficial.
   - Todo dado incorporado deve preservar rastreabilidade por origem (planilha/aba/linha, URL oficial, data de consulta e hash SHA-256 quando aplicável em `evidenciasMetricas` / `fontes`).
2. **Consistência Numérica:**
   - Qualquer número exibido em textos estáticos de HTML, manuais ou relatórios deve corresponder exatamente aos contadores reais computados a partir de `assets/data/revistas.json`.
3. **Conformidade Estrita com a LGPD e Segurança:**
   - Sem coleta de PII (Dados Pessoais Identificáveis), sem cookies de terceiros, sem armazenamento de chaves/tokens no repositório.
   - Uso seguro de DOM (`document.createElement` e `textContent` em vez de `innerHTML` com dados externos), validação de URLs (`http:` / `https:`), rate limiting e guardrails nas chamadas ao gateway Workers AI e contingência offline para `HTTP 429`.
4. **Validação Obrigatória por Testes:**
   - Executar e garantir aprovação integral de `node --test tests/*.test.mjs` antes de qualquer commit ou Pull Request.
