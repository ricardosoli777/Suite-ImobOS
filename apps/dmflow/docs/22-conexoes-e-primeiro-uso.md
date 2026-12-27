# Conexões e primeiro uso

[README](../README.md) · [Local](21-instalacao-local.md) · [VPS](08-reprodutibilidade-docker-github.md)

## E-mail de cadastro, login e convites

O DMFlow usa link por e-mail, sem senha. Configure uma das opções no .env.

### Resend

1. Crie sua conta no Resend.
2. Cadastre e verifique seu domínio/remetente.
3. Gere a chave de envio.
4. Preencha:

~~~dotenv
RESEND_API_KEY=SUA_CHAVE
EMAIL_FROM="DMFlow <login@seudominio.com>"
~~~

### Gmail

Você pode usar uma conta pessoal `seuemail@gmail.com`, sem contratar um domínio de e-mail. O servidor de envio é **smtp.gmail.com**, não apenas gmail.com. O DMFlow configura esse endereço automaticamente.

1. Entre ou crie sua conta em [Gmail](https://mail.google.com/).
2. Abra [Conta Google → Segurança](https://myaccount.google.com/security).
3. Em **Como você faz login no Google**, ative a [Verificação em duas etapas](https://myaccount.google.com/signinoptions/two-step-verification) e conclua a confirmação na sua conta.
4. Abra diretamente [Senhas de app](https://myaccount.google.com/apppasswords). Pode ser necessário fazer login novamente.
5. Informe **DMFlow** como nome do aplicativo e clique em **Criar**. Copie a senha gerada de 16 caracteres. Se aparecer agrupada com espaços, o instalador os remove automaticamente.
6. No assistente, escolha **gmail**, informe o e-mail completo e cole a senha de aplicativo no campo protegido. O administrador pode usar o mesmo e-mail ou outro endereço; o remetente deve ser a conta autenticada.
7. Mantenha **587** para STARTTLS ou escolha **465** para TLS direto se necessário. Autorize o e-mail de teste no final da instalação e confira Caixa de entrada/Spam.

| Configuração | Valor |
|---|---|
| Servidor SMTP | `smtp.gmail.com` (automático) |
| Padrão do novo assistente | `587`, conexão protegida por STARTTLS obrigatório |
| Alternativa | `465`, TLS desde o início |
| Usuário | E-mail completo, como `seuemail@gmail.com` |
| Senha | Senha de aplicativo Google; a senha normal da conta não serve |
| Remetente | A própria conta Gmail autenticada |

As páginas do Google são acessadas no navegador; não há comando de terminal que crie essa senha sem a autenticação da pessoa. O instalador mostra os links e configura SMTP/.env com suas respostas. [Orientação oficial do Google](https://support.google.com/accounts/answer/185833?hl=pt-BR), [configuração SMTP](https://support.google.com/mail/answer/7104828?hl=en).

Para configuração manual, use:

~~~dotenv
GMAIL_USER=seuemail@gmail.com
GMAIL_APP_PASSWORD=SUA_SENHA_DE_APLICATIVO
GMAIL_SMTP_PORT=587
EMAIL_FROM="DMFlow <seuemail@gmail.com>"
~~~

Instalações anteriores que não têm `GMAIL_SMTP_PORT` mantêm o transporte original na porta 465. O novo assistente grava a porta escolhida explicitamente; atualizar o código não troca a porta de um `.env` antigo.

Se **Senhas de app** não aparecer, confirme que a verificação em duas etapas foi concluída. Contas de trabalho/escola podem depender do administrador; Proteção Avançada ou verificação configurada somente com chaves de segurança também podem impedir a opção. Não desative a segurança da conta para contornar isso. Se mudar a senha principal do Google, gere uma nova senha de aplicativo e atualize a instalação. [Regras oficiais](https://support.google.com/accounts/answer/185833?hl=pt-BR).

Para revisar pelo instalador: `bash setup.sh --reconfigure` no Linux/Mac ou `powershell -NoProfile -ExecutionPolicy Bypass -File .\setup.ps1 -Reconfigure` no Windows. Falhas de autenticação pedem conferir conta e senha de aplicativo; timeout/conexão recusada pede verificar liberação da porta SMTP pelo provedor da VPS. Trocar 587 por 465 é uma alternativa de transporte, não resolve senha inválida.

Se ambos estiverem configurados, o backend prioriza Resend. Sem provedor, o envio falha explicitamente; links nunca são impressos nos logs. O cadastro com nome, celular e e-mail é persistido antes do envio. Após falha, tente entrar novamente para receber outra confirmação.

**Aplicar no Compose:**

~~~bash
docker compose up -d --force-recreate backend
docker compose logs --tail=100 backend
~~~

**Aplicar no Swarm:** atualize o .env e execute o deploy com a tag atual conhecida, conforme o [guia VPS](08-reprodutibilidade-docker-github.md). Apenas reiniciar não importa novas variáveis do arquivo.

Solicite um novo login e confira o recebimento e o domínio do link. Não publique logs com links ainda válidos.

## Instagram pelo Zernio

Novas conexões usam Zernio. Não é necessário seguir o antigo cadastro de Meta App ou configurar /webhooks/instagram.

1. Tenha acesso ao Zernio e à conta Instagram que deseja autorizar.
2. Confirme que PUBLIC_API_URL aponta para sua API HTTPS e que /health responde externamente.
3. Entre no DMFlow com OWNER/ADMIN.
4. Em Configurações, use Adicionar conexão.
5. Salve a chave do Zernio; ela é validada e cifrada no banco.
6. Escolha a conta disponível. Se necessário, use Conectar outra conta no Zernio e conclua a autorização.
7. O DMFlow vincula a conta e configura o callback.
8. Use Testar conexão; se mudou a URL pública, use Reconectar e confira o novo webhook.

O formato do callback é `/webhooks/zernio/<conexao>`. Não invente manualmente o identificador.

O modelo atual oferece até dois acessos Zernio por workspace. MEMBER consulta estados; OWNER/ADMIN gerenciam conexões. Reconecte o mesmo @usuário para preservar a identidade do histórico. Veja [detalhes e migração](11-conexoes-zernio.md).

**Conectado significa conta/webhook acessíveis; não significa que uma DM já foi entregue.**

## Mídias

No editor, escolha um arquivo para upload. Limites atuais: imagem 8 MB; áudio/vídeo 25 MB, em bytes decimais. O backend valida e processa o arquivo; MinIO guarda os objetos privados. FFmpeg/ffprobe estão na imagem do backend.

Não é necessário expor o console MinIO ou criar URL pública de cada arquivo. Configure MINIO_ROOT_USER, MINIO_ROOT_PASSWORD, MEDIA_STORAGE_ENDPOINT e MEDIA_STORAGE_BUCKET de forma consistente. O bucket é criado/verificado pelo código no upload, sujeito às permissões do armazenamento.

## Criar fluxo com IA

1. Abra Fluxos → Criar com IA.
2. Escolha provedor, informe a chave e verifique os modelos disponíveis.
3. Descreva o fluxo e gere o rascunho.
4. Revise mensagens, rotas e pendências no editor.
5. Complete recursos e valide o rascunho para uso.
6. Configure o gatilho separadamente.

As chaves ficam no IndexedDB do navegador, por usuário/workspace/provedor, e não são sincronizadas entre computadores. O backend recebe a chave para consultar o provedor, mas não a persiste. Limpar os dados do navegador pode apagá-la; scripts da própria origem podem acessá-la, portanto isso não equivale a um cofre contra XSS.

Não há chave global de LLM obrigatória no .env. A funcionalidade é opcional; disponibilidade, custos e modelos dependem do provedor. Use o catálogo oferecido pela versão instalada e a verificação real de acesso, sem presumir disponibilidade de um nome de modelo.

[Manual do construtor, roteador e temas](17-construtor-ia-e-temas.md).

## Testar a primeira automação

1. Crie um fluxo pequeno: mensagem, captura, tag e encerramento.
2. Revise e valide para uso.
3. Confira a estrutura com o preview/validador disponível na versão instalada.
4. Configure um gatilho para publicação/palavra-chave de teste e a conta correta.
5. Use Verificar na automação para conferir conta, webhook, fila e fluxo.
6. Em teste controlado, use outra conta Instagram para comentar ou enviar a DM correspondente.
7. Confira chegada do evento, execução, resposta e dados capturados.

Em comentário, a primeira resposta privada e a continuação obedecem às restrições do provedor. Não presuma que comentário ou clique em link externo autorizam uma sequência de DMs. Se a pessoa não respondeu, investigue o estado da conversa antes de reenviar.

Teste real envia mensagens: use conta de teste e uma automação de baixo impacto. [Alcance de cada diagnóstico](10-verificacao-automacoes.md).

## Critério de instalação concluída

- API responde e painel abre na URL correta.
- Migrações concluíram sem erro.
- Login funciona.
- Worker aparece no diagnóstico e processa um evento controlado.
- Conta e callback Zernio são os corretos.
- Um fluxo salvo recarrega e executa como esperado.
- Upload funciona, quando esse recurso será usado.
- Backup e recuperação foram planejados.

Teste com LLM é adicional e depende da chave do usuário. Nenhuma dessas etapas é comprovada apenas pelo indicador de saúde da API.
