# CHANGELOG CIENTÍFICO — Evolução do Portal RigorAtlas sob a Ótica de Design Science Research (DSR)

**Repositório:** `agroenergia/UFT` | **Período auditado:** 26/10/2026 a 07/12/2026 (100 commits mais recentes)  
**Data da auditoria:** 11/12/2026

---

## 1. Síntese das Fases Evolutivas (Cronologia Verificada)

### Fase 1 — Fundação Editorial, Base de 68 → 118 Periódicos e Motor de Critérios (26/10/2026 – 30/10/2026)
- **26/10/2026 (`d65fa84`):** Compactação de cards no mobile e expansão incremental do catálogo. Consolidação da base inicial de **68 títulos únicos** (40 na seleção da planilha, 26 fora do recorte, 2 a confirmar; 20 IDs preservados + 48 novos), com 180 campos conferidos online (`docs/importacao-2026-10-26.md`).
- **29/10/2026 (`5377eb4`, `ceacd77`, `7cd5f63`):** Implementação da Prioridade 1 e do fluxograma editorial (`docs/melhorias-2026-10-29.md`): filtros multicritério, checklist de submissão, modelo Excel e regra estrita de `null` para campos ausentes.
- **30/10/2026 (`3f5c2c0`):** Publicação de **50 candidatas da Springer** com verificação pendente e rastreabilidade de fontes, elevando a base para **118 periódicos**.

### Fase 2 — Enriquecimento Bibliométrico (Scopus/WoS/CAPES), Acessibilidade e Automação (17/11/2026 – 19/11/2026)
- **17/11/2026 (`a7a8a7e` → `ddf6512`):** Proveniência de métricas Scopus 2025 (`5339019`, `11467bf` — 117 revistas com CiteScore 2025), restauração de consulta online (`af105eb`), exibição de custos/prazos na comparação (`694c3c5`) e expansão em massa via acordos CAPES (percentil Scopus ≥ 50): **+170 revistas** (`c70bc00`) e **+100 revistas** (`94a5716`).
- **18/11/2026 (`885e3de` → `c29b909`):** Paginação completa e filtros por faixas de percentil (`885e3de`, `04fb2ec`), classificadores **Web of Science** (JIF, Quartil/Percentil JIF, SCIE/SSCI/ESCI em `b2c8933`), vídeo tutorial de 5 min no Hero (`dba6e7d`), acessibilidade para autismo e leitores de tela (`b9f5689`), página Planilha XLS e rastreador TXT/JSON (`c29b909`).
- **19/11/2026 (`f65a01a` → `3a5ab34`):** Rotinas automatizadas semanal (OpenAlex/DOAJ) e trimestral (CAPES) (`ae81fa7`), assistente flutuante agregando **ORCID, Crossref, PubMed e OpenAlex** (`bd20e5f`), e adição de 10 periódicos brasileiros >50% verificados (`3a5ab34`).

### Fase 3 — Governança Jurídica, Desvinculação Institucional e Regime Online-Only (23/11/2026 – 30/11/2026)
- **23/11/2026 (`b5d0050`):** Primeira execução automatizada semanal via OpenAlex.
- **24/11/2026 (`979d879` → `c4d628d`):** Desativação de downloads em massa e implantação da política de segurança e rodapé jurídico fixo (`979d879`); remoção integral das vinculações à **UFT/PPGAD** e nomes de servidores (`586017f`); créditos sem vínculo institucional (`5e16ed1`); simplificação do menu e estética científica clean (`ce2f323`, `372843d`, `8692746`).
- **25/11/2026 (`72d689a`, `d884718`):** Lançamento da apresentação interativa ao vivo (`apresentacao.html`) com visual natureza/vidro translúcido e consulta ao vivo em OpenAlex/Crossref/ORCID.
- **30/11/2026 (`3c51ab4`):** Atualização semanal automática via OpenAlex.

### Fase 4 — BI Executivo, Auditoria Pré-Submissão, Matchmaking Diamante e Escala para 433 Revistas (07/12/2026)
Ciclo intensivo de 51 commits (`a6ad36e` até `4f4ff45`):
- **BI Executivo (`a6ad36e` → `5dd16b0`):** Painel executivo CAPES PADICT, auditoria DOAJ ao vivo, console Workers AI e rankings por UF (`a6ad36e`, `3d7b484`); generalização para grandes eixos nacionais (`331bb0e`); aba *Lattes & Produção* com parser local de XML Lattes e contingência automática para HTTP 429 via `openalex-snapshot.json` (`0b5a7ce`, `34f5dcf`); unificação em 4 abas executivas, barras estilo Few/Tufte e gaveta *Consultor PPG* (`ca65214`, `1977cd2`); destaque regional Tocantins (TO) com série real Crossref 2022–2026 (`273faf3`, `5dd16b0`).
- **Vitrine Diamante & Catálogo (`44bfdb1` → `8619196`):** Hero APC Zero, Bento Grid, `Ctrl+K`, busca facetada com pílulas rápidas, cards tabulares de 4 métricas, aba Nacionais com APC em R$, tokens 60-30-10 e barra flutuante de comparação com modal lado a lado (`Esc`).
- **Auditoria Pré-Submissão & Matchmaking Diamante (`4869d9c` → `4f4ff45`):** Motor de auditoria pré-submissão (`4869d9c`), correção de falsos positivos Diamante via DOAJ exigindo `apc_confirmado` (`b16575c`), normalização de resposta Workers AI (`bf4fdc0`), trava de domínio e cascata **Diamante → CAPES PADICT** (`0ecc7dc`), atualização semanal para **433 revistas** (`070da23`), card protagonista aberto no Hero com *Veredito Principal* e *Trilha Dupla* (`bfb4654`), exportação client-side de **Parecer em PDF A4** e compartilhamento WhatsApp (`cc878cb`, `16560b6`), mesclagem de 13 periódicos Diamante verificados via DOAJ/Crossref (`d8e5fbf`) e suporte a subdomínios, alerta de recusa, lista de 10 alternativas e aviso experimental (`4f4ff45`).

---

## 2. Decisões Arquiteturais sob a Ótica de Design Science Research (DSR)

| Decisão Arquitetural | Problema (Relevância) | Artefato (Design & Construção) | Avaliação (Rigor) | Comunicação |
| :--- | :--- | :--- | :--- | :--- |
| **Zero-Build Static Web App** | Custo de infraestrutura, dependência de backends pagos e barreira de manutenção acadêmica. | HTML5 + CSS3 + ES Modules nativos, JSON estático (`revistas.json`), `localStorage`, GitHub Pages + Actions. | Suíte nativa `node --test tests/*.test.mjs` (sem dependências externas) validando busca, elegibilidade, datas e sanitização. | `README.md`, `DOCUMENTACAO_TECNICA_RIGORATLAS_UFT.md` e `docs/historico/`. |
| **Rigor Epistemológico com `null`** | Sistemas de apoio à decisão frequentemente tratam campos ausentes como `0` ou `false`, gerando falsos positivos de gratuidade. | Campos ausentes mantidos como `null`; `evidenciasMetricas` com URL/fonte/ano; `maiorPercentil` calculado em runtime apenas sobre válidos (`criteria.js`). | Testes unitários em `tests/criteria.test.mjs` garantindo que filtros estritos não aprovem registros sem evidência numérica confirmada. | Pendências explícitas na UI (`criteria-ui.js`), `melhorias-2026-10-29.md` e fichas individuais. |
| **Desvinculação Institucional (24/11/2026)** | Risco jurídico de atribuir endosso oficial institucional e exposição à redistribuição de bases proprietárias (Scopus/WoS). | Remoção de vínculos UFT/PPGAD (`586017f`), desativação de downloads em massa (`979d879`), criação de `privacidade.html` e rodapé jurídico fixo. | Suíte automatizada `tests/compliance.test.mjs` validando ausência de downloads, independência institucional e conformidade LGPD. | `privacidade.html`, `MANUAL_COMPLETO_RIGORATLAS.md` e rodapé jurídico fixo. |
| **Auditoria DOAJ de APC** | Falsos positivos na classificação de periódicos "Diamante" (APC Zero) por metadados incompletos. | Integração com DOAJ API (`auditar_apc_base.py`) e exigência da flag `apc_confirmado` no front-end (`b16575c`), além da curadoria `curar_diamante_br_agro.py` (`d8e5fbf`). | Validação cruzada automática contra DOAJ e geração de `relatorio_auditoria_apc.md`. | Selos exclusivos Diamante/APC Zero na UI, tabela comparativa e parecer PDF. |
| **BI Executivo & Matchmaking Diamante** | Carência de visão agregada (CAPES PADICT, UFs, Lattes) e de triagem pré-submissão contra *desk rejection* e custos elevados. | Painel BI em 4 abas com parser XML Lattes e snapshot HTTP 429 (`34f5dcf`, `0b5a7ce`, `ca65214`); motor pré-submissão com cascata Diamante → CAPES PADICT e parecer PDF A4 (`4869d9c`, `bfb4654`, `16560b6`). | Contingência automática contra HTTP 429 (`9681ca8`), normalização de resposta Workers AI (`bf4fdc0`) e aviso experimental explícito (`4f4ff45`). | Gaveta *Consultor PPG*, Hero protagonista com *Veredito Principal*, lista de 10 alternativas e parecer PDF. |
