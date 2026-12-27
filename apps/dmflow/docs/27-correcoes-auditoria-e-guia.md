# Correções da auditoria e guia de uso — 2026-11-02

## Escopo e critérios

Corrigir os oito achados do relatório 26, sem ativar gatilhos nem enviar mensagens reais. Adicionar descrições de uso ao passar o mouse ou focar botões. Cadastro real deve conter nome, celular e e-mail antes do envio de autenticação.

## Implementação

- A1: Next 15.5.28, Fastify 5 e plugins compatíveis, Zod 4 e Nodemailer atualizados. PostCSS/source-map-js corrigidos. Auditoria de produção sem vulnerabilidades. Vitest 5 remove achados críticos das ferramentas; permanecem 18 avisos moderados de dependências de desenvolvimento, principalmente a cadeia legada do ESLint. Não equivalem a zero vulnerabilidades no repositório inteiro.
- A2: sessões persistidas, JWT com finalidade, identificador e validade de 24 horas. Logout revoga no servidor. JWTs legados deixam de funcionar; será necessário entrar novamente. JWT_SECRET permanece intacto para estados OAuth.
- A3: limites Redis atômicos por IP e e-mail, intervalo mínimo de 60 segundos, cinco solicitações por e-mail por 15 minutos. Falha do Redis bloqueia envio. Configure TRUSTED_PROXY_CIDRS somente com redes reais dos proxies.
- A4: lock transacional por workspace e verificação do último OWNER sob o mesmo lock.
- A5: opções de botão tipadas, URL null rejeitada; URL vazia permanece pendência de configuração.
- A6: HTTP do provedor fora da transação; revalidação de recursos usa o cliente transacional, com tempo máximo e capacidade limitada. Repetição concluída não consulta o provedor.
- A7: logs de requisição sem query string, cabeçalhos secretos ou corpo; links de autenticação nunca são impressos. Referrer-Policy no-referrer.
- A8: Docker com Node 22, npm ci e lockfile; backend/worker removem ferramentas de desenvolvimento da imagem final. Prisma CLI permanece dependência de produção para migrações.

## Cadastro e ajuda contextual

/register exige nome, celular com 10–15 dígitos e e-mail válido. Salva o usuário pendente antes de enviar o link. Apenas a confirmação cria sessão e workspace; falha do provedor preserva o cadastro e invalida o link não entregue. Login não cria contas desconhecidas. Contas anteriores mantêm acesso.

Guia contextual em botões principais do editor, IA, gatilhos, instâncias e administração. Funciona com mouse e foco de teclado, associa aria-describedby, fecha com Escape/clique/rolagem e limita largura à tela. Simular explica que não envia mensagens reais.

## Validação

Build, lint e testes completos. Regressões para cadastro antes do envio, campos obrigatórios, falha de provedor, sessão legada/revogada, último proprietário, limitação de envio, logs e tooltip. Migração aplicada a clone apenas do esquema do PostgreSQL na VPS, com inserção e remoção em cascata de sessão; banco temporário removido.

SMTP Gmail autenticado na VPS sem enviar e-mail. Não comprova entrega na caixa de entrada; a confirmação ponta a ponta depende do próximo cadastro real. Sem post, DM ou chamada LLM paga nesta validação.

O relatório 26 preserva o estado anterior. As provas de comportamento vulnerável foram arquivadas como texto em artifacts/audit para não integrarem a suíte de regressão.
