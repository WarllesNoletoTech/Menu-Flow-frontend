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
| PATCH `/:restaurantId/integrations/ifood-widget` | SUPER_ADMIN | `merchantId`, `storeName`, `enabled`, `revision`. Para remover, envie somente `unlink: true`, `enabled: false` e `revision` |
| GET `/me/ifood-widget` | RESTAURANT_ADMIN | Loja determinada pela sessão validada, vínculo e configuração pública |

## Lojista e autorização

Em **Configurações → Integração iFood**, confira a loja e o Merchant ID. Com as duas habilitações, abra o widget no painel e autorize a loja no Portal do Parceiro. A autenticação, o chat, as notificações e o acompanhamento pertencem ao iFood. Bloqueadores de cookies ou scripts podem afetar o acesso. O Menu Flow não lê conversas, não envia mensagens automáticas e não conecta a IA do WhatsApp ao chat.

O painel consulta o vínculo ao entrar, ao recuperar o foco ou a conexão e a cada minuto com a página visível. Uma falha na consulta oculta o widget. A instância é reservada a uma única identidade por documento. Se o Widget ID ou o vínculo mudar durante a sessão, recarregue o painel para iniciar uma nova instância. Uma trava permite apenas uma aba por origem e perfil. Use perfis de navegador separados para lojas diferentes. A trava não coordena domínios distintos nem substitui as permissões do iFood.

## Pedidos e entregas

O PDV centralizado (SaaS) do Menu Flow está **não configurado**. O widget não importa pedidos nem aciona entregas. A operação do iFood Logistics na Rappidex e o fluxo de entregas do Menu Flow permanecem independentes. Não há nova automação de aceite, cancelamento, liberação, motoboy, repasse ou conclusão.

Antes de ativar o PDV, obtenha autorização e credenciais próprias, implemente e homologue a integração. A futura conciliação deve registrar origem, Merchant ID e ID original do pedido iFood, impor unicidade e processar reenvios de forma idempotente. Verifique a entrega existente no Logistics antes de qualquer despacho. Se a origem não puder ser conciliada, mantenha o despacho bloqueado. Essa conciliação ainda não existe.

## Validação

Na raiz do monorepo, execute `npm run build` e `MONGOD_BINARY=/caminho/absoluto/mongod node scripts/phase1/with-local-mongo.cjs npm run test:ia360`. O script monta um replica set descartável. Os testes HTTP de iFood exercitam guardas, persistência, duplicidade, concorrência, auditoria e isolamento. Os testes do SDK usam uma simulação local.

**Homologação real pendente.** Valide em HTTPS com duas contas de lojistas e lojas autorizadas, uma por perfil. Confira a autorização, o chat, as notificações e o acompanhamento no [widget oficial](https://developer.ifood.com.br/en-US/docs/food/guides/solutions/widget). Teste logout, troca de conta, revogação, duas abas, perda de rede e desativação. Confira o histórico e o despacho único da Rappidex em homologação. Um estado local configurado não confirma autorização externa.
