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

3. **Integridade e Trava Antipredatória:**
   - Novos registros automatizados via OpenAlex devem passar por validação no DOAJ ou lista de editoras acadêmicas confiáveis, entrando marcados como `"Em conferência"` sem inventar CiteScore ou JIF.
   - Após qualquer alteração em `assets/data/*.json`, executar `node --test tests/*.test.mjs` para validar elegibilidade, busca e conformidade.
