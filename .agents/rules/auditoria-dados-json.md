---
trigger: glob
globs:
  - assets/data/*.json
  - scripts/*.py
  - auditar_apc_base.py
  - curar_diamante_br_agro.py
---

# Regra: Auditoria de Dados JSON e Scripts de Curadoria

Sempre que modificar ou gerar arquivos em `assets/data/*.json` ou scripts Python de ingestão/auditoria:

1. **Validação de Schema e Campos Nulos:**
   - Garantir que `assets/data/revistas.json` mantenha o objeto raiz com `atualizadoEm` (`YYYY-MM-DD`), `fontesIndicadores` e o array `revistas`.
   - Campos métricos ausentes (`percentilCiteScore`, `percentilJif`, `percentilH`, `apcBRL`, `prazoPublicacaoDias`) devem ser `null`, nunca `0` ou string vazia para indicar ausência.
   - Periódicos classificados como Diamante devem possuir explicitamente `apcBRL: 0` e `apc_confirmado: true`.

2. **Prevenção contra Duplicidade (ISSN / eISSN):**
   - Antes de inserir ou mesclar novos periódicos, normalizar `issn` e `eissn` (formato `XXXX-XXXX`, maiúsculo) e rejeitar duplicatas exatas no conjunto `revistas`.
   - Manter registro de backup ou log auditável (`atualizacoes-log.json` / relatório de auditoria) indicando quantos registros entraram, quantos foram atualizados e quais permanecem `"Em conferência"`.

3. **Integridade, Quarentena Comercial e Trava ≥ 50% (Skill `auditoria-revistas-diamante-capes`):**
   - Aplicar obrigatoriamente a checagem em 4 camadas: (1) DOAJ (`has_apc: false`, `has_submission_charge` != true, `has_other_charges` != true), (2) OpenAlex (`apc_usd` = 0 ou `null`), (3) **Quarentena Comercial** (nunca aprovar automaticamente Elsevier, Springer, Nature, KeAi, Emerald, Oxford, Wiley, Taylor & Francis, SAGE, Wolters Kluwer ou World Scientific sem conferência manual da página de *Fees*), e (4) **Corte de Qualidade ≥ 50% / Alto Impacto** (`maiorPercentil >= 50`, `SJR Q1/Q2`, ou `openAlexMean2yr >= 2.0` / `openAlexHIndex >= 25`).
   - Nunca deixar periódicos `< 50%` (Q3/Q4) ou sem verificação de impacto na lista principal Diamante.
   - Após qualquer alteração em `assets/data/*.json`, executar `node --test tests/*.test.mjs` para validar elegibilidade, busca e conformidade.
