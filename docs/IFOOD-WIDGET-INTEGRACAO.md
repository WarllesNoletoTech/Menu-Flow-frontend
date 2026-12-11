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
| PATCH `/:restaurantId/integrations/ifood-widget` | SUPER_ADMIN | `merchantId`, `storeName`, `enabled`, `pdvEnabled` e `revision`. Para remover, envie somente `unlink: true`, `enabled: false` e `revision` |
| GET `/me/ifood-widget` | RESTAURANT_ADMIN | Loja determinada pela sessão validada, vínculo e configuração pública |
| GET `/me/ifood-orders` | RESTAURANT_ADMIN | Até 30 pedidos do vínculo atual, somente leitura, sem dados pessoais do cliente |

## Lojista e autorização

Em **Configurações → Integração iFood**, confira a loja e o Merchant ID. Com as duas habilitações, abra o widget no painel e autorize a loja no Portal do Parceiro. A autenticação, o chat, as notificações e o acompanhamento pertencem ao iFood. Bloqueadores de cookies ou scripts podem afetar o acesso. O Menu Flow não lê conversas, não envia mensagens automáticas e não conecta a IA do WhatsApp ao chat.

O painel consulta o vínculo ao entrar, ao recuperar o foco ou a conexão e a cada minuto com a página visível. Uma falha na consulta oculta o widget. A instância é reservada a uma única identidade por documento. Se o Widget ID ou o vínculo mudar durante a sessão, recarregue o painel para iniciar uma nova instância. Uma trava permite apenas uma aba por origem e perfil. Use perfis de navegador separados para lojas diferentes. A trava não coordena domínios distintos nem substitui as permissões do iFood.

O símbolo branco em fundo vermelho é uma decoração do Menu Flow sobre o botão compacto, baseada no [Simple Icons v13](https://www.npmjs.com/package/simple-icons) (CC0). Não captura cliques nem altera o conteúdo, os estilos ou a autenticação do iframe. Se o formato do widget não for reconhecido ou ele estiver expandido, prevalece a interface oficial.

## Recebimento de pedidos em homologação

O PDV do Menu Flow é independente do widget e do Logistics da Rappidex. Use uma aplicação própria **Centralizado (SaaS) → PDV** com acesso a eventos e detalhes de pedidos. Os dados de acesso vêm do Portal do Desenvolvedor do iFood. Não use o Widget ID, o Merchant ID nem as credenciais da Rappidex como credenciais OAuth.

### Heroku e Vercel

Em **Heroku → aplicativo da API → Settings → Config Vars**, configure somente no servidor as três variáveis abaixo.

| Variável | Valor |
| --- | --- |
| `IFOOD_PDV_ENABLED` | `false` por padrão. Mude para `true` apenas no ambiente de homologação com as lojas de teste autorizadas. |
| `IFOOD_CLIENT_ID` | Client ID da aplicação PDV centralizada do Menu Flow |
| `IFOOD_CLIENT_SECRET` | Client Secret da mesma aplicação, mantido no Heroku |

Nenhuma variável nova é necessária no Vercel. Não use o prefixo `NEXT_PUBLIC_` em credenciais. O token é solicitado e renovado pelo backend. Não é preciso configurar webhook neste modo.

1. Use um ambiente de homologação com banco separado, uma aplicação própria e um lojista autorizado pelo iFood. Confira a habilitação de polling na aplicação e o acesso aos pedidos do Merchant ID.
2. Em **Administração → Integrações → iFood → Editar vínculo**, marque **Permitir consulta de pedidos iFood em homologação** e salve. A opção inicia desligada. O widget continua independente. A edição do Merchant ID desmarca a opção no formulário.
3. Envie um novo pedido de teste pelo iFood. Em **Empresa → Pedidos**, confira o painel de consulta, os itens, o total e os eventos. A listagem limita-se aos 30 pedidos mais recentes criados desde a habilitação do vínculo. Desativar a consulta ou desvincular a loja interrompe o acesso. Ao reativar, uma nova janela de consulta começa.
4. Confira reenvios, perda de rede, cancelamentos, outra loja e o histórico no Logistics. Para pausar todas as consultas, use `IFOOD_PDV_ENABLED=false`. A autorização externa continua sob controle do iFood.

O backend consulta eventos a cada 30 segundos. Valida a correspondência do merchant no evento e nos detalhes do pedido, guarda um resumo pelo par Merchant ID e ID original e reconhece eventos suportados somente após persistência. Esse reconhecimento técnico não aceita o pedido. A API não envia dados pessoais dos clientes para esse painel. A tela consulta o banco a cada 15 segundos com a página visível e ao recuperar conexão ou foco. A fila normal também reage ao socket e à reconexão.

**Limites.** A consulta é experimental. Um estado local habilitado não confirma acesso à API. O resumo não substitui a comanda completa nem o Gestor de Pedidos. Eventos não suportados, pedidos anteriores à ativação e dados inconsistentes ficam sem reconhecimento. Valide o contrato e os limites de polling com o iFood antes da produção. Não compartilhe este consumidor de eventos com outro sistema. O recebimento não cria um pedido operacional no Menu Flow, não aciona impressão, cobrança, aceite, cancelamento, repasse ou segunda entrega. O despacho continua na Rappidex. A conciliação operacional com o Logistics por ID original permanece pendente.

## Validação

Use Node 22. Na raiz, execute `npm run build` e `MONGOD_BINARY=/caminho/absoluto/mongod node scripts/phase1/with-local-mongo.cjs npm run test:ia360`. O script monta um replica set descartável. O teste de PDV usa HTTP local, guardas reais, MongoDB e respostas simuladas do iFood. A homologação externa do SDK e da API de pedidos requer o [Portal do Desenvolvedor](https://developer.ifood.com.br/) e estabelecimentos autorizados.
