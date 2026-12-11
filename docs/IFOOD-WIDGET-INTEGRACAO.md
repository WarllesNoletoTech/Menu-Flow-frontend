# iFood Widget (chat oficial) — fase 1

## Objetivo
Permitir que cada lojista autenticado acesse o chat oficial iFood no painel Menu Flow, sem alterar o processamento de pedidos ou a integração Logistics do Rappidex.

## Configuração
1. Widget oficial **Menu Flow - Atendimento iFood** criado em 11/12/2026, identificador público `e319f326-d9b7-44d8-85b3-432be95e73df` (registrado pelo proprietário no Developer Portal).
2. O frontend usa este ID por padrão. Opcionalmente, `NEXT_PUBLIC_IFOOD_WIDGET_ID=<outro-widget-id>` pode substituí-lo no Vercel (por ambiente). Não coloque client secrets no frontend.
3. No Menu Flow, abra **Administração → Integrações → Configurar iFood**.
4. Informe o **merchant UUID** correspondente a cada estabelecimento Menu Flow e marque **Widget habilitado**. O UUID está no Portal do Parceiro iFood em **Minha loja → Loja**.
5. O lojista acessa o painel e autoriza o widget no Portal do Parceiro na primeira utilização.

## Garantias / limites
- A associação só pode ser alterada pelo superadministrador. IDs de merchant são validados como UUID; índice único impede vincular o mesmo merchant a duas lojas.
- O script é injetado apenas na área autenticada do lojista e inicializa somente após carregar os dados válidos da loja.
- O widget suporta chat, notificações e acompanhamento por intermédio da interface oficial iFood. O Menu Flow **não lê** o conteúdo dessas conversas nem envia mensagens através da API do widget.
- A API de pedidos iFood (PDV), conciliação, cardápio e o espelhamento do Rappidex **não fazem parte desta etapa** e exigem homologação e testes independentes.
- A API do widget não suporta diferentes merchants em abas simultâneas do mesmo navegador. O usuário deve autorizar lojas no navegador conforme exigido pelo iFood.
- A sessão do widget é gerida pelo iFood e pode precisar de renovação após sete dias sem uso. Bloqueadores de cookies de terceiros podem afetar a autorização.
- Faça um teste em homologação com dois lojistas, um merchant por loja, inclusive login/logout e mudança de loja. Não compartilhe máquinas entre lojas diferentes sem validar sessões.
- Se houver CSP personalizada, permita recursos necessários do domínio `*.ifood.com.br` de forma restrita.
- O widget oficial já está cadastrado. Ainda é obrigatório vincular o **merchant UUID** de cada restaurante e autorizar o primeiro acesso no Portal do Parceiro.

Documentação: https://developer.ifood.com.br/en-US/docs/food/guides/solutions/widget
