# Atualização e retorno à imagem anterior

## Alcance desta versão

Os comandos deste guia se aplicam ao fluxo VPS com Swarm. O gerenciador de atualização local ainda não existe. Nomes de serviços e caminhos mostrados são padrões técnicos do pacote; uma cópia personalizada deve usar sua identificação registrada.

## Antes de atualizar

1. Leia as mudanças da versão e eventuais mudanças de dados/schema.
2. Confira alterações locais e preserve o trabalho existente.
3. Faça e confira o [backup conjunto](backup-restauracao.md) de bancos, arquivos e configuração.
4. Registre a versão atual e confirme a disponibilidade das imagens para recuperação.
5. Planeje uma janela e os testes de primeiro acesso e persistência.

Na raiz do projeto da VPS, para uma instalação com Git:

```bash
git status --short
```

Se houver alterações locais, revise-as antes de atualizar; não use reset para descartá-las. Em checkout limpo, com origem e branch da versão confirmados, atualize com `git pull --ff-only`.

Se a instalação recebeu código por arquivo, ela pode não ter `.git`. Receba a versão revisada e atualize somente o código, preservando configuração privada e volumes. Não há, nesta versão, um atualizador automático de pacotes enviados por arquivo.

Reexecutar `install.py` não entrega código novo a um diretório remoto existente. Reexecutar o wizard não substitui o procedimento de atualização.

## Construir e aplicar

Depois de atualizar os arquivos, execute na raiz do projeto da VPS:

```bash
sudo bash scripts/update.sh all
```

Para atualizar apenas um componente, use `backend` ou `frontend` no lugar de `all`. O script registra uma tag da imagem anterior, constrói uma nova imagem com tag própria e solicita a atualização do serviço.

O frontend precisa de build para incorporar alterações. Reiniciar o serviço, sozinho, não recompila a interface.

## Conferir o resultado

O script não faz backup dos dados nem teste funcional posterior. Confira convergência dos serviços, logs, versão de imagem efetiva, login, banco e permanência dos dados. Depois teste os recursos usados naquela instalação.

Os componentes são atualizados em sequência. Se uma etapa falhar, registre quais componentes foram alterados antes de tentar novamente; não presuma que toda a atualização foi revertida.

Use os comandos de leitura do [diagnóstico](diagnostico.md). `/health` com HTTP 200, isoladamente, não comprova disponibilidade do banco ou êxito da atualização.

## Retornar à imagem registrada

Na raiz do projeto da VPS:

```bash
sudo bash scripts/update.sh backend --rollback
sudo bash scripts/update.sh frontend --rollback
```

Execute para o componente que precisa recuperar. O script usa o registro da imagem anterior em `rollback/`, junto da configuração privada; as imagens precisam permanecer na VPS.

Esse retorno não restaura configuração, bancos, schema ou arquivos. Se houve mudança incompatível de dados, a recuperação exige o conjunto de backup e um plano próprio. Uma nova atualização pode substituir o registro anterior de rollback.

Confirme novamente login, persistência e serviços após retornar.

## Alterar somente a configuração privada

Para a instalação padrão, na VPS:

```bash
sudoedit /etc/klead/klead.env
sudo bash scripts/update.sh all --config
```

Guarde uma cópia privada do arquivo antes de editar. O modo `--config` reaplica a stack usando as imagens atuais dos serviços; não faz rebuild nem rollback da configuração. `docker service update --force` sozinho não relê esse arquivo.

Preserve `DASHBOARD_SECRET` e os demais valores existentes, a menos que haja um procedimento específico de mudança. Não substitua a configuração de uma instalação por um arquivo de exemplo.


## Migração Meta Graph API v27.0 — 2026-12-12

A versão das chamadas de WhatsApp oficial, OAuth, Lead Ads, métricas e CAPI fica
centralizada em `dashboard/backend/services/meta_graph_service.py`. As chamadas
de criativos usam batch síncrono com GET por anúncio, sem o parâmetro legado
`ids`; o limite de 50 anúncios e o formato de resposta do dashboard permanecem.
Falhas por criativo não descartam as métricas dos demais anúncios.

A migração não altera schema, dados, roteamento de formulários, pausa inicial da
IA, provedor de WhatsApp ou escopos OAuth. A versão das assinaturas remotas deve
ser conferida separadamente, preservando campos e callbacks. Escolher v27.0 no
Graph API Explorer ou no painel Meta não substitui atualizar as URLs do backend.

### Gates de validação

1. **Antes do commit:** analisar o diff, executar a suíte backend em ambiente
   isolado de credenciais/bancos reais, conferir ausência de versões antigas nas
   chamadas e executar `git diff --check` e `python scripts/audit-secrets.py`.
   A suíte inclui `tests/test_meta_graph_v27.py` para transporte v27, batch,
   falhas parciais, formulários, WhatsApp e CAPI.
2. **Antes do push:** revisar o conteúdo staged, repetir os testes afetados se
   houver correção, conferir branch/remoto e divergência. Publicar somente o
   commit revisado, sem force push.
3. **Antes do deploy:** verificar checkout remoto limpo, backup disponível,
   imagem anterior e diferença de código em relação à produção. Construir com
   o Dockerfile do backend, conferir o código de saída real do build e testar
   a imagem candidata sem credenciais de produção. Validar também consultas
   somente leitura com os ativos conectados e a versão efetivamente atendida
   pela Meta. Não publicar em caso de regressão não explicada.
4. **Depois do deploy:** confirmar imagem e hashes dos arquivos, convergência,
   `/health`, banco, acesso ao inbox e logs sem imprimir credenciais ou payloads.
   Preservar a imagem anterior para rollback do backend se houver regressão.

Testes com mocks comprovam os contratos do código, não a entrega pela Meta.
Consultas reais de formulários/métricas não comprovam recebimento de novo lead,
entrega de WhatsApp ou aceitação de evento CAPI. Registrar quais verificações
foram realmente executadas e quais dependem de tráfego ou de um teste controlado.
Não enviar mensagem a contatos reais nem conversão real apenas para validar a
migração. Se usar homologação externa, empregar destinatário de teste e
`test_event_code` previamente definidos.

Referências: [versionamento](https://developers.facebook.com/docs/graph-api/guides/versioning/),
[batch síncrono](https://developers.facebook.com/docs/graph-api/batch-requests/) e
[release oficial Meta v27](https://github.com/meta/facebook-python-business-sdk/releases/tag/27.0.1).

### Conferência das versões no app Meta

Além do backend, conferir a versão dos campos de webhook já assinados. Nesta
migração, `page.leadgen`, `page.leadgen_update` e
`whatsapp_business_account.messages` foram alinhados de v25.0 para v27.0,
mantendo assinaturas ativas, mesmos campos e URLs de callback. Não adicionar
campos ou remover assinaturas apenas para atualizar a versão.

A API `/{app-id}/subscriptions` permite ler o estado e atualizar o objeto Page;
webhooks WhatsApp devem ser atualizados pelo painel Meta. Conferir também em
Configurações do app > Avançado as versões para todas as chamadas e para funções
do app. A alteração foi salva e confirmada após recarregar o painel.

Validação desta implementação em 12/12/2026: 480 testes passaram na base; 499
passaram após a migração, tanto localmente quanto na imagem Linux candidata.
Build, inicialização isolada e saúde pós-deploy passaram. Consultas reais de
formulários, assinatura da página e métricas responderam HTTP 200 em v25.0 e
v27.0. A listagem de formulários pelo módulo em produção foi validada com o
Page Access Token usado pelo aplicativo; token de usuário não o substitui nesse
fluxo. Contagens das tabelas verificadas permaneceram iguais após o reinício.
Não foi gerado novo lead externo nem enviado WhatsApp/conversão de teste.
