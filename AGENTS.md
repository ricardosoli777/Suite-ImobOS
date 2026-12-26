# AGENTS.md — Protocolo de desenvolvimento ImobOS

## Missão
Transformar aplicativos existentes em uma suíte instalável, sem reconstruir o que funciona. Este repositório é o único monorepo oficial, com código dos aplicativos em diretórios independentes após importação autorizada. Preservar lógica, dependências, build e autonomia por módulo.

## Regras
1. Ler README, docs/decisoes.md, docs/roadmap.md, docs/inventario.md e a especificação do módulo antes de planejar.
2. Auditar antes de alterar: código, manifestos, migrações, rede, segredos (nomes, jamais valores), tarefas e pontos de acoplamento. Registrar evidências com caminhos e commit.
3. Não modificar repositórios de origem, infraestrutura real ou produção sem autorização explícita. Auditar a pasta local e preservar históricos Git internos antes de importação; não publicar código privado, segredos ou terceiros sem autorização e revisão de licença. Não executar instalações ou usar credenciais reais em testes sem aprovação.
4. Implementar por branches (ex.: feature/imobos-integration), PRs pequenos, releases e imagens versionadas. Preservar main. Nunca forçar push ou apagar dados.
5. Preservar lógica de negócio, APIs, histórico, dados e comportamento; adapters antes de reescrita. Não excluir recursos compartilhados. Não atualizar dependências em massa.
6. Separar mudanças de negócio, visual, autenticação e banco. Auditar UI e criar fundação do Design System antes da adaptação; não aplicar tokens aos módulos antes de aprovação. Uma alteração deve ter critérios, testes e rollback.
7. Não declarar funcionalidade pronta sem evidência de teste. Marcar hipótese, pendência e limitação.
8. Manter versões fixadas; não usar latest em distribuição. Não incluir chaves, payloads reais, dados pessoais, dumps ou endpoints internos confidenciais no Git.
9. Não habilitar ações externas destrutivas, campanhas de disparo ou alterações automáticas de anúncios por padrão.
10. Respeitar licenças e autorizações de redistribuição. MailLead está fora do escopo.

## Fluxo obrigatório
- Diagnóstico somente leitura e baseline (commit, build, testes, comportamento).
- Plano incremental, arquivos afetados e riscos, critérios de aceite.
- Aprovação antes de implementar mudanças de módulo.
- Branch isolada, mudanças mínimas e testes unitários, de integração e regressão.
- Revisão do diff e de segurança, evidências de homologação, documentação e procedimento de retorno.
- Integração no release somente com aprovação.

## Definition of done
Testes relevantes aprovados, instalação limpa testada, dados preservados, configuração documentada, nenhuma credencial versionada, rollback validado e riscos residuais registrados.
