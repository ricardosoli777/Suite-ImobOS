# Conexões do Instagram pelo Zernio

Decisão aprovada em 2026-11-01: o DMFlow usa o Zernio como integração única de novas conexões. Configuração de Meta App, tokens manuais e OAuth direto da Meta foram retirados do painel e da API pública.

## Conectar

1. Em Configurações, escolha Adicionar conexão.
2. No card, salve a chave de acesso do Zernio. Ela é validada antes de ser cifrada no banco.
3. Escolha a conta Instagram já disponível nesse acesso. Se precisar, use Conectar outra conta no Zernio para concluir a autorização no provedor.
4. O DMFlow cria o vínculo local e configura o webhook automaticamente. O callback do Zernio também conclui essa vinculação.

Cada card reúne acesso, @usuário, estado da automação e última verificação. Testar conexão consulta a conta e a configuração remota do webhook. Reconectar restaura a configuração do recebimento de eventos. Gerenciar acesso fica recolhido; a chave salva nunca volta ao navegador.

O modelo atual oferece até dois acessos Zernio por workspace. Eles continuam isolados por baixo da interface; o card apresenta a conta em vez de exigir que o usuário gerencie números de chave separados. OWNER/ADMIN gerenciam conexões; MEMBER consulta os estados.

## Histórico e migração

Reconectar a mesma conta preserva o ID local e os vínculos de contatos. Trocar para outra conta remota cria uma identidade local diferente, preservando o histórico anterior. Contas antigas sem vínculo Zernio aparecem em uma seção de migração. Escolha o mesmo @usuário para manter o ID; a API rejeita associar esse histórico a outra pessoa.

Nenhum contato, fluxo, mensagem ou credencial histórica é apagado na atualização. Campos antigos do banco permanecem para compatibilidade de dados. Os endpoints de configuração e webhook direto da Meta estão desativados.

## Verificação

O indicador conectado exige conta acessível e webhook remoto configurado. Não comprova entrega de uma DM. Para verificar também o fluxo e o consumidor de eventos, use Verificar na automação; o [manual de verificação](10-verificacao-automacoes.md) descreve o alcance e os testes automatizados.
