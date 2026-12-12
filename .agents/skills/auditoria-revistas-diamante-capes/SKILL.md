---
name: auditoria-revistas-diamante-capes
description: Audita e valida periódicos científicos para confirmar gratuidade real (Acesso Aberto Diamante, APC zero permanente) e elegibilidade no critério de percentil >= 50% da CAPES (Q1/Q2). Use sempre que o usuário pedir para buscar, curar, auditar ou validar revistas científicas gratuitas, sem taxa de publicação (APC), compatíveis com editais CAPES/PADICT ou para atualizar catálogos como o RigorAtlas.
---

# Auditoria de Revistas Diamante e CAPES

Valida em múltiplas camadas se periódicos científicos são realmente gratuitos para publicar (sem APC oculto ou isenção temporária) e se atingem o estrato Q1/Q2 (percentil >= 50%). Evita falsos positivos comuns quando se confia apenas no DOAJ.

## Quando Usar

- Ao buscar ou ampliar listas de revistas científicas com APC zero (Diamante).
- Ao auditar planilhas, catálogos JSON ou bancos de periódicos (ex.: RigorAtlas) para detectar cobranças ocultas.
- Ao verificar se periódicos atendem ao critério de percentil >= 50% da CAPES (Scopus CiteScore, SJR Q1/Q2 ou WoS JCR).

## Fluxo de Validação em 4 Camadas

### 1. Checagem Cruzada de Gratuidade (3 Fontes)

Nunca aprove um periódico como gratuito usando apenas o DOAJ, pois editoras comerciais frequentemente iniciam cobranças antes de o DOAJ atualizar o registro. Valide cada ISSN nas três fontes:

1. **DOAJ API** (`https://doaj.org/api/search/journals/issn:{issn}`): confirme `bibjson.apc.has_apc == false` e `bibjson.other_charges.has_other_charges == false`.
2. **OpenAlex API** (`https://api.openalex.org/sources/issn:{issn}`): verifique `is_oa == true` e `apc_usd` (`0` ou `null`). Se `apc_usd > 0`, encaminhe para revisão manual (pode ser cobrança real ou dado legado de antiga editora, como ocorreu em transições da SpringerOpen para sociedades científicas).
3. **SCImago JR CSV** (`https://www.scimagojr.com/journalrank.php?out=xls`): verifique se a coluna `Open Access Diamond` é `Yes`.

### 2. Quarentena Obrigatória para Editoras Comerciais

Se o `publisher` for uma editora comercial ou híbrida (`Elsevier`, `Springer`, `Nature`, `KeAi`, `Emerald`, `Oxford University Press`, `World Scientific`, `Wiley`, `Taylor & Francis`, `SAGE` ou `Wolters Kluwer`), não aprove apenas pelas APIs:

- Consulte a página oficial de *Fees and Funding*, *Open Access* ou *Instructions for Authors* da revista buscando termos como `waived until`, `hybrid`, `article publishing charge`, `USD`, `EUR` ou `GBP`.
- Para revistas da Elsevier, confira a tabela oficial pública de APCs (`article-publishing-charge.xlsx`).
- Se houver isenção com data de término, classifique como `Isenção Temporária (até DATA)` em vez de `Diamante`.
- Se cobrar APC em via aberta mantendo opção fechada, classifique como `Híbrida (cobra APC para OA)`.

### 3. Validação do Critério >= 50% da CAPES

Não deixe periódicos sem verificação de estrato na lista principal de aprovados:

- Cruze o ISSN ou eISSN com o CSV oficial do SCImago JR (`SJR Best Quartile`).
- Aprove como elegível apenas se o quartil for **Q1** (percentil 75% a 99%) ou **Q2** (percentil 50% a 74%), ou se houver comprovação equivalente de percentil >= 50% no Scopus CiteScore ou Clarivate JCR.
- Separe periódicos **Q3**, **Q4** ou **não indexados** (apenas DOAJ/SciELO/ESCI sem quartil) em aba ou lista distinta para não contaminar os títulos aprovados.

### 4. Higiene na Exportação para Planilhas (pt-BR)

- Ao gravar métricas decimais (como `2yr_mean_citedness` do OpenAlex) em CSV ou Google Sheets com localidade brasileira, formate com vírgula decimal ou envie como número puro via API para evitar que valores como `4.8` ou `8.11` sejam convertidos em datas.

## Armadilhas Comuns (Gotchas)

- **Defasagem do DOAJ:** Revistas recém-lançadas com isenção promocional (ex.: *Next Energy*, *Discover Plants*) mantêm `has_apc: false` no DOAJ mesmo após o fim do período gratuito.
- **Dados legados no OpenAlex:** Revistas que migraram de editoras pagas para sociedades científicas sem fins lucrativos (ex.: SBC) podem reter `apc_usd > 0` no OpenAlex; confirme sempre no site atual da revista.
- **Queda de quartil entre ciclos:** Um periódico pode ter tido percentil >= 50% em ciclo anterior e cair para Q3/Q4 no SCImago vigente; sempre registre a data e a fonte da última auditoria.
