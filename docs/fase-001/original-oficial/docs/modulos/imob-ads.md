# Imob Ads — avaliação de Madison

Origem proposta: https://github.com/zernio-dev/madison. Upstream documenta aplicação web, agente, scheduler e PostgreSQL; runtimes e licença da revisão selecionada precisam ser confirmados. Não assumir direito de marca ou redistribuição sem revisão.

## Plano
- Fixar revisão upstream, verificar licença e avisos, runtime, instalação, volume de trabalho, agendamento, APIs e custos.
- Preservar motor de auditoria, relatórios, alertas, regras e propostas.
- Validar conexão Meta Ads via Zernio autorizada; Google Ads opcional e condicionado a custos/permissões.
- Representar contas, orçamento, indicadores e sugestões no Core via interfaces autorizadas.
- Isolar agente, limitar filesystem, execução e rede, sem acesso Docker/credenciais globais.
- Manter alterações de anúncio como rascunhos sujeitos à aprovação humana; não ativar ações automáticas por padrão.
- Adaptar ads.<domínio> e SSO/tema após homologação.

## Gate
Leitura de métricas e auditoria em conta de teste; sugestões verificáveis; nenhuma alteração real sem autorização; isolamento, custos, atribuições e licença verificados.
