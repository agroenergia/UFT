# RigorAtlas — Portal independente de apoio à publicação científica

Projeto estático, independente e sem fins lucrativos voltado para pesquisadores e estudantes consultarem, filtrarem, auditarem manuscritos e compararem periódicos científicos.

**Desenvolvimento e pesquisa:** Michael Oliveira (`mdqmichael@gmail.com`) e Neiber Garcia  
**Orientação acadêmica:** Prof. Dr. Guilherme Benko Siqueira

> **Independência institucional:** o RigorAtlas não possui vínculo institucional, representação oficial, patrocínio ou endosso de universidades, programas de pós-graduação, órgãos públicos ou editoras científicas.

## Números Atuais da Base (`assets/data/revistas.json` — 12/12/2026)
- **483** periódicos científicos catalogados
- **410** indexados na **Scopus®**
- **357** indexados na **Web of Science™**
- **334** com cobertura confirmada em **Acordos CAPES PADICT (Read & Publish)**
- **74** periódicos **Diamante auditados (`apcBRL: 0`, `apc_confirmado: true`, fora de quarentena comercial e com ≥ 50% ou alto impacto OpenAlex `2yr >= 2.0 / H >= 25`)**
- **32** itens no **Checklist de Submissão** (`assets/data/checklist.json`: 29 pré-submissão + 3 pós-envio)

## Estrutura
- `index.html` — Matchmaking protagonista (Veredito Principal + Trilha Dupla Diamante/CAPES), catálogo completo, comparador, FAQ e documentação jurídica fixa.
- `apresentacao.html` — Painel Executivo BI (gestão CAPES PADICT, auditoria DOAJ ao vivo, parser XML Lattes e séries históricas).
- `privacidade.html` — Política de Segurança, Independência Institucional, Direitos, Regras de Uso, APIs, IA, Scopus®, Web of Science™ e LGPD.
- `ficha-revista.html` — Ficha detalhada individual de cada periódico.
- `checklist.html` — Checklist interativo online (32 itens: 29 pré-submissão + 3 pós-envio).
- `sobre.html` — Metodologia editorial, fontes de indicadores e governança.
- `assets/css/style.css` & `assets/css/apresentacao.css` — Estética multidisciplinar limpa (fundo branco, tipografia preta de alto contraste).
- `assets/js/` — Matchmaking (`pre-submission-audit.js`), parecer pontual em PDF (`audit-export.js`), busca/filtros (`app.js`), Painel BI (`apresentacao-bi.js`) e assistente (`openalex-chat.js`).
- `assets/data/revistas.json` — Catálogo editorial auditado.
- `scripts/` — Rotinas automatizadas de ampliação semanal (OpenAlex/DOAJ) e auditoria trimestral de Acordos CAPES.
- `tests/` — Suíte automatizada de testes (`node --test tests/*.test.mjs`).

## Segurança, APIs e LGPD
- **Sem exportação em massa da base:** downloads em massa de planilhas/catálogos (`.xlsx`, `.csv` do catálogo completo) permanecem desativados; apenas a emissão pontual do parecer individual de auditoria pré-submissão em PDF A4 (`audit-export.js`) é executada 100% client-side.
- **APIs públicas abertas:** Crossref REST API (com `mailto`), OpenAlex (CC0 1.0), DOAJ (CC0 1.0), ORCID Public API (CC0/ToS) e NCBI PubMed E-utilities (`tool=RigorAtlas`).
- **Resiliência do Gateway IA:** em caso de timeout ou `HTTP 429`, a heurística local assume sem exibir erro ao usuário.
- Nunca coloque senhas, tokens ou chaves de API diretamente no repositório.

## GitHub Pages e Testes
```bash
node --test tests/*.test.mjs
```
