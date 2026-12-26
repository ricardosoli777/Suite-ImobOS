# Monorepo ImobOS — plano de importação

**Decisão:** o único repositório de destino é Suite-ImobOS. O workspace local informado é `D:\Suite ImobOS`. As origens dos aplicativos são fontes de referência, não dependências permanentes de múltiplos repositórios. Os conteúdos locais não foram auditados na publicação deste documento.

## Estrutura de destino

| Diretório | Unidade independente | Documentação |
|---|---|---|
| apps/studio | Conteúdo | [README](../apps/studio/README.md) |
| apps/madison | Anúncios | [README](../apps/madison/README.md) |
| apps/dmflow | Automação | [README](../apps/dmflow/README.md) |
| apps/klead | CRM | [README](../apps/klead/README.md) |
| apps/oferta-ativa | Prospecção | [README](../apps/oferta-ativa/README.md) |
| apps/core | Dashboard | [README](../apps/core/README.md) |
| packages/design-system | Tokens, componentes e documentação | [README](../packages/design-system/README.md) |

Infraestrutura, instalador e testes terão diretórios próprios depois da auditoria. Cada aplicativo mantém seus manifestos, lockfiles, Dockerfiles, scripts, migrações e testes; não impor um package manager ou runtime único.

## Protocolo para Codex no Windows

1. Inventariar a pasta local sem mover, copiar por cima ou excluir arquivos. Identificar raiz Git, branches, remotes, objetos, históricos, diffs locais e cópias sem Git. Registrar o commit fonte ou hash quando possível.
2. Comparar cada módulo com a documentação desta suíte e identificar faltantes. Baixar apenas origens confirmadas e autorizadas; preservar arquivos existentes.
3. Registrar mapa origem → destino, licenças, dados, arquivos gerados, dependências, segredos por nome, riscos e testes. Não incluir conteúdo sensível no mapa publicado.
4. Rever visibilidade: o GitHub está público. Recomenda-se mudar para privado antes de importar código de propriedade do cliente e obter confirmação. Verificar licenças da revisão de terceiros e direitos de distribuição.
5. Propor método para preservar históricos (ex.: importação de histórico em subdiretório, ou snapshot com SHA de origem e cópia de segurança). Não excluir diretórios .git internos, fazer force-push, limpar alterações locais ou inicializar Git sobre pastas não auditadas sem aprovação.
6. Após autorização, importar módulos separadamente em branch temporária; revisar manifesto de arquivos, secrets scan, diffs, testes e licenças. Arquivos README existentes devem ser preservados ou reconciliados com os guias de entrada, não sobrescritos.
7. Homologar builds independentes e publicar somente conteúdo aprovado. Usar commits pequenos por módulo, preservar proveniência e permitir rollback.

## Evidências obrigatórias por módulo
- Origem verificada, versão, commit/hash, tipo de histórico e licença.
- Mapa de arquivos relevantes: caminho, finalidade, dependências, variáveis por nome, risco, testes e intenção de alteração.
- Serviços, bancos, migrações, filas, volumes, portas e healthchecks.
- APIs/webhooks, métodos de autenticação, contrato, retries, dados e destinos.
- Build/start e testes realmente executados; limites conhecidos.

Não documentar arquivo-fonte que não foi lido como se existisse. A auditoria deve produzir um índice individual de arquivos após inspecionar o código local. A importação não implica alterar comportamento.

## Gate
Repositório destino correto, privacidade/licenças aprovadas, nenhuma credencial/dado pessoal, histórico protegido, commits revisáveis, build/testes por módulo. Somente então iniciar KL-001 e demais adaptações.
