# Arquitetura proposta

Proposta para aprovação: uma VPS, um domínio raiz, Docker Swarm e módulos completos e independentes no monorepo oficial. A [matriz de escopo](01-scope-matrix.md) controla mudanças de negócio; a [infraestrutura](03-infrastructure-matrix.md) define serviços. Idioma principal: pt-BR.

## Organização do repositório

```text
Suite-ImobOS/
  apps/{studio,madison,dmflow,klead,oferta-ativa,core}/
  packages/design-system/     # fundação oficial existente; complementar no mesmo pacote
  infrastructure/{swarm,ingress,data,identity,backup,monitoring}/
  installer/
  docs/{fase-001,master-plan}/
  tests/{contracts,integration,installation,restore,security,visual}/
```

Os diretórios apps/* oficiais contêm apenas READMEs de referência. Esses arquivos não substituem READMEs reais dos aplicativos. Importar fontes/históricos aprovados para os destinos mapeados e conciliar a documentação. Manter os monorepos internos de DMFlow/Madison e contextos de compilação. Nenhum gerenciador ou arquivo de travamento único será imposto na raiz.

## Limites de execução

```mermaid
flowchart TD
  U[Usuário] --> T[Traefik :443]
  T --> C[Core na raiz]
  T --> I[Keycloak em auth.raiz]
  T --> S[Studio em studio.raiz]
  T --> A[Madison em ads.raiz]
  T --> D[DMFlow em dm.raiz]
  T --> K[KLEAD em crm.raiz]
  T --> O[Oferta Ativa em oa.raiz]
  S --> SW[Renderização limitada]
  A --> AG[Agente e agendador isolados]
  D --> DW[Trabalhador existente]
  D --> R[Redis DMFlow]
  D --> M[MinIO privado]
  K --> E[Evolution Go preservado]
  O --> PB[Asterisk SIP / RTP]
  PB --> SIP[Operador SIP externo]
  C --> PG[(PG18.7: bancos e perfis isolados)]
  I --> PG
  S --> PG
  A --> PG
  D --> PG
  K --> PG
  E --> PG
  O --> SQ[(SQLite próprio)]
```

Diagrama proposto, sem implantação realizada. Inicialmente um cluster PostgreSQL compartilhado, com bancos lógicos e credenciais separados. Processos PostgreSQL adicionais, se necessários, usam a mesma imagem/digest aprovado. Volumes SQLite do Oferta Ativa e do YouTube Studio permanecem independentes.

## Domínio e rotas

| Host | Rota | Observação |
|---|---|---|
| <suite-domain> | Core | Um domínio registrado para a suíte completa |
| studio.<suite-domain> | API/interface Studio autenticadas | Módulo controla tarefas e downloads |
| ads.<suite-domain> | Madison web | Não expor modo local original |
| dm.<suite-domain> | Frontend; /api para backend | Preservar caminhos reais com reescrita explícita de prefixo |
| crm.<suite-domain> | Frontend/proxy; /webhook e callbacks aprovados ao backend | Regras específicas antes da rota geral da interface |
| oa.<suite-domain> | Backend/interface; /ws para Asterisk WSS | Não expor administração ARI |
| auth.<suite-domain> | Endpoints públicos OIDC | Administração restrita separadamente |
| api.crm / api.dm | Alias de compatibilidade sob a mesma raiz | Somente se testes de callbacks/caminhos exigirem |

O nome real é entrada do instalador. Exemplos falados anteriormente não representam registro ou configuração DNS. Cada módulo usa um subdomínio do mesmo domínio, sem compra de domínio próprio por aplicativo.

## Redes e descoberta

Um nó gerenciador, identificado pela instalação, controla volumes locais. Serviços usam DNS interno, sem URLs públicas fixas para comunicação interna. Redes de entrada por módulo limitam o acesso do Traefik. Clientes PG usam perfis isolados. Dados/Redis/armazenamento DMFlow, agente/callback Madison e trabalhadores Studio têm redes específicas.

Compartilhar cluster/rede não concede acesso a todos os bancos. Restringir pg_hba/origens quando útil, revogar CONNECT amplo e aplicar permissões por banco/schema. Agentes não recebem superusuário, credenciais de aprovação ou segredo mestre de sessão.

Redes overlay que precisam chamar APIs externas mantêm saída testada. Não tornar todas internas e interromper provedores. Redes exclusivas de banco/fila são conectadas apenas aos serviços necessários.

## Independência dos módulos

Core chama APIs autenticadas e restritas de saúde, versão e métricas. Não consulta tabelas dos módulos, extrai dados de páginas, recebe socket Docker ou altera campanhas de anúncios/chamadas. Aplicativos têm entrada direta por subdomínio, permissões e sessões próprias. Keycloak é infraestrutura de identidade; não depende do Core para autenticar módulos.

Não existe sequência obrigatória Studio→Ads→DMFlow→KLEAD→Oferta Ativa. A navegação representa a jornada de produto. Integrações opcionais usam APIs versionadas e associações de contas controladas pelo responsável; uma falha não interrompe o aplicativo de origem.

## Contratos e responsabilidade dos dados

Manifesto proposto: id, nome, ordem, versão, URL pública, saúde/prontidão internas, capacidades, perfis e ativação. São contratos novos a implementar, sem presumir existência atual.

- Core: registro dos módulos, configurações locais e referências de integrações.
- Identidade: usuários/clientes/realm e banco próprio.
- KLEAD/Evolution: banco da aplicação e dois bancos Evolution independentes.
- DMFlow: banco Prisma, filas e bucket de mídia.
- Madison: banco Drizzle, Git de empresas e estado do agente.
- Studio: metadados de projetos/tarefas, arquivos, área temporária, SQLite YouTube e adaptador de credenciais.
- Oferta Ativa: SQLite, importações, configurações/certificados/CDR Asterisk.

Deduplicação global entre aplicativos não é padrão. Identidade canônica de submissão Meta é compartilhada apenas entre as entradas direta e Zernio do KLEAD na mesma associação autorizada.

## Falhas

Core indisponível não bloqueia módulos. Falha do IdP impede novos logins centrais; sessões existentes respeitam limites homologados. Recuperação administrativa é restrita e auditada. Falha PG afeta dados compartilhados e exige monitoramento. Redis indisponível pausa DMFlow sem descartar eventos persistentes. Renderização Studio começa com concorrência1 e limites para preservar RTP e inbox.

Uma VPS tem um único domínio de falha física. Réplicas locais não protegem contra perda da VPS; recuperação exige backups independentes verificados.
