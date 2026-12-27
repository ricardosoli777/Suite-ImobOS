# Especificação do instalador único

Especificação, sem comando de instalação publicado. Um instalador configura a suíte completa em uma VPS sob um domínio raiz. Orquestra adaptadores dos módulos, sem executar indiscriminadamente instaladores antigos. Interface, ajuda, diagnóstico e entrega principais em pt-BR.

## Pré-requisitos e entradas

Homologação inicial: Ubuntu24.04 LTS amd64, Docker Engine>=28 em correção fixada, Swarm de nó único, referência8vCPU/16GiB/160GiBSSD. Outras distribuições/ARM ficam futuras até testes. Instalações existentes exigem análise de adoção; não substituir Docker/firewall/DNS/configuração/dados silenciosamente.

Entradas sem segredo: domínio raiz, IP/acesso administrativo da VPS, identificação, contato, módulos, fuso, recursos/armazenamento/retenção, registro de imagens, modo DNS e manifesto aprovado. Core na raiz; studio/ads/dm/crm/oa/auth em subdomínios dessa mesma raiz. Sem compra por módulo.

Entradas secretas: token DNS restrito ou DNS manual, acesso de leitura a registro privado se necessário, mecanismo de segredos, canal inicial de administrador e credencial de backup externo. Chaves de provedores são opcionais na instalação de módulos não relacionados; não exigir todas para mostrar o dashboard.

## Estados e recuperação

| Estado técnico | Ação/resultado | Em caso de falha |
|---|---|---|
| discover | Ler OS/Docker/Swarm/redes/portas/volumes/aplicativos e distinguir recursos próprios | Parar com propriedade ambígua; sem alterações |
| preflight | Validar plataforma/recursos/disco/DNS/imagens/conflitos/direitos/relógio | Diagnóstico sem segredos; sem instalação parcial |
| plan | Mostrar rotas/digests/dados/mudanças/pré-requisitos e irreversibilidades | Aprovação para aplicar; leitura não exige aprovação |
| prepare | Trava, estado privado, segredos e cópia de configuração/dados próprios | Preservar estado anterior; permitir retomada |
| dns | Inventariar e criar apenas registros ausentes aprovados, guardando IDs/valores anteriores | Preservar conflitos/terceiros; sem sobrescrita automática |
| platform | Inicializar/reusar Swarm aprovado, labels/redes/segredos/entrada | Reverter apenas recursos próprios novos sem dados, quando seguro |
| data | Criar perfis/bancos/buckets/volumes e executar migração controlada por módulo | Registrar etapa; bloquear dependentes; não apagar bancos |
| identity | Keycloak/realm/clientes/callbacks exatos, início e vínculos locais | Preservar login/recuperação originais |
| applications | Implantar imagens por dependência e prontidão; trabalhadores após schemas | Promover apenas módulos aceitos; sem sucesso global falso |
| ingress/tls | Conferir Host/caminhos e ACME de teste antes de produção | Restaurar apenas rotas/certificados próprios quando seguro |
| verify | Testes de módulo/login/RBAC/banco/mídia/fila/TLS/persistência | Distinguir falhou, ignorado e não testado |
| handover | URLs/versões/guias/backup/diagnóstico sem segredos | Credenciais por canal protegido |
| resume | Comparar estado real e hash do plano; retomar marco aceito | Replanejar se ambiente/entradas/fonte mudaram |
| update/rollback | Fixar versão, verificar backup/schema e promover com testes | Voltar código só com schema compatível; senão manutenção/restauração |

Estado versionado fora do código, por exemplo /var/lib/imobos/installer/state.json com acesso restrito; segredos separados. Trava e ID da operação impedem aplicação concorrente. Simulação não provisiona recursos. Mudança material em plano/imagem/entrada invalida aprovação anterior.

## DNS e SSL

Adaptador padrão Cloudflare com token restrito à zona; modo manual para demais provedores. Confirmar zona/raiz; listar antes de criar A/AAAA/CNAME; preservar MX/TXT/CAA/NS e registros existentes. CNAME não coexiste com A/AAAA no mesmo nome. Guardar IDs criados e valores próprios anteriores; não excluir registros alheios. [API DNS Cloudflare](https://developers.cloudflare.com/api/dns/records/methods/create/)

A para raiz/subdomínios habilitados no IPv4 validado. AAAA somente com IPv6/TLS comprovados. Nome SIP/mídia usa DNS sem proxy quando necessário; proxy HTTP não transporta UDP/RTP. Curingas DNS/certificado são opcionais e não expõem módulos desativados.

Traefik controla80/443, prioridades e certificados persistentes. HTTP-01 padrão; primeiro ACME de homologação, depois produção com DNS/rotas verificados e aplicação autorizada. DNS-01 somente justificado e com token restrito. Monitorar renovação/validade. [ACME Traefik](https://doc.traefik.io/traefik/reference/install-configuration/tls/certificate-resolvers/acme/)

## Ordem de dados e serviços

Redes/segredos → PG → schemas/inicialização por módulo → Redis/MinIO/Evolution/Asterisk → Keycloak → backends/trabalhadores/frontends → Core → rotas finais/verificação. Dependências independentes podem iniciar em paralelo técnico; promoção depende de prontidão/registro, sem esperas fixas ou depends_on do Compose no Swarm.

Adoção PostgreSQL exige MP-008/009, backups próprios e pausa de escritores. Criação de usuário/perfil/banco é idempotente, sem redefinir senhas/dados. Separar seed DMFlow; conter efeitos de inicialização KLEAD. SQLite com escritor único e backup consistente.

Não sobrescrever .env existente. Mapear nomes conhecidos e preservar chaves de criptografia/sessão. Perguntar somente sobre conflito/ausência material. Templates sem valores reais; adaptadores *_FILE testados por módulo. Segredo inválido bloqueia o serviço, sem chave vazia como alternativa.

## Falhas e desinstalação

Persistir etapas, resultados, recursos e hash de aprovação. Ao falhar, interromper dependentes novos, manter logs sem segredos, dados bem-sucedidos e recursos externos; oferecer retomada segura. Não reverter bancos automaticamente, duplicar DNS, apagar volumes ou redefinir administradores.

Desinstalação futura deve parar serviços próprios preservando volumes/backups/configuração/histórico DNS. Exclusão definitiva exige autorização explícita separada e fica fora do aceite básico.

## Diagnóstico e testes

Pacote sem segredos: versões/digests/plataforma/prontidão/etapa/IDs de recursos/schemas/contagens ou checksums não pessoais/filas/backup. Excluir .env, chaves/tokens, payload bruto de leads, contatos e mídia de clientes.

Aceite: instalação limpa; repetição sem duplicar recursos/senhas; interrupção/retomada em cada estado; plano alterado; conflito DNS; token/TLS/registro/imagem inválidos; falha de migração; falta de recursos; restauração; atualização/reversão; recuperação de login original. Nenhuma chamada/post/mensagem/anúncio/custo real sem autorização específica.
## Ativação após instalar: Gmail e IA por instalação

Separar instalação técnica de ativação: criar início protegido para o primeiro responsável, concluir cadastro, configurar Gmail com senha de aplicativo e enviar link de confirmação. Sem Gmail válido, estado pendente e recuperação por canal administrativo; sem autenticação pública insegura ou link sensível impresso. Remetente é configurado uma vez por instalação; cada destinatário recebe em seu próprio e-mail.

Resend sai da configuração-alvo do DMFlow. Mapear GMAIL_USER/GMAIL_APP_PASSWORD/GMAIL_SMTP_PORT existentes, preservando compatibilidade e sem revelar valores. Não instalar servidor de e-mail adicional nem alterar MX alheio. Gmail é independente da chave Google AI Studio.

Depois do acesso, o responsável cadastra chave Gemini, escolhe um modelo do catálogo consultado e, se desejar, cadastra OpenAI/Anthropic. Sem chave/modelo, somente funcionalidades dependentes de IA ficam pendentes. Não consultar contas, listar modelos ou enviar mensagem real com credencial sem autorização durante o planejamento.

Pré-verificação futura registra disponibilidade da conta Gmail/senha de aplicativo, transporte TLS, quotas do remetente, catálogo completo/compatibilidade do modelo, estado do plano Google e política de custos. Nunca configurar faturamento ou substituir chave/modelo silenciosamente. Instalação repetida preserva escolhas e registros.
