# Central de Integrações e widget oficial do iFood

## Configuração pelo superadministrador

1. Abra **Administração → Integrações → iFood** em `/admin/integracoes?aba=ifood`. O endereço antigo `/admin/integracoes/ifood` redireciona para essa seção.
2. Confira **Menu Flow - Atendimento iFood**, o Widget ID público e a habilitação global. Clique em **Salvar configurações**. Desativar globalmente conserva os vínculos e as preferências locais.
3. Em **Estabelecimentos vinculados**, clique em **Cadastrar vínculo**. Busque a loja por nome, cidade ou ID e confira o identificador do Menu Flow. Use apenas lojas já existentes no iFood.
4. Informe o nome administrativo e o **Merchant ID** obtido em **Minha loja → Loja** no Portal do Parceiro. Confira a correspondência com o lojista antes de habilitar o widget. A validação do UUID não verifica a titularidade.
5. Para pausar uma loja, edite o vínculo, desmarque a habilitação e salve. O Merchant ID continua reservado. **Desvincular** exige confirmação, remove a associação local e libera o ID. A ação não exclui a loja nem revoga a sessão no iFood.

## Precedência e instalação

O backend guarda uma configuração global em `IfoodWidgetConfig`, chave única `global`. Até a primeira gravação, o frontend usa `NEXT_PUBLIC_IFOOD_WIDGET_ID` se preenchida no build, ou o ID público cadastrado `e319f326-d9b7-44d8-85b3-432be95e73df`. A configuração persistida prevalece, inclusive quando desativada. Somente uma resposta autenticada com `config: null` permite o valor anterior. Erros de rede, dados incompletos ou IDs inválidos não autorizam inicialização.

O painel dispensa alterações no Vercel para novos lojistas. Nunca coloque tokens, client secrets ou credenciais do PDV no frontend. O nome serve para identificação administrativa. Alterações no painel não modificam o cadastro no iFood.

- Use Node 22 e MongoDB Atlas ou replica set, como nos demais fluxos transacionais do Menu Flow. Atualize API e frontend em conjunto. Clientes antigos devem recarregar o painel.
- Não há migração que regrave restaurantes. Os campos anteriores de `Restaurant` e o índice único parcial de `ifoodWidgetMerchantId` são preservados. Vínculos antigos começam na revisão zero e podem aparecer sem nome ou data até a primeira edição.
- Mudanças e registros em `AuditLog` são gravados na mesma transação. As alterações exigem a revisão lida. Em HTTP 409, confira duplicidade ou recarregue a versão atual antes de editar. Após uma falha de rede, consulte o estado salvo antes de repetir.
- Use HTTPS e um navegador com Web Locks. Caso use CSP, autorize o script oficial `https://widgets.ifood.com.br/widget.js` e os recursos do iFood exigidos pelo guia oficial.

## Contrato HTTP

| Rota em `/restaurants` | Acesso | Uso |
| --- | --- | --- |
| GET `/integrations/ifood-widget/config` | SUPER_ADMIN | Configuração pública persistida ou `config: null` |
| PATCH `/integrations/ifood-widget/config` | SUPER_ADMIN | `name`, `widgetId`, `enabled`, `revision` |
| GET `/integrations/ifood-widget` | SUPER_ADMIN | Lojas e estado dos vínculos |
| PATCH `/:restaurantId/integrations/ifood-widget` | SUPER_ADMIN | `merchantId`, `storeName`, `enabled`, `pdvEnabled`, `pdvManageAll` e `revision`. Para remover, envie somente `unlink: true`, `enabled: false` e `revision` |
| GET `/me/ifood-widget` | RESTAURANT_ADMIN | Loja determinada pela sessão validada, vínculo e configuração pública |
| GET `/integrations/ifood-orders` | SUPER_ADMIN | Consulta de pedidos dos vínculos ativos por grupo, cidade, estado, período e página. Inclui o nome do estabelecimento. |
| GET `/me/ifood-orders` | RESTAURANT_ADMIN | Pedidos do vínculo atual. Sem filtros, mantém os últimos 30. Com grupo, devolve página, contadores e ações permitidas. |
| GET `/me/ifood-orders/:orderId/cancellation-reasons` | RESTAURANT_ADMIN | Motivos retornados pelo iFood para o pedido autorizado da loja |
| POST `/me/ifood-orders/:orderId/actions` | RESTAURANT_ADMIN | Envia o comando manual autorizado com `action`, `eventId` e, ao cancelar, `cancellationCode` |

## Lojista e autorização

Em **Integrações → iFood** (`/empresa/integracoes`), confira a loja e o Merchant ID. A página centraliza a autorização do widget e o diagnóstico de conectividade do PDV. Use **Testar conexão** para consultar a autenticação, o acesso ao estabelecimento, o status operacional e as evidências disponíveis do recebimento de eventos. O status depende da resposta real do iFood e das permissões do aplicativo. A tela de Pedidos continua reservada à operação dos pedidos, inclusive os do iFood. Com as duas habilitações, abra o widget no painel e autorize a loja no Portal do Parceiro. A autenticação, o chat, as notificações e o acompanhamento pertencem ao iFood. Bloqueadores de cookies ou scripts podem afetar o acesso. O Menu Flow não lê conversas, não envia mensagens automáticas e não conecta a IA do WhatsApp ao chat.

O painel consulta o vínculo ao entrar, ao recuperar o foco ou a conexão e a cada minuto com a página visível. Uma falha na consulta oculta o widget. A instância é reservada a uma única identidade por documento. Se o Widget ID ou o vínculo mudar durante a sessão, recarregue o painel para iniciar uma nova instância. Uma trava permite apenas uma aba por origem e perfil. Use perfis de navegador separados para lojas diferentes. A trava não coordena domínios distintos nem substitui as permissões do iFood.

O Menu Flow identifica o botão visível no canto inferior direito mesmo quando o iFood troca ou redimensiona o quadro após a autorização. O símbolo branco em fundo vermelho é uma decoração baseada no [Simple Icons v13](https://www.npmjs.com/package/simple-icons) (CC0). Não captura cliques nem altera o conteúdo, os estilos ou a autenticação do iframe. Se o formato do widget não for reconhecido ou ele estiver expandido, prevalece a interface oficial.

## Recebimento de pedidos em homologação

O PDV do Menu Flow é independente do widget e do Logistics da Rappidex. Use uma aplicação própria **Centralizado (SaaS) → PDV** com acesso a eventos e detalhes de pedidos. Os dados de acesso vêm do Portal do Desenvolvedor do iFood. Não use o Widget ID, o Merchant ID nem as credenciais da Rappidex como credenciais OAuth.

### Heroku e Vercel

Em **Heroku → aplicativo da API → Settings → Config Vars**, configure somente no servidor as variáveis abaixo.

| Variável | Valor |
| --- | --- |
| `IFOOD_PDV_ENABLED` | `false` por padrão. Mude para `true` apenas no ambiente de homologação com as lojas de teste autorizadas. |
| `IFOOD_EVENT_MODE` | `polling` por padrão. Escolha `webhook` ao configurar o envio de eventos no iFood. Um valor inválido desativa o PDV. |
| `IFOOD_CLIENT_ID` | Client ID da aplicação PDV centralizada do Menu Flow |
| `IFOOD_CLIENT_SECRET` | Client Secret OAuth da aplicação PDV, mantido no Heroku |
| `IFOOD_WEBHOOK_SECRET` | Opcional. Informe o `clientSecret` da tela de webhook se for diferente do segredo OAuth. Quando preenchido, somente ele valida assinaturas. |

Nenhuma variável nova é necessária no Vercel. Não use o prefixo `NEXT_PUBLIC_` em credenciais. O backend obtém e renova o token.

### Escolha do recebimento

- **Polling**. Se a loja já recebe pedidos, mantenha a configuração atual. Sem `IFOOD_EVENT_MODE`, o servidor continua consultando o iFood a cada 30 segundos. Ele reconhece os eventos suportados após conferir a persistência.
- **Webhook**. Após publicar o backend, configure `IFOOD_EVENT_MODE=webhook` no Heroku e cadastre o destino HTTPS no aplicativo PDV do Menu Flow no iFood Developer. Coordene a mudança no mesmo período de teste, com o Gestor aberto. Esse modo desliga a consulta periódica de eventos do iFood.

```text
POST https://menuflow-4b754a422fe3.herokuapp.com/integrations/ifood/webhook
```

No iFood Developer, clique em **Testar conexão**. Acessar a URL no navegador faz um GET informativo. O teste real envia um POST com JSON e assinatura hexadecimal `X-IFood-Signature`, calculada com HMAC-SHA256 sobre o corpo original. O backend usa `IFOOD_WEBHOOK_SECRET` quando preenchido e `IFOOD_CLIENT_SECRET` nos demais casos. Nunca envie o segredo em URLs, capturas de tela ou logs. Em caso de exposição, renove a credencial e atualize o Heroku.

O `KEEPALIVE` geral assinado recebe HTTP 202 sem corpo quando não há lista de lojas. Com uma lista de `merchantIds`, o servidor responde somente com os IDs solicitados que correspondem a lojas ativas com PDV habilitado. Nenhum desses testes cria pedidos.

Se houver falha, confira no log do Heroku a linha `method=POST path="/integrations/ifood/webhook"` no horário do teste. O status 400 indica corpo inválido, 401 indica assinatura ausente ou divergente e 503 indica modo inativo, configuração incompleta ou indisponibilidade. Confirme a URL completa em caso de 404.

O HTTP 202 confirma o recebimento técnico. Para pedidos elegíveis, a resposta aguarda a persistência da referência do evento. Eventos fora do vínculo, anteriores à ativação ou sem status suportado são ignorados. A fila usa Merchant ID e ID do evento para deduplicação. O servidor tenta buscar os detalhes até dez vezes, com intervalos crescentes. Após sucesso, revogação ou esgotamento das tentativas, as referências expiram em sete dias. Confira os avisos de falha nos logs do Heroku. O servidor confere o vínculo e o merchant dos detalhes antes de salvar o resumo pelo par Merchant ID e ID do pedido.

Para voltar à consulta periódica, reative o polling do aplicativo iFood e defina `IFOOD_EVENT_MODE=polling`. Eventos já gravados na fila ainda serão processados enquanto o PDV estiver ativo. Para pausar ambos os modos e ocultar o canal no painel, use `IFOOD_PDV_ENABLED=false`.

### Conferência com a loja e o usuário de teste

1. Use uma aplicação própria autorizada para a loja de teste e ambiente de homologação com banco separado. Em **Administração → Integrações → iFood → Editar vínculo**, confira o UUID do merchant e marque **Habilitar o PDV iFood em homologação**. Com o PDV ativo, marque **Gerenciar todos os pedidos desta loja pelo PDV** apenas no vínculo da loja de teste para testar pedidos sem a marca de teste. Salve sem desligar o PDV. Desativar e reativar inicia uma nova janela de consulta.
2. Entre como lojista em **Empresa → Pedidos**. Gere um novo pedido de teste no iFood Developer e procure pelo número em **Para aceitar**. Confira o selo iFood, os itens e o total. A indicação de pedido de teste depende de `test: true` nos detalhes do iFood.
3. Clique em **Aceitar pedido** no Menu Flow e confira a mudança no Gestor. Em outro pedido, use **Recusar pedido**, selecione um motivo do iFood e confirme. Confira a passagem para **Em andamento**, **Finalizados** ou **Cancelados**. O painel recebe um aviso por socket sem dados do pedido e também atualiza a cada 15 segundos com a página visível, ao recuperar o foco ou a conexão.
4. Confira as origens **Cardápio digital** (`WEB`) e **IA do WhatsApp** (`AI`) em pedidos criados pelos canais correspondentes. Pedidos de mesa e registros sem origem declarada têm rótulo próprio. A busca por origem considera os cartões carregados. Números iguais em canais distintos continuam separados.
5. Valide reenvios, outra loja, perda de conexão e o histórico da Rappidex. Em **Administração → Pedidos**, o superadministrador acompanha os pedidos do iFood em modo de leitura. Somente o lojista vinculado recebe as ações permitidas. O painel de funcionários, a impressão e a cobrança permanecem independentes.

O ADM e a loja combinam os pedidos locais e do iFood por data e somam os contadores por grupo. Cada canal é consultado separadamente. Ao mudar de grupo, cidade ou período, o painel descarta as respostas anteriores. Ao voltar para a aba do navegador, as páginas visíveis são consultadas novamente. O socket avisa a loja e o superadministrador sem incluir dados do pedido.

A consulta agrupada usa `GET /restaurants/me/ifood-orders` com `group` (`pending`, `in_progress`, `completed`, `cancelled`), `page` e `limit` de até 50 itens por página. O intervalo `start` e `end` em `YYYY-MM-DD` filtra os eventos finais no fuso do estabelecimento. Os pedidos em aberto independem do período.

### Permissão de gestão no Menu Flow

Somente o lojista autenticado da loja vinculada pode enviar comandos. O superadministrador define o alcance da gestão para cada vínculo. Essa permissão é local. A autorização da aplicação no iFood continua obrigatória.

- Com a permissão padrão, o lojista pode gerenciar pedidos identificados pela API do iFood com `test: true`. Se a marcação estiver ausente ou for falsa, o cartão indica **Somente leitura**.
- Ao marcar **Gerenciar todos os pedidos desta loja pelo PDV** (`pdvManageAll: true`), o superadministrador permite ações em todos os pedidos elegíveis desse Merchant ID, **inclusive pedidos reais**. Durante a homologação, use exclusivamente o UUID da loja de teste exibido no iFood Developer. Nenhum pedido recebe o selo de teste por causa dessa permissão.
- O controle vale também para pedidos em aberto já recebidos no vínculo atual. Não é preciso recriar o vínculo nem mudar variáveis no Heroku ou no Vercel. Desmarcar a opção devolve a permissão padrão. Trocar o Merchant ID, desativar o PDV ou desfazer o vínculo remove a autorização anterior.
- O servidor verifica o vínculo, o evento e a etapa antes de enviar o comando. O histórico de auditoria registra as mudanças de permissão e as tentativas de envio. Para conferir, gere um pedido novo e acompanhe a resposta no Gestor e no Menu Flow. Um HTTP 202 do webhook só confirma o recebimento do evento.

### Ações disponíveis por etapa

| Etapa no Menu Flow | Ações manuais no iFood |
| --- | --- |
| Recebido | Aceitar (`confirm`) ou solicitar cancelamento com motivo |
| Confirmado | Iniciar preparo (`startPreparation`) ou solicitar cancelamento |
| Em preparo | **Marcar como pronto** (`readyToPickup`) para entrega própria, entrega iFood ou retirada. Também é possível solicitar cancelamento. |
| Pronto | Em entrega própria com saída manual disponível, usar **Saiu para entrega** (`dispatch`) somente após a coleta. Se a Rappidex acompanha a entrega aceita pelo PDV, aguardar a atualização da coleta. Na entrega iFood, acompanhar os eventos. |
| Pronto para retirada | Aguardar o cliente. A retirada não aciona um entregador. |
| Saiu para entrega, concluído ou cancelado | Acompanhar os eventos do iFood |

**Coleta e iFood Logistics**

Para entrega própria recebida via iFood Logistics, vincule a mesma empresa da Rappidex ao ID do restaurante Menu Flow e ao UUID do merchant iFood. Ative as duas integrações na Rappidex. O nome da loja não define a origem do pedido.

- **Aceite pelo Menu Flow.** A Rappidex importa a corrida em **Aguardando liberação**. O PDV envia `readyToPickup` ao marcar **Pronto**. O servidor solicita a liberação da mesma corrida para **Livres** somente depois do aceite e do aviso de pronto enviados com sucesso pelo PDV e do evento `READY_TO_PICKUP` do iFood. A liberação não atribui um entregador e não registra saída.
- **Aceite pelo Gestor.** A Rappidex mantém a configuração da loja. O Menu Flow apenas consulta a corrida, mesmo que o aviso de pronto seja feito depois pelo PDV. Pedidos em andamento anteriores à atualização não recebem um aceite retroativo.
- **Entrega iFood ou retirada.** O PDV avisa o iFood. A coleta parceira é coordenada pelo iFood. Não há liberação na Rappidex.
- **Acompanhamento.** Os cartões do lojista e do administrador exibem a etapa da Rappidex separada do status oficial do iFood. O servidor consulta a corrida ativa em intervalos de cerca de 10 a 13 segundos em condições normais. Alterações rápidas podem aparecer juntas. A consulta termina na finalização ou no cancelamento da entrega, 30 minutos após o encerramento no iFood ou após 24 horas sem eventos. Os pedidos de cardápio digital e IA do WhatsApp continuam pelo retorno autenticado `POST /integrations/rappidex/status`.

**Configuração dos servidores**

Use `RAPPIDEX_API_URL` e `RAPPIDEX_INTEGRATION_SECRET` no backend Menu Flow. Use `MENUFLOW_API_URL` e `MENUFLOW_INTEGRATION_SECRET` no backend Rappidex. As URLs apontam aos respectivos servidores de destino e os segredos precisam coincidir. Não há variável nova para a Vercel. As rotas internas `POST /integrations/rappidex/ifood/origin` no Menu Flow e `POST /api/integrations/menuflow/ifood/sync` na Rappidex usam essa autenticação. O webhook cadastrado no iFood continua igual.

Se **Sem tempo de preparo** estiver ativo, a Rappidex consulta a origem no Menu Flow antes de aplicar a preferência da loja. Se a consulta falhar ou o aceite ainda não estiver confirmado, a preferência original prevalece e a corrida pode ir direto para Livres. Para manter a espera mesmo durante indisponibilidade, deixe essa opção desligada na loja de teste. Isso também afeta os pedidos do Gestor nessa loja.

Na homologação, use pedidos de teste com entrega própria e entrega iFood. Confira o aviso no Gestor e se a coleta foi liberada uma única vez no operador responsável. Se o iFood recusar o aviso ou se o Logistics não liberar a corrida existente, verifique o pedido no Gestor e na Rappidex antes de prosseguir. Não informe a saída para tentar chamar o entregador.

A recusa usa `requestCancellation` e o servidor confere o código consultando os motivos atuais no iFood. O envio registra a tentativa no histórico de auditoria e bloqueia novos comandos para o mesmo evento por até 90 segundos. Um novo evento libera a etapa seguinte. O status muda pelo evento do iFood, inclusive na conclusão. Em caso de timeout, consulte o Gestor antes de tentar novamente. O backend não reenvia comandos automaticamente. A aplicação precisa de autorização do iFood para as ações correspondentes.

### Validação

Use Node 22. Na raiz, execute `npm run build` e `MONGOD_BINARY=/caminho/absoluto/mongod node scripts/phase1/with-local-mongo.cjs npm run test:ia360`. O script monta um replica set descartável. Os testes de PDV usam HTTP local, autenticação, MongoDB e respostas simuladas do iFood. A homologação externa exige validar o envio e a assinatura, o KEEPALIVE e as transições com o [Portal do Desenvolvedor](https://developer.ifood.com.br/) e estabelecimentos autorizados. A autorização da aplicação e a homologação formal dependem do iFood.
