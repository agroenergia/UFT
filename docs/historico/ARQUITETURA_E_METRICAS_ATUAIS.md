# ARQUITETURA E MÉTRICAS ATUAIS — Radiografia Auditada do RigorAtlas

**Data da auditoria:** 11/12/2026 | **Último commit na `main`:** `4f4ff45` (`2026-12-07`)  
**Repositório:** `agroenergia/UFT` | **URL de produção:** `https://agroenergia.github.io/UFT/`

---

## 1. Métricas Reais Auditadas na Base (`assets/data/`)

### 1.1 `assets/data/revistas.json` (`atualizadoEm: "2026-12-07"`, `schemaVersao: 3`)
| Métrica Auditada | Valor Real em Disco | Observação |
| :--- | :---: | :--- |
| **Total de periódicos (`revistas[]`)** | **433** | *Divergência:* `atualizacoes-log.json` registra 428 e `capes-relatorio-trimestral.json` (18/11) registra 404. |
| **Indexados na Scopus (`indexacaoScopus === true`)** | **410** | `atualizacoes-log.json` ainda lista 397. |
| **Indexados na Web of Science (`indexacaoWos === true`)** | **357** | Consistente com `atualizacoes-log.json`. |
| **Com Acordo CAPES (`acordoCapes === true`)** | **334** | Consistente com `atualizacoes-log.json`. |
| **Modelo de custo: `com_apc`** | **368** | — |
| **Modelo de custo: `a_confirmar`** | **41** | Fora do DOAJ e sem APC explícito. |
| **Modelo de custo: `diamante`** | **24** | Todos com `apc_confirmado === true` e `apcBRL === 0`. |

### 1.2 `assets/data/checklist.json` (`version: 1`)
- **Total de itens em `items[]`:** **32** (distribuídos em 5 grupos: *Escolha da revista*, *Preparação do manuscrito*, *Autoria, ética e documentos*, *Conferência antes do envio*, *Após o envio*). *Nota:* o `README.md` ainda menciona "29 etapas".
- **Fontes:** 3 referências (*Fluxograma de escolha da revista e melhorias do site*, *Think. Check. Submit.*, *Ética para autores — Taylor & Francis*).

### 1.3 `assets/data/capes-relatorio-trimestral.json` (auditoria de `2026-11-18`, próxima prevista `2027-02-16`)
- **Normativa:** Portaria CAPES nº 120/2024 · PADICT Read & Publish.
- **Distribuição por editora conveniada:** Springer Nature (227), Elsevier (79), Wiley (21), MDPI (9), IEEE (8), ACS (7), Royal Society Publishing (4).

---

## 2. Arquitetura, Endpoints, APIs e Automação

- **Arquitetura:** *Zero-Build Static Web Application* (HTML5 + CSS3 + ES Modules em `assets/js/`).
- **APIs Públicas Abertas:**
  - **OpenAlex REST API:** `https://api.openalex.org/sources/...` e `/works?...` (com `mailto=mdqmichael@gmail.com` e `OPENALEX_API_KEY` opcional).
  - **Crossref REST API:** `https://api.crossref.org/works`, `/journals/{issn}` (`mailto=mdqmichael@gmail.com`).
  - **DOAJ API:** `https://doaj.org/api/search/journals/...` (auditoria de APC e trava antipredatória).
  - **ORCID Public API:** `https://pub.orcid.org/v3.0/expanded-search/`.
  - **NCBI PubMed E-utilities:** `tool=RigorAtlas`, `email=mdqmichael@gmail.com`.
- **Gateway Serverless de IA:** Cloudflare Workers AI (`https://ppg-ia-gateway.mdqmichael.workers.dev/`), consumido por `pre-submission-audit.js` e `apresentacao-bi.js`.
- **Workflows GitHub Actions (`.github/workflows/`):**
  - `pages.yml`: deploy estático no GitHub Pages a cada push na `main`.
  - `atualizacao-semanal-revistas.yml`: cron `0 6 * * 1` (segundas 06:00 UTC), executa `scripts/atualizacao_semanal_openalex.py --max-add 8`.
  - `atualizacao-trimestral-capes.yml`: cron `0 7 1 */3 *` (dia 1º a cada 3 meses 07:00 UTC), executa `scripts/atualizacao_trimestral_capes.py --verify-online`.
- **Suíte de Testes (`node --test tests/*.test.mjs`):** 5 arquivos (`criteria.test.mjs`, `checklist.test.mjs`, `journal-search.test.mjs`, `search-online.test.mjs`, `compliance.test.mjs`).

---

## 3. Controles LGPD, Segurança e Conformidade

- **Zero PII / Sem Banco de Dados:** execução client-side em HTTPS; persistência exclusivamente local via `localStorage` (`rigoratlas_a11y_v1`, `rigoratlas.checklist.v1`, `rigoratlas_req_checklist_v1`, `rigoratlas_visits_v1`, `rigoratlas_shortlist_v1`, `rigoratlas_pre_checklist_v1`).
- **Sanitização e Segurança:** criação segura de DOM (`createElement` / `textContent`), validação de protocolos `http:`/`https:`, remoção de hotlinks externos (`ars.els-cdn.com`) e rodapé jurídico fixo (`privacidade.html`).
- **Nota de Auditoria (`compliance.test.mjs` vs. entregas de 07/12/2026):** `tests/compliance.test.mjs` valida o regime *online-only* (bloqueio de downloads em massa) e a desvinculação institucional (bloqueio de referências UFT/PPGAD/Tocantins). As entregas de `07/12/2026` introduziram exportação pontual do parecer de auditoria em PDF (`audit-export.js`), uso do gateway Workers AI e destaque regional Tocantins (`apresentacao-bi.js`), exigindo alinhamento contínuo entre a suíte de conformidade e o manuscrito.

---

## 4. O Que Mudou em Relação às Versões Anteriores (Novembro/2026 vs. Hoje)

1. **Catálogo:** cresceu de **68** (out/2026) → **118** (30/10/2026) → **433 periódicos** (07/12/2026).
2. **Posicionamento Institucional:** deixou de ser vinculado formalmente ao PPGAD/UFT em `24/11/2026` (`586017f`), adotando independência institucional e eixos temáticos nacionais (`331bb0e`).
3. **Novos Módulos Principais:** incorporação do **Painel BI Executivo** (`apresentacao.html` + `apresentacao-bi.js` com parser XML Lattes e snapshot HTTP 429) e do **Motor de Auditoria Pré-Submissão & Matchmaking Diamante** (`pre-submission-audit.js` + `audit-export.js`).
4. **Rigor em APC Zero:** exigência estrita de `apc_confirmado === true` via DOAJ (`b16575c`), eliminando falsos positivos Diamante.
