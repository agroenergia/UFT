---
trigger: model_decision
description: Acionar após alterações em arquivos HTML, CSS ou JS de interface (index.html, apresentacao.html, checklist.html, ficha-revista.html, assets/js/*.js, assets/css/*.css) para validar visualmente no navegador sandbox.
---

# Regra: Validação de Interface e Acessibilidade no Navegador Sandbox

Após qualquer alteração no front-end do RigorAtlas:

1. **Subir Servidor Estático Local:**
   - Servir a raiz do projeto via HTTP local (ex.: `python -m http.server`) para garantir carregamento correto de ES Modules (`<script type="module">`) e `fetch('./assets/data/revistas.json')`.

2. **Inspeção via Subagente `browser` (Chromium):**
   - Verificar carregamento limpo de `index.html`, `apresentacao.html`, `checklist.html`, `sobre.html` e `privacidade.html` sem erros no console (`console.error` ou falhas de rede inesperadas).
   - Validar responsividade (desktop e viewport mobile) e ausência de sobreposição de barras flutuantes.
   - Conferir atributos ARIA (`aria-live`, `role`, `aria-expanded`), operação do módulo de acessibilidade (`accessibility.js`: Conforto Visual, Modo Foco, Alto Contraste e síntese de voz `Web Speech API`) e consistência visual dos contadores exibidos com `assets/data/revistas.json`.
