# Desvinculação iFood / Rappidex

- O backend do Rappidex deve ser publicado primeiro (PR #15). Um pedido com vínculo histórico só libera despacho direto após resposta autenticada DESVINCULADO para o mesmo merchant, orderId e deliveryId. Respostas 404, falhas e respostas genéricas found:false não removem um vínculo existente.
- O sincronizador recupera automaticamente pedidos antigos sem data de retry, mantém a autorização por estabelecimento e atualiza o painel. A remoção não é cancelamento no iFood; o histórico logístico continua no Rappidex.
- Pedidos identificados oficialmente como teste ou lojas exclusivamente de homologação configuradas com IFOOD_HOMOLOGATION_MERCHANT_IDS (mesma lista nos dois backends) usam ISOLATE_TEST, nunca READY. Não use UUID de loja real nessa lista. A lista não concede permissão PDV.
- Para o pedido #1358: após publicar as duas PRs, conferir que a integração iFood da loja foi desligada no Rappidex, que a corrida está sem atribuição/movimentação e que o painel mostra Desvinculado · sem corrida. Clicar em Saiu para entrega somente após a confirmação. O evento DISPATCHED do iFood é a evidência final.
- Se a corrida já estiver atribuída, tiver sido despachada ou possuir operações externas pendentes, nenhuma transferência automática é feita. Deve ser regularizada pela administração.
- Antes de publicar: executar build, testes e homologação com dados isolados. Não houve alterações de produção, banco ou configurações.
