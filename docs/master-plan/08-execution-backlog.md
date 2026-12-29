# Backlog executivo de implementação

Versão MP-1.1-pt-BR. Todas as 90 tarefas aguardam autorização específica: 83 obrigatórias, 6 opcionais e 1 futura. Prioridades P0/P1/P2 e complexidades S/M/L/XL preservam sua classificação técnica. Nenhuma tarefa de implementação foi executada.

MP-085–090 incorporam decisões posteriores de Rica sobre Gemini/catálogos/Gmail/Resend. Os IDs anteriores foram preservados. A coluna Ordem segue dependências topológicas; a numeração do ID não é ordem automática nem autorização de execução. Nenhuma tarefa obrigatória depende de opcional/futura.

Aprovação do plano não autoriza implantação/publicação. Idioma principal: pt-BR. Identificadores e contratos de máquina mantidos.

| Ordem | ID | Aplicativo | Classe | Prioridade | Complexidade | Descrição | Dependências |
|---|---|---|---|---|---|---|---|
| 1 | MP-001 | Suíte | Obrigatória | P0 | S | Aprovar o plano mestre e fixar autorização por tarefa | Nenhuma |
| 2 | MP-002 | Suíte | Obrigatória | P0 | L | Verificar direitos de fontes, mídias, dependências e distribuição pública | MP-001 |
| 3 | MP-003 | Suíte | Obrigatória | P0 | L | Recuperar referências verificadas e preservar históricos/diferenças locais | MP-002 |
| 4 | MP-004 | Suíte | Obrigatória | P0 | L | Estabelecer referências funcionais independentes e isoladas | MP-003 |
| 5 | MP-005 | Suíte | Obrigatória | P0 | M | Fixar mapa de importação com preservação de histórico e inclusão revisada | MP-003, MP-004 |
| 6 | MP-006 | Suíte | Obrigatória | P0 | XL | Importar aplicativos autorizados como unidades independentes | MP-005 |
| 7 | MP-007 | Infraestrutura | Obrigatória | P0 | L | Resolver versões imutáveis de imagens/ambientes e origem das compilações | MP-006 |
| 8 | MP-008 | Infraestrutura | Obrigatória | P0 | XL | Homologar aplicativos e schemas Evolution no PostgreSQL18.7 | MP-004, MP-007 |
| 9 | MP-009 | Infraestrutura | Obrigatória | P0 | XL | Ensaiar atualização principal PostgreSQL e restauração de dados | MP-008 |
| 10 | MP-010 | Infraestrutura | Obrigatória | P0 | M | Provisionar bancos/perfis independentes e registro de migrações | MP-009 |
| 11 | MP-011 | Infraestrutura | Obrigatória | P0 | L | Homologar Swarm, recursos e volumes na VPS única | MP-007 |
| 12 | MP-012 | Infraestrutura | Obrigatória | P0 | L | Implementar entrada comum, redes e mapa exato de rotas | MP-011 |
| 13 | MP-013 | Infraestrutura | Obrigatória | P0 | L | Implementar adoção e rotação de configurações/segredos | MP-010, MP-011 |
| 14 | MP-014 | Infraestrutura | Obrigatória | P1 | M | Homologar persistência Redis/BullMQ e ACL | MP-011, MP-013 |
| 15 | MP-015 | Infraestrutura | Obrigatória | P1 | M | Empacotar MinIO existente fixado e políticas privadas | MP-007, MP-011, MP-013 |
| 16 | MP-016 | Infraestrutura | Obrigatória | P0 | L | Implementar backups consistentes e primeiro ensaio isolado | MP-009, MP-013, MP-015 |
| 17 | MP-017 | Infraestrutura | Obrigatória | P1 | M | Implementar monitoramento, logs limitados e alertas úteis | MP-011, MP-013 |
| 18 | MP-018 | Infraestrutura | Obrigatória | P0 | L | Resolver pontualmente achados de segurança que bloqueiam liberação | MP-004, MP-012, MP-013 |
| 19 | MP-019 | Identidade | Obrigatória | P0 | M | Fixar contratos OIDC de identidade, perfis, sessões e vínculos | MP-001, MP-004 |
| 20 | MP-020 | Identidade | Obrigatória | P0 | L | Provisionar realm/clientes Keycloak e acesso inicial protegido | MP-010, MP-012, MP-013, MP-019 |
| 21 | MP-021 | KLEAD | Obrigatória | P0 | L | Adicionar adaptador OIDC delimitado para usuário/sessão existentes | MP-018, MP-019, MP-020 |
| 22 | MP-022 | DMFlow | Obrigatória | P0 | L | Adicionar OIDC preservando sessões de workspace | MP-019, MP-020 |
| 23 | MP-023 | Oferta Ativa | Obrigatória | P0 | L | Adicionar OIDC aos perfis locais de agente/admin/gerente | MP-019, MP-020 |
| 24 | MP-024 | Madison | Obrigatória | P0 | XL | Implementar modo servidor público OIDC explícito | MP-019, MP-020 |
| 25 | MP-025 | Studio | Obrigatória | P0 | XL | Adicionar sessão servidor e propriedade de projetos | MP-019, MP-020 |
| 26 | MP-026 | Identidade | Obrigatória | P0 | L | Homologar SSO, logout, revogação, rotação e recuperação | MP-021, MP-022, MP-023, MP-024, MP-025 |
| 27 | MP-027 | KLEAD | Obrigatória | P0 | M | Fixar referência de comportamento SDR/IA/roleta/CRM preservado | MP-004, MP-006 |
| 28 | MP-028 | KLEAD | Obrigatória | P0 | M | Bloquear novos disparos e parar tarefas existentes com segurança | MP-027 |
| 29 | MP-029 | KLEAD | Obrigatória | P0 | M | Remover apenas referências de interface/cliente/execução de disparos | MP-028 |
| 30 | MP-030 | KLEAD | Obrigatória | P0 | L | Fixar contrato Zernio v2, escopos e vínculos de formulários | MP-001, MP-027 |
| 31 | MP-031 | KLEAD | Obrigatória | P0 | L | Adicionar transporte/configuração Zernio isolados e interface de conexão | MP-013, MP-030 |
| 32 | MP-032 | KLEAD | Obrigatória | P0 | XL | Implementar idempotência persistente de entrega e submissão canônica | MP-010, MP-030 |
| 33 | MP-033 | KLEAD | Obrigatória | P0 | L | Alimentar pipeline existente e comparar sem efeitos paralelos | MP-031, MP-032 |
| 34 | MP-034 | KLEAD | Obrigatória | P0 | L | Adicionar reconciliação limitada e troca controlada por vínculo | MP-033 |
| 35 | MP-035 | KLEAD | Obrigatória | P0 | L | Homologar KLEAD completo e formulário real autorizado | MP-008, MP-021, MP-029, MP-034 |
| 36 | MP-036 | DMFlow | Obrigatória | P0 | L | Adaptar imagens/workspace existentes ao Swarm e PG comum | MP-008, MP-010, MP-012, MP-014, MP-015 |
| 37 | MP-037 | DMFlow | Obrigatória | P0 | L | Verificar contrato/migração Zernio sem redesenhar fluxos | MP-030, MP-036 |
| 38 | MP-038 | DMFlow | Obrigatória | P0 | M | Verificar persistência e recuperação de tarefas/mídia | MP-022, MP-036, MP-037 |
| 39 | MP-039 | DMFlow | Obrigatória | P0 | M | Homologar comentários/DM/fluxos/inbox/workspaces preservados | MP-038 |
| 40 | MP-040 | Oferta Ativa | Obrigatória | P0 | M | Adaptar backend/volumes SQLite sem conversão de dados | MP-012, MP-013, MP-023 |
| 41 | MP-041 | Oferta Ativa | Obrigatória | P0 | L | Empacotar configuração/segredos Asterisk e rotas SIP/RTP | MP-011, MP-012, MP-013 |
| 42 | MP-042 | Oferta Ativa | Obrigatória | P0 | L | Integrar WSS autenticado e mídia bidirecional no navegador | MP-040, MP-041 |
| 43 | MP-043 | Oferta Ativa | Obrigatória | P0 | M | Homologar discador, agentes, relatórios e dados | MP-042 |
| 44 | MP-044 | Studio | Obrigatória | P0 | L | Fixar adaptação servidor/desktop e persistência delimitada | MP-004, MP-006, MP-025 |
| 45 | MP-045 | Studio | Obrigatória | P0 | XL | Empacotar motores Linux sem interface, FFmpeg e ONNX | MP-007, MP-044 |
| 46 | MP-046 | Studio | Obrigatória | P0 | XL | Adaptar credenciais Windows/assistente com segurança no servidor | MP-013, MP-044 |
| 47 | MP-047 | Studio | Obrigatória | P0 | L | Implementar metadados PG e estados persistentes de trabalho | MP-010, MP-044 |
| 48 | MP-048 | Studio | Obrigatória | P0 | XL | Adicionar API/trabalhador servidor autenticados e downloads autorizados | MP-025, MP-045, MP-046, MP-047 |
| 49 | MP-049 | Studio | Obrigatória | P0 | M | Aplicar identidade Studio preservando avisos/mídias/licenças | MP-002, MP-048 |
| 50 | MP-050 | Studio | Obrigatória | P0 | L | Homologar exportação, persistência, dispositivo e limites | MP-049 |
| 51 | MP-051 | Madison | Obrigatória | P0 | L | Adaptar web/agendador/agente existentes ao Swarm e PG comum | MP-008, MP-010, MP-012, MP-013, MP-024 |
| 52 | MP-052 | Madison | Obrigatória | P0 | L | Preservar isolamento do agente e aprovações humanas | MP-018, MP-051 |
| 53 | MP-053 | Madison | Obrigatória | P0 | M | Verificar recuperação do agendador, Git de empresas e modelos | MP-016, MP-051, MP-052 |
| 54 | MP-054 | Madison | Obrigatória | P0 | M | Conciliar marca de serviço alterado e expor saúde/versão mínimas | MP-002, MP-051 |
| 55 | MP-055 | Madison | Obrigatória | P0 | L | Homologar análise/chat/relatórios/regras e login servidor | MP-026, MP-053, MP-054 |
| 56 | MP-056 | DS | Obrigatória | P0 | M | Aprovar proposta visual e complementar exportações v0.2 existentes | MP-001, MP-002, MP-006 |
| 57 | MP-057 | Studio | Obrigatória | P1 | L | Aplicar tokens/navegação às26 visões existentes | MP-050, MP-056 |
| 58 | MP-058 | Madison | Obrigatória | P1 | L | Mapear tokens product/legacy e navegação existentes | MP-055, MP-056 |
| 59 | MP-059 | DMFlow | Obrigatória | P1 | M | Mapear componentes Tailwind3/React18 e navegação | MP-039, MP-056 |
| 60 | MP-060 | KLEAD | Obrigatória | P1 | L | Aplicar tema/navegação separados de disparos e entrada | MP-035, MP-056 |
| 61 | MP-061 | Oferta Ativa | Obrigatória | P1 | M | Aplicar tokens/navegação leves ao HTML de agente/admin | MP-043, MP-056 |
| 62 | MP-062 | Core | Obrigatória | P0 | L | Implementar dashboard na raiz e navegação ordenada | MP-020, MP-056 |
| 63 | MP-063 | Core | Obrigatória | P0 | L | Implementar adaptadores versionados somente leitura de estado | MP-035, MP-039, MP-043, MP-050, MP-055, MP-062 |
| 64 | MP-064 | Core | Obrigatória | P1 | M | Administrar referências de conexões e configurações | MP-013, MP-019, MP-062, MP-063 |
| 65 | MP-065 | Core | Obrigatória | P0 | M | Homologar dashboard, SSO, independência e indisponibilidade | MP-026, MP-057, MP-058, MP-059, MP-060, MP-061, MP-063, MP-064 |
| 66 | MP-069 | Instalador | Obrigatória | P0 | L | Implementar descoberta/pré-verificação somente leitura e propriedade | MP-007, MP-011, MP-013 |
| 67 | MP-070 | Instalador | Obrigatória | P0 | L | Implementar plano aprovado, estado, trava e adoção de configuração | MP-069 |
| 68 | MP-071 | Instalador | Obrigatória | P0 | L | Implementar DNS/TLS idempotentes e entrada exata | MP-012, MP-070 |
| 69 | MP-085 | IA da suíte | Obrigatória | P0 | L | Fixar catálogo dinâmico completo e contrato de credenciais/modelos | MP-001, MP-007, MP-013 |
| 70 | MP-086 | Identidade/Gmail | Obrigatória | P0 | L | Homologar cadastro e link central via Gmail com senha de aplicativo | MP-002, MP-019, MP-020 |
| 71 | MP-087 | DMFlow | Obrigatória | P0 | L | Retirar Resend e integrar Gmail/SSO e modelos dinâmicos | MP-022, MP-036, MP-085, MP-086 |
| 72 | MP-088 | Madison | Obrigatória | P0 | L | Adotar Gemini principal e catálogo dinâmico preservando os três ambientes | MP-024, MP-051, MP-085 |
| 73 | MP-089 | KLEAD | Obrigatória | P0 | L | Adicionar suporte Gemini e catálogo sem alterar regras SDR existentes | MP-021, MP-027, MP-085 |
| 74 | MP-090 | Studio | Obrigatória | P0 | L | Integrar preferência Gemini e catálogo mantendo motores locais | MP-025, MP-046, MP-085 |
| 75 | MP-072 | Instalador | Obrigatória | P0 | XL | Orquestrar dados, identidade e aplicativos por dependência | MP-010, MP-014, MP-015, MP-020, MP-035, MP-039, MP-043, MP-050, MP-055, MP-065, MP-070, MP-071, MP-086, MP-087, MP-088, MP-089, MP-090 |
| 76 | MP-073 | Instalador | Obrigatória | P0 | XL | Implementar retomada, atualização e reversão seguras | MP-016, MP-072 |
| 77 | MP-074 | Instalador | Obrigatória | P0 | L | Homologar instalação limpa, repetição, adoção e recuperação | MP-069, MP-070, MP-071, MP-072, MP-073 |
| 78 | MP-075 | Qualidade da suíte | Obrigatória | P0 | L | Executar regressão integrada e independente completa | MP-065, MP-074, MP-085, MP-086, MP-087, MP-088, MP-089, MP-090 |
| 79 | MP-076 | Qualidade da suíte | Obrigatória | P0 | L | Concluir proteção, revisão de dependências/imagens/segredos | MP-018, MP-074, MP-075 |
| 80 | MP-077 | Qualidade da suíte | Obrigatória | P0 | L | Medir capacidade e concorrência da suíte na VPS única | MP-017, MP-075 |
| 81 | MP-078 | Qualidade da suíte | Obrigatória | P0 | XL | Ensaiar desastre, restauração completa e retorno de versão | MP-016, MP-073, MP-075 |
| 82 | MP-079 | Liberação | Obrigatória | P0 | L | Preparar manifesto público permitido e pacote operacional | MP-002, MP-007, MP-076, MP-077, MP-078 |
| 83 | MP-080 | Liberação | Obrigatória | P0 | S | Apresentar versão completa para aprovação explícita de liberação | MP-079 |
| 84 | MP-066 | Madison/KLEAD | Opcional | P2 | L | Adaptador opcional de agregados comerciais por campanha | MP-035, MP-055, MP-063 |
| 85 | MP-067 | Oferta Ativa/KLEAD | Opcional | P2 | M | Encaminhamento opcional explícito de chamada/oportunidade | MP-035, MP-043 |
| 86 | MP-068 | Studio/Zernio | Opcional | P2 | L | Integração opcional de exportação com rascunho/publicação | MP-030, MP-050 |
| 87 | MP-081 | Oferta Ativa | Opcional | P3 | XL | Migração opcional SQLite→PostgreSQL do Oferta Ativa | MP-008, MP-043, MP-078 |
| 88 | MP-082 | Studio | Opcional | P3 | L | Migração opcional dos metadados SQLite YouTube preservados | MP-050, MP-078 |
| 89 | MP-083 | Studio | Opcional | P3 | L | Homologação opcional GPU para renderização/transcrição | MP-050, MP-077 |
| 90 | MP-084 | Suíte | Futura | P4 | XL | Estudo futuro de múltiplas VPS e SaaS distribuído | MP-080 |

## Contratos individuais

### MP-001 — Aprovar o plano mestre e fixar autorização por tarefa

- Aplicativo: Suíte.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: S.
- Dependências: Nenhuma.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Escopo ambíguo pode autorizar execução indevida.
- Critérios de aceite: Registrar hash aprovado, escopo obrigatório/opcional e próxima tarefa específica; sem aplicação em lote.
- Testes: Revisar links dos capítulos/backlog e decisões de Rica.
- Reversão: Preservar versão anterior do plano; sem efeitos operacionais.

Arquivos envolvidos:

- PREVISTO: `docs/master-plan/00-master-plan.md`.

### MP-002 — Verificar direitos de fontes, mídias, dependências e distribuição pública

- Aplicativo: Suíte.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-001.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Repositório público pode expor material proprietário/clientes ou marcas sem autorização.
- Critérios de aceite: Lista permitida por módulo, histórico e mídia, com avisos aceitos antes de importar/publicar.
- Testes: Revisar licenças, exclusões pessoais e contextos de imagens/compilação.
- Reversão: Preservar arquivos locais e avisos anteriores; sem importação pública.

Arquivos envolvidos:

- EXISTENTE: `KLEAD-main/KLEAD-main/LICENSE.md`.
- EXISTENTE: `ofertaativa-main/ofertaativa-main/LICENSE.md`.
- EXISTENTE: `madison-main/madison-main/LICENSE`.
- EXISTENTE: `madison-main/madison-main/TRADEMARK.md`.
- EXISTENTE: `volktra-editor-main/LICENSE`.
- PREVISTO: `third-party/notices/`.

### MP-003 — Recuperar referências verificadas e preservar históricos/diferenças locais

- Aplicativo: Suíte.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-002.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Fontes ZIP sem Git local; versão remota atual pode diferir.
- Critérios de aceite: Referências/bundles/objetos verificados e comparação com3.505 arquivos; diferenças preservadas.
- Testes: Verificar bundles, referências e comparação SHA256 independente.
- Reversão: Manter arquivos e bundles originais; não remover .git interno.

Arquivos envolvidos:

- PREVISTO: `third-party/provenance/`.
- PREVISTO: `docs/master-plan/_evidence/`.

### MP-004 — Estabelecer referências funcionais independentes e isoladas

- Aplicativo: Suíte.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-003.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Inicialização pode alterar schema ou chamar provedores.
- Critérios de aceite: Registrar dados sintéticos, provedores simulados e testes/compilações relevantes por módulo.
- Testes: Executar suítes atuais em ambiente isolado e autorizado, sem efeitos reais externos.
- Reversão: Descartar apenas ambiente de teste próprio; preservar originais/dados.

Arquivos envolvidos:

- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/backend/tests/test_webhook_inbound_flow.py`.
- EXISTENTE: `DmFlow-main/DmFlow-main/package.json`.
- EXISTENTE: `madison-main/madison-main/package.json`.
- EXISTENTE: `ofertaativa-main/ofertaativa-main/backend/tests`.
- EXISTENTE: `volktra-editor-main/package.json`.

### MP-005 — Fixar mapa de importação com preservação de histórico e inclusão revisada

- Aplicativo: Suíte.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: M.
- Dependências: MP-003, MP-004.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: README de referência pode sobrescrever fonte real; histórico privado pode vazar.
- Critérios de aceite: Mapa apps/{studio,madison,dmflow,klead,oferta-ativa,core} aprovado; preservar travamentos e READMEs.
- Testes: Simular inclusões e revisar árvores/hashes.
- Reversão: Reverter mapa documental; preservar árvores/históricos originais.

Arquivos envolvidos:

- PREVISTO: `docs/monorepo.md`.
- PREVISTO: `third-party/provenance/import-map.json`.

### MP-006 — Importar aplicativos autorizados como unidades independentes

- Aplicativo: Suíte.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: XL.
- Dependências: MP-005.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Alterações de caminhos/compilação ou achatamento acidental de histórico.
- Critérios de aceite: Commits revisáveis por aplicativo; históricos/diferenças/workspaces preservados; sem mover pastas originais.
- Testes: Comparar manifestos/hashes e repetir referência independente de compilação/testes.
- Reversão: Reverter commits importados; preservar originais/bundles/dados operacionais.

Arquivos envolvidos:

- PREVISTO: `apps/studio/`.
- PREVISTO: `apps/madison/`.
- PREVISTO: `apps/dmflow/`.
- PREVISTO: `apps/klead/`.
- PREVISTO: `apps/oferta-ativa/`.

### MP-007 — Resolver versões imutáveis de imagens/ambientes e origem das compilações

- Aplicativo: Infraestrutura.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-006.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Tags/digests/plataformas podem variar ou não existir.
- Critérios de aceite: Registrar digests, plataformas, bases, ambientes, fontes, correções e SBOM; PG idêntico; sem latest.
- Testes: Verificar manifestos/origem no registro e compilações qualificadas reproduzíveis.
- Reversão: Usar conjunto anterior aceito; bloquear imagem incompatível sem substituir silenciosamente.

Arquivos envolvidos:

- PREVISTO: `infrastructure/releases/manifest.json`.
- EXISTENTE: `KLEAD-main/KLEAD-main/scripts/build-evolution-go-redacted.sh`.
- EXISTENTE: `DmFlow-main/DmFlow-main/infra/minio/Dockerfile`.

### MP-008 — Homologar aplicativos e schemas Evolution no PostgreSQL18.7

- Aplicativo: Infraestrutura.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: XL.
- Dependências: MP-004, MP-007.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Mudanças PG14/16 em drivers/DDL/extensões podem quebrar comportamentos.
- Critérios de aceite: Testes de módulo/driver/schema/RLS/transação passam na imagem comum ou geram bloqueio explícito.
- Testes: Restaurar schemas sintéticos; testar KLEAD/Evolution/Prisma/Drizzle/Keycloak/metadados Studio.
- Reversão: Preservar dados e volumes das versões originais; sem troca em produção.

Arquivos envolvidos:

- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/backend/requirements.txt`.
- EXISTENTE: `DmFlow-main/DmFlow-main/packages/db/prisma/schema.prisma`.
- EXISTENTE: `madison-main/madison-main/packages/core/db/migrate.ts`.
- PREVISTO: `tests/integration/postgres18/`.

### MP-009 — Ensaiar atualização principal PostgreSQL e restauração de dados

- Aplicativo: Infraestrutura.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: XL.
- Dependências: MP-008.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Perda de dados, volume incorreto ou suposição de downgrade.
- Critérios de aceite: Contagens/IDs/restrições e comportamento equivalentes após restaurar em18.7; backups antigos utilizáveis.
- Testes: Backup lógico com escritores pausados, restauração, integridade e reversão isolados.
- Reversão: Restaurar cluster/binários originais; conciliar escritas posteriores antes de reverter.

Arquivos envolvidos:

- EXISTENTE: `KLEAD-main/KLEAD-main/scripts/pg-backup.sh`.
- PREVISTO: `infrastructure/data/postgres-upgrade/`.
- PREVISTO: `tests/restore/`.

### MP-010 — Provisionar bancos/perfis independentes e registro de migrações

- Aplicativo: Infraestrutura.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: M.
- Dependências: MP-009.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Acesso entre bancos ou seed destrutivo repetido.
- Critérios de aceite: Perfis restritos para imobos/identity/klead/Evolution/dmflow/madison/studio; nenhum app superusuário.
- Testes: Testar negação de conexão/permissões, criação/seed idempotentes e registro de falhas.
- Reversão: Restaurar permissões/configuração anteriores; preservar dados e retirar apenas acesso novo.

Arquivos envolvidos:

- PREVISTO: `infrastructure/data/databases/`.
- PREVISTO: `infrastructure/data/migration-ledger/`.

### MP-011 — Homologar Swarm, recursos e volumes na VPS única

- Aplicativo: Infraestrutura.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-007.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Volumes podem reagendar incorretamente; renderização prejudica chamadas/inbox.
- Critérios de aceite: Um gerenciador, identificação de propriedade, recursos/caminhos persistentes/sem root e inventário.
- Testes: Testar reinício/reagendamento no mesmo host, limites disco/memória e propriedade.
- Reversão: Restaurar configuração própria anterior; nunca remover stacks/volumes alheios.

Arquivos envolvidos:

- PREVISTO: `infrastructure/swarm/platform/`.
- PREVISTO: `infrastructure/swarm/resources/`.

### MP-012 — Implementar entrada comum, redes e mapa exato de rotas

- Aplicativo: Infraestrutura.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-011.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Conflitos de Host/caminho ou administração exposta.
- Critérios de aceite: Um Traefik, domínio raiz com subdomínios, portas explícitas/redes privadas; provedor de arquivos padrão.
- Testes: Testar prioridade, WebSocket, callback, saúde e negação de portas externas.
- Reversão: Restaurar versão de rotas próprias; preservar rotas/certificados alheios.

Arquivos envolvidos:

- EXISTENTE: `KLEAD-main/KLEAD-main/docker-stack.yml`.
- EXISTENTE: `DmFlow-main/DmFlow-main/infra/docker-stack.yml`.
- EXISTENTE: `ofertaativa-main/ofertaativa-main/docker-stack.yml`.
- PREVISTO: `infrastructure/ingress/`.

### MP-013 — Implementar adoção e rotação de configurações/segredos

- Aplicativo: Infraestrutura.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-010, MP-011.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Redefinir chaves pode bloquear usuários ou perder credenciais.
- Critérios de aceite: Preservar valores atuais; segredos montados por serviço; *_FILE validado; logs sem valores.
- Testes: Testar segredo ausente/inválido/rotacionado e ausência em labels/compilação/logs.
- Reversão: Restaurar versão/montagem anterior; preservar material criptográfico.

Arquivos envolvidos:

- EXISTENTE: `KLEAD-main/KLEAD-main/.env.example`.
- EXISTENTE: `DmFlow-main/DmFlow-main/.env.example`.
- EXISTENTE: `madison-main/madison-main/packages/config/.env.schema`.
- EXISTENTE: `ofertaativa-main/ofertaativa-main/.env.example`.
- PREVISTO: `infrastructure/secrets/`.

### MP-014 — Homologar persistência Redis/BullMQ e ACL

- Aplicativo: Infraestrutura.
- Classificação: Obrigatória. Prioridade: P1. Complexidade: M.
- Dependências: MP-011, MP-013.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Perda de tarefas ou expulsão de dados compromete automações.
- Critérios de aceite: Redis DMFlow dedicado família7 com imagem fixa; persistência/fila/autenticação testadas.
- Testes: Reiniciar Redis/trabalhador; testar pendências/repetições/atrasos/ACL.
- Reversão: Restaurar snapshot/configuração compatíveis; preservar IDs de tarefas.

Arquivos envolvidos:

- EXISTENTE: `DmFlow-main/DmFlow-main/worker/src/lib/queue.ts`.
- EXISTENTE: `DmFlow-main/DmFlow-main/worker/src/engine/job-once.ts`.
- PREVISTO: `infrastructure/data/redis/`.

### MP-015 — Empacotar MinIO existente fixado e políticas privadas

- Aplicativo: Infraestrutura.
- Classificação: Obrigatória. Prioridade: P1. Complexidade: M.
- Dependências: MP-007, MP-011, MP-013.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Mídia pública, imagem incompatível ou propriedade ausente.
- Critérios de aceite: Receita original fixada, bucket/credenciais DMFlow e administração privada; Studio em tarefa separada.
- Testes: Testar objeto privado, expiração de URL, upload/download e restauração.
- Reversão: Imagem/política compatíveis anteriores; manter objetos/volumes/versões.

Arquivos envolvidos:

- EXISTENTE: `DmFlow-main/DmFlow-main/infra/minio/Dockerfile`.
- EXISTENTE: `DmFlow-main/DmFlow-main/backend/src/routes/media.ts`.
- PREVISTO: `infrastructure/data/storage/`.

### MP-016 — Implementar backups consistentes e primeiro ensaio isolado

- Aplicativo: Infraestrutura.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-009, MP-013, MP-015.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Backup só PG omite arquivos/segredos/SQLite/Evolution.
- Critérios de aceite: Backup coordenado de bancos/arquivos/SQLite/empresa/identidade/Evolution, opção externa criptografada e restauração medida.
- Testes: Captura SQLite segura com WAL, restauração de perfis/arquivos e recuperação de chaves.
- Reversão: Manter repositório de backup anterior verificado e dados-fonte somente leitura.

Arquivos envolvidos:

- EXISTENTE: `KLEAD-main/KLEAD-main/scripts/pg-backup.sh`.
- EXISTENTE: `ofertaativa-main/ofertaativa-main/backend/models.py`.
- EXISTENTE: `volktra-editor-main/interface/youtube/armazem.mjs`.
- PREVISTO: `infrastructure/backup/`.

### MP-017 — Implementar monitoramento, logs limitados e alertas úteis

- Aplicativo: Infraestrutura.
- Classificação: Obrigatória. Prioridade: P1. Complexidade: M.
- Dependências: MP-011, MP-013.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Logs ilimitados ou saúde apenas HTTP induzem erro.
- Critérios de aceite: Métricas privadas, recursos/backup/TLS/filas/provedores, retenção e ocultação; destino explícito de alertas.
- Testes: Simular falha de serviço/dependência, backup antigo e atraso de fila.
- Reversão: Regras anteriores; preservar diagnóstico sem dados pessoais brutos.

Arquivos envolvidos:

- PREVISTO: `infrastructure/monitoring/`.
- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/backend/main.py`.
- EXISTENTE: `DmFlow-main/DmFlow-main/backend/src/index.ts`.

### MP-018 — Resolver pontualmente achados de segurança que bloqueiam liberação

- Aplicativo: Infraestrutura.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-004, MP-012, MP-013.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: URLs/chaves globais herdadas ou permissões de agente continuam exploráveis.
- Critérios de aceite: Revisar achados e corrigir somente pontos autorizados com regressão; sem redesenho global.
- Testes: Propriedade, URL, credenciais, SSRF e regressões com simulação.
- Reversão: Correção segura anterior ou bloquear exposição afetada; não restaurar rota pública insegura silenciosamente.

Arquivos envolvidos:

- EXISTENTE: `KLEAD-main/KLEAD-main/docs/security/distribution-audit-2026-11-01.md`.
- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/backend/routers/instances.py`.
- PREVISTO: `tests/security/`.

### MP-019 — Fixar contratos OIDC de identidade, perfis, sessões e vínculos

- Aplicativo: Identidade.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: M.
- Dependências: MP-001, MP-004.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Tomada por e-mail, permissões amplas ou cookie compartilhado.
- Critérios de aceite: Emissor+subject, clientes/callbacks exatos, RBAC/sessão/logout/indisponibilidade locais aceitos.
- Testes: Modelo de ameaças e casos conhecidos/sem vínculo/desativados/perfis.
- Reversão: Reverter contrato proposto; manter autenticação original.

Arquivos envolvidos:

- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/backend/services/auth_service.py`.
- EXISTENTE: `DmFlow-main/DmFlow-main/backend/src/lib/auth.ts`.
- EXISTENTE: `ofertaativa-main/ofertaativa-main/backend/auth.py`.
- EXISTENTE: `madison-main/madison-main/apps/web/libs/auth/madison-auth.ts`.
- PREVISTO: `docs/identidade-e-dados.md`.

### MP-020 — Provisionar realm/clientes Keycloak e acesso inicial protegido

- Aplicativo: Identidade.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-010, MP-012, MP-013, MP-019.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Administração pública, modo desenvolvimento ou emissor/proxy incorretos.
- Critérios de aceite: Produção26.8.4, banco identity próprio, emissor/callbacks exatos, métricas privadas e recuperação.
- Testes: Descoberta/login/código/PKCE/clientes, reinício/backup/restauração realm.
- Reversão: Configuração/imagem IdP anterior e backup testado; logins locais preservados.

Arquivos envolvidos:

- PREVISTO: `infrastructure/identity/`.
- PREVISTO: `installer/adapters/identity/`.

### MP-021 — Adicionar adaptador OIDC delimitado para usuário/sessão existentes

- Aplicativo: KLEAD.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-018, MP-019, MP-020.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Desvio de propriedade de instância ou permissões SDR alteradas.
- Critérios de aceite: SSO cria sessão local no padrão existente com vínculo explícito usuário/instância; autorização preservada.
- Testes: Login direto, negação entre instâncias, login original e permissões de respostas/roleta.
- Reversão: Desabilitar entrada OIDC; usar login original aprovado e revogar sessões novas com segurança.

Arquivos envolvidos:

- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/backend/services/auth_service.py`.
- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/backend/routers/auth.py`.
- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/frontend/lib/auth.ts`.
- PREVISTO: `apps/klead/dashboard/backend/services/oidc_service.py`.

### MP-022 — Adicionar OIDC preservando sessões de workspace

- Aplicativo: DMFlow.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-019, MP-020.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Acesso incorreto ao workspace ou repetição de token/sessão.
- Critérios de aceite: Vínculos explícitos subject→usuário/workspace, AuthSession/jti preservados e transição magic link controlada.
- Testes: Workspace/usuário incorretos, logout/revogação, e-mail de login e jti.
- Reversão: Adaptador/configuração anteriores; manter vínculos e revogar sessões introduzidas.

Arquivos envolvidos:

- EXISTENTE: `DmFlow-main/DmFlow-main/backend/src/routes/auth.ts`.
- EXISTENTE: `DmFlow-main/DmFlow-main/backend/src/lib/auth.ts`.
- EXISTENTE: `DmFlow-main/DmFlow-main/packages/db/prisma/schema.prisma`.

### MP-023 — Adicionar OIDC aos perfis locais de agente/admin/gerente

- Aplicativo: Oferta Ativa.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-019, MP-020.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Login central pode virar superadmin telefônico silenciosamente.
- Critérios de aceite: Vínculo autorizado de identidade/agente; perfis/sessões SQLite originais intactos.
- Testes: Permissões por perfil, negação de configuração de tronco e regressão de chamadas/sessões.
- Reversão: Desativar adaptador; preservar política original e backup do banco.

Arquivos envolvidos:

- EXISTENTE: `ofertaativa-main/ofertaativa-main/backend/auth.py`.
- EXISTENTE: `ofertaativa-main/ofertaativa-main/backend/main.py`.
- EXISTENTE: `ofertaativa-main/ofertaativa-main/backend/models.py`.

### MP-024 — Implementar modo servidor público OIDC explícito

- Aplicativo: Madison.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: XL.
- Dependências: MP-019, MP-020.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Remover proteção loopback expõe login local de proprietário.
- Critérios de aceite: Modo servidor autenticado novo com origem/sessão/propriedade restritos; modo local continua privado.
- Testes: Host público, CSRF, workspace sem vínculo, aprovações e escalada do agente.
- Reversão: Retornar somente ao modo privado original; não simular loopback em proxy público.

Arquivos envolvidos:

- EXISTENTE: `madison-main/madison-main/apps/web/libs/auth/local-request.ts`.
- EXISTENTE: `madison-main/madison-main/apps/web/libs/auth/local-auth.ts`.
- EXISTENTE: `madison-main/madison-main/apps/web/libs/auth/madison-auth.ts`.
- PREVISTO: `apps/madison/apps/web/libs/auth/server-auth.ts`.

### MP-025 — Adicionar sessão servidor e propriedade de projetos

- Aplicativo: Studio.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: XL.
- Dependências: MP-019, MP-020.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Endpoints locais de arquivos/processos expostos sem autorização.
- Critérios de aceite: Modo servidor OIDC/sessão local, propriedade por projeto e autorização por rota; modo local preservado.
- Testes: Negar projeto/arquivo/processo entre usuários; CSRF/Host e exportação autorizada.
- Reversão: Modo privado original, dados/credenciais preservados e sessões servidor revogadas.

Arquivos envolvidos:

- EXISTENTE: `volktra-editor-main/interface/servidor.mjs`.
- EXISTENTE: `volktra-editor-main/interface/youtube/rotas.mjs`.
- PREVISTO: `apps/studio/interface/server-auth.mjs`.

### MP-026 — Homologar SSO, logout, revogação, rotação e recuperação

- Aplicativo: Identidade.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-021, MP-022, MP-023, MP-024, MP-025.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Logout parcial ou IdP fora causa desvio inseguro/bloqueio.
- Critérios de aceite: Cada app abre sem Core; sessões expiram/revogam conforme contrato; acesso de emergência restrito/auditado.
- Testes: Logout central/local, desativação, rotação JWKS, relógio e falhas Core/IdP.
- Reversão: Controles por app/configuração IdP anterior; sem acesso público alternativo inseguro.

Arquivos envolvidos:

- PREVISTO: `tests/integration/identity/`.
- PREVISTO: `docs/operations/identity-recovery.md`.

### MP-027 — Fixar referência de comportamento SDR/IA/roleta/CRM preservado

- Aplicativo: KLEAD.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: M.
- Dependências: MP-004, MP-006.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Remoção de disparos pode afetar funções mantidas.
- Critérios de aceite: Efeitos esperados de SDR/respostas/follow-up/roleta/inbox/CRM/funil/histórico registrados.
- Testes: Suítes relevantes com provedores simulados e histórico preservado.
- Reversão: Somente referências/documentação; manter base original de fonte/dados.

Arquivos envolvidos:

- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/backend/tests/test_responder_service.py`.
- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/backend/tests/test_scheduler.py`.
- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/backend/tests/test_assignment_roleta.py`.
- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/backend/tests/test_outbound_routing.py`.

### MP-028 — Bloquear novos disparos e parar tarefas existentes com segurança

- Aplicativo: KLEAD.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: M.
- Dependências: MP-027.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Repetição/admin/API ainda dispara; parada perde histórico.
- Critérios de aceite: Nenhum início/geração/envio/repetição em massa por perfil; cancelamento/drenagem/progresso/histórico mantidos.
- Testes: Negação de APIs/chamadores/repetições, parada segura e suíte das funções preservadas.
- Reversão: Código anterior apenas por decisão explícita; nunca reabilitar disparos automaticamente.

Arquivos envolvidos:

- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/backend/services/campaign_service.py`.
- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/backend/routers/instances.py`.
- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/backend/services/plans.py`.

### MP-029 — Remover apenas referências de interface/cliente/execução de disparos

- Aplicativo: KLEAD.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: M.
- Dependências: MP-028.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Excluir páginas/auxiliares compartilhados quebra inbox/SDR/Meta Ads.
- Critérios de aceite: Retirar apenas abas/ações/chamadores de disparos; preservar roleta/envio individual/campanhas Meta/histórico.
- Testes: Ausência de caminho de disparo na interface e regressão SDR/inbox/roleta/CRM/transporte.
- Reversão: Par de imagens frontend/backend compatível; bloqueio de disparos permanece ativo.

Arquivos envolvidos:

- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/frontend/app/instances/[id]/page.tsx`.
- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/frontend/lib/api.ts`.
- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/backend/main.py`.
- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/backend/core/state.py`.

### MP-030 — Fixar contrato Zernio v2, escopos e vínculos de formulários

- Aplicativo: KLEAD.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-001, MP-027.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Incompatibilidade v1/v2, permissão de leads ausente ou cliente errado.
- Critérios de aceite: Schemas/assinatura/versão/cursores fixados e conta/perfil/página/formulário→instância explícitos; plano/custo autorizados antes do teste.
- Testes: Casos válidos/inválidos offline, capacidades/escopos e leitura real só quando autorizada.
- Reversão: Preservar Meta direto e vínculos anteriores; não ativar nova autoridade.

Arquivos envolvidos:

- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/backend/routers/meta_oauth.py`.
- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/backend/services/meta_oauth_pg_service.py`.
- PREVISTO: `apps/klead/docs/integrations/zernio-contract.md`.

### MP-031 — Adicionar transporte/configuração Zernio isolados e interface de conexão

- Aplicativo: KLEAD.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-013, MP-030.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Vazamento de segredo ou colisão de rota dinâmica.
- Critérios de aceite: Configuração de conexão/estado/vínculos autenticada; webhook assinado separado; integrações atuais mantidas.
- Testes: Perfil/instância incorretos, ocultação, timeout/429 e precedência de rotas.
- Reversão: Desativar interface/roteador novo; preservar credenciais e Meta/Evolution.

Arquivos envolvidos:

- PREVISTO: `apps/klead/dashboard/backend/services/zernio_service.py`.
- PREVISTO: `apps/klead/dashboard/backend/routers/zernio.py`.
- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/frontend/app/settings/meta/page.tsx`.
- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/frontend/lib/api.ts`.

### MP-032 — Implementar idempotência persistente de entrega e submissão canônica

- Aplicativo: KLEAD.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: XL.
- Dependências: MP-010, MP-030.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Registro único não impede efeitos repetidos; duas entradas duplicam contato.
- Critérios de aceite: Resultado inserido/duplicado, estado recuperável de tarefa/concessão/efeito; submissão Meta comum por vínculo direto/Zernio; schema aditivo.
- Testes: Concorrência/repetição/Meta direto+Zernio/falha antes/depois/reinício e isolamento de clientes.
- Reversão: Desativar consumidor novo; manter tabelas/eventos aditivos e app compatível; não excluir dados.

Arquivos envolvidos:

- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/backend/services/meta_pg_service.py`.
- PREVISTO: `apps/klead/dashboard/backend/services/lead_ingestion_service.py`.
- PREVISTO: `apps/klead/dashboard/backend/migrations/lead_ingestion/`.

### MP-033 — Alimentar pipeline existente e comparar sem efeitos paralelos

- Aplicativo: KLEAD.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-031, MP-032.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Nova entrada inicia ou desativa SDR/CRM contra a política atual.
- Critérios de aceite: Política de formulário e SDR/respostas globais preservados; comparação sem escrita/mensagem duplicada.
- Testes: Campos/origem/consentimento, sem telefone/vínculo ambíguo, submissões distintas mesmo telefone e regressão CRM/inbox/roleta.
- Reversão: Retornar vínculo ao Meta direto; manter deduplicação comum e registros de comparação.

Arquivos envolvidos:

- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/backend/main.py`.
- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/backend/routers/webhook.py`.
- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/backend/services/conversation_pg_service.py`.

### MP-034 — Adicionar reconciliação limitada e troca controlada por vínculo

- Aplicativo: KLEAD.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-033.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Leads perdidos, recuperação duplicada ou custo sem limite.
- Critérios de aceite: Cursores/sobreposição/tentativas limitados, revisão de pendentes/falhas; uma autoridade por vínculo; métricas/CAPI separados.
- Testes: Paginação/atraso/429/revogação/entrega tardia e retorno seguro.
- Reversão: Trocar autoridade mantendo registro comum de identidades; sem desligar Meta globalmente.

Arquivos envolvidos:

- PREVISTO: `apps/klead/dashboard/backend/services/zernio_reconciliation.py`.
- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/backend/services/scheduler.py`.
- PREVISTO: `apps/klead/docs/operations/zernio-cutover.md`.

### MP-035 — Homologar KLEAD completo e formulário real autorizado

- Aplicativo: KLEAD.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-008, MP-021, MP-029, MP-034.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Sucesso do provedor é confundido com preservação das regras.
- Critérios de aceite: Formulário real autorizado, duplicidade segura e SDR/IA/roleta/follow-up/CRM aceitos; sem disparos.
- Testes: Conta de teste ponta a ponta e matriz sintética de falha/concorrência/regressão.
- Reversão: Voltar sinalizador/imagens mantendo deduplicação; integração direta como contingência testada.

Arquivos envolvidos:

- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/backend/tests/test_meta_webhooks.py`.
- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/backend/tests/test_meta_capi_transport_independence.py`.
- PREVISTO: `tests/integration/klead/`.

### MP-036 — Adaptar imagens/workspace existentes ao Swarm e PG comum

- Aplicativo: DMFlow.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-008, MP-010, MP-012, MP-014, MP-015.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Seed/ordem/URL pública Compose diferem no Swarm.
- Critérios de aceite: Workspaces/travamentos/tarefas preservados, PG18, registro de migração/seed protegido e prefixo correto.
- Testes: Compilação, repetição de migração, URL Next/callbacks e banco.
- Reversão: Imagens/ambiente/rotas anteriores compatíveis; preservar volumes e verificar schema.

Arquivos envolvidos:

- EXISTENTE: `DmFlow-main/DmFlow-main/infra/docker-stack.yml`.
- EXISTENTE: `DmFlow-main/DmFlow-main/backend/Dockerfile`.
- EXISTENTE: `DmFlow-main/DmFlow-main/frontend/Dockerfile`.
- EXISTENTE: `DmFlow-main/DmFlow-main/worker/Dockerfile`.

### MP-037 — Verificar contrato/migração Zernio sem redesenhar fluxos

- Aplicativo: DMFlow.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-030, MP-036.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Atualização v2 indiscriminada quebra IDs/assinaturas/callbacks.
- Critérios de aceite: IDs de conta/workspace e semântica preservados; diferenças v2 fixadas e isoladas antes de perder suporte.
- Testes: Payload/versão/assinatura/permissão/429/conexão atuais e novos.
- Reversão: Conector anterior suportado e controle por conexão; preservar IDs/histórico.

Arquivos envolvidos:

- EXISTENTE: `DmFlow-main/DmFlow-main/backend/src/routes/zernio.ts`.
- EXISTENTE: `DmFlow-main/DmFlow-main/backend/src/routes/webhooks.ts`.
- EXISTENTE: `DmFlow-main/DmFlow-main/backend/src/lib/zernio-webhook.ts`.
- EXISTENTE: `DmFlow-main/DmFlow-main/worker/src/services/instagram.ts`.

### MP-038 — Verificar persistência e recuperação de tarefas/mídia

- Aplicativo: DMFlow.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: M.
- Dependências: MP-022, MP-036, MP-037.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Fluxo/envio duplicado ou acesso público a mídia privada.
- Critérios de aceite: Comportamento pretendido persiste ao reiniciar trabalhador/Redis; mídia/armazenamento autorizados e estado de fila.
- Testes: Callbacks repetidos/concorrentes, encerrar trabalhador, recuperar trava, expirar objeto e negar workspace alheio.
- Reversão: Trabalhador/configuração anteriores; manter IDs, registro de eventos e objetos.

Arquivos envolvidos:

- EXISTENTE: `DmFlow-main/DmFlow-main/worker/src/engine/executor.ts`.
- EXISTENTE: `DmFlow-main/DmFlow-main/worker/src/engine/job-once.ts`.
- EXISTENTE: `DmFlow-main/DmFlow-main/worker/src/engine/contact-lock.ts`.
- EXISTENTE: `DmFlow-main/DmFlow-main/backend/src/routes/media.ts`.

### MP-039 — Homologar comentários/DM/fluxos/inbox/workspaces preservados

- Aplicativo: DMFlow.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: M.
- Dependências: MP-038.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Teste parcial do conector é informado como entrega completa.
- Critérios de aceite: Conta autorizada para comentário/DM e funções editor/fluxo/tag/inbox aceitas.
- Testes: Suítes existentes e ida/volta controlada no provedor com reinício.
- Reversão: Imagem/conector anteriores após conferir compatibilidade de dados/tarefas.

Arquivos envolvidos:

- EXISTENTE: `DmFlow-main/DmFlow-main/package.json`.
- PREVISTO: `tests/integration/dmflow/`.

### MP-040 — Adaptar backend/volumes SQLite sem conversão de dados

- Aplicativo: Oferta Ativa.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: M.
- Dependências: MP-012, MP-013, MP-023.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Caminho/seed/reinício sobrescreve banco/usuários.
- Critérios de aceite: Um escritor/backend, volumes explícitos de SQLite/importações/configuração; sem reescrita PG obrigatória.
- Testes: Schema/adoção/reinício/contagens/sessão/backup SQLite.
- Reversão: Imagem/cópia anterior com conciliação de escritas; preservar arquivo-fonte.

Arquivos envolvidos:

- EXISTENTE: `ofertaativa-main/ofertaativa-main/docker-stack.yml`.
- EXISTENTE: `ofertaativa-main/ofertaativa-main/backend/Dockerfile`.
- EXISTENTE: `ofertaativa-main/ofertaativa-main/backend/models.py`.
- EXISTENTE: `ofertaativa-main/ofertaativa-main/backend/migrations.py`.

### MP-041 — Empacotar configuração/segredos Asterisk e rotas SIP/RTP

- Aplicativo: Oferta Ativa.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-011, MP-012, MP-013.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Publicação no host/NAT/codecs ou administração ampla.
- Critérios de aceite: Imagem original fixada, semântica preservada, portas5060/10000–10100 aprovadas e ARI privado; pjsip.conf gerado de configurações privadas validadas.
- Testes: Portas/firewall/NAT/registro/faixa RTP/credenciais e regressão de configuração.
- Reversão: Configuração/imagem anteriores; manter sessões/CDR/backups.

Arquivos envolvidos:

- PREVISTO: `apps/oferta-ativa/asterisk/pjsip.conf`.
- EXISTENTE: `ofertaativa-main/ofertaativa-main/asterisk/rtp.conf`.
- EXISTENTE: `ofertaativa-main/ofertaativa-main/asterisk/ari.conf`.
- EXISTENTE: `ofertaativa-main/ofertaativa-main/docker-stack.yml`.

### MP-042 — Integrar WSS autenticado e mídia bidirecional no navegador

- Aplicativo: Oferta Ativa.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-040, MP-041.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: HTTP funciona mas áudio/ICE falha ou WebSocket administrativo vaza.
- Critérios de aceite: Somente sinalização necessária autenticada; agente autorizado, áudio nos dois sentidos, transferência/desligamento.
- Testes: Chamada real aprovada, ARI indevido bloqueado e falhas WSS/NAT/mídia.
- Reversão: Rota/configuração WSS própria anterior; parar novas chamadas antes de reverter mídia.

Arquivos envolvidos:

- EXISTENTE: `ofertaativa-main/ofertaativa-main/asterisk/http.conf`.
- EXISTENTE: `ofertaativa-main/ofertaativa-main/frontend/atendimento.html`.
- EXISTENTE: `ofertaativa-main/ofertaativa-main/frontend/agent.js`.
- EXISTENTE: `ofertaativa-main/ofertaativa-main/backend/rtp_monitor.py`.

### MP-043 — Homologar discador, agentes, relatórios e dados

- Aplicativo: Oferta Ativa.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: M.
- Dependências: MP-042.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Mudanças alteram cadência/perfis/resultados de campanha/contato.
- Critérios de aceite: Campanhas/chamadas/agentes/transferência/relatórios/sessões equivalentes; funcionar sem KLEAD/Core.
- Testes: Tronco autorizado, contatos sintéticos importados e recuperação de ponte falha.
- Reversão: App/Asterisk anteriores e backup; conciliar registros sem apagar.

Arquivos envolvidos:

- EXISTENTE: `ofertaativa-main/ofertaativa-main/backend/dialer.py`.
- EXISTENTE: `ofertaativa-main/ofertaativa-main/backend/calls.py`.
- EXISTENTE: `ofertaativa-main/ofertaativa-main/backend/bridge_cleanup.py`.
- EXISTENTE: `ofertaativa-main/ofertaativa-main/backend/call_reports.py`.

### MP-044 — Fixar adaptação servidor/desktop e persistência delimitada

- Aplicativo: Studio.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-004, MP-006, MP-025.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Premissas desktop/processos/arquivos expõem ações inseguras.
- Critérios de aceite: Capacidades preservadas, alternativa cliente para gravação local, caminhos/tarefas/credenciais e execução sem root aprovados.
- Testes: Matriz de portabilidade por rota/componente e revisão de ameaças.
- Reversão: Reverter apenas desenho; preservar fonte local original.

Arquivos envolvidos:

- EXISTENTE: `volktra-editor-main/interface/servidor.mjs`.
- EXISTENTE: `volktra-editor-main/interface/ias.mjs`.
- EXISTENTE: `volktra-editor-main/interface/janela.mjs`.
- PREVISTO: `apps/studio/docs/server-adapter.md`.

### MP-045 — Empacotar motores Linux sem interface, FFmpeg e ONNX

- Aplicativo: Studio.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: XL.
- Dependências: MP-007, MP-044.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Navegador/pacotes nativos/fontes/modelos falham no Linux.
- Critérios de aceite: Pacotes existentes testados Node24/CPU; correção pontual de compatibilidade somente justificada.
- Testes: Animação/edição/carrossel/transcrição; comparar codec/quadros/texto/áudio.
- Reversão: Imagem de motores anterior homologada; preservar projetos/mídia/fontes desktop.

Arquivos envolvidos:

- EXISTENTE: `volktra-editor-main/package.json`.
- EXISTENTE: `volktra-editor-main/motor/dependencias.mjs`.
- EXISTENTE: `volktra-editor-main/motor/animado.mjs`.
- EXISTENTE: `volktra-editor-main/motor/transcrever.mjs`.
- PREVISTO: `apps/studio/Dockerfile`.

### MP-046 — Adaptar credenciais Windows/assistente com segurança no servidor

- Aplicativo: Studio.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: XL.
- Dependências: MP-013, MP-044.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: DPAPI não decifra em Linux; comandos do assistente cruzam projetos.
- Critérios de aceite: Procedimento aprovado de exportação/importação, chaves backend e identidade limitada; sem copiar cofre Windows às cegas.
- Testes: Credenciais/permissões/rotação e processos/caminhos/saída controlados.
- Reversão: Manter cofre DPAPI/exportação protegida; reverter adaptador sem sobrescrever chaves.

Arquivos envolvidos:

- EXISTENTE: `volktra-editor-main/interface/youtube/cofre.mjs`.
- EXISTENTE: `volktra-editor-main/interface/youtube/oauth.mjs`.
- EXISTENTE: `volktra-editor-main/interface/ias.mjs`.
- EXISTENTE: `volktra-editor-main/interface/edicao-claude.mjs`.

### MP-047 — Implementar metadados PG e estados persistentes de trabalho

- Aplicativo: Studio.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-010, MP-044.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Mistura de arquivos/YouTube ou conclusão duplicada.
- Critérios de aceite: Banco studio e concessões referenciam arquivos preservados; SQLite YouTube separado; reinício/cancelamento/exportação idempotentes.
- Testes: Falha/repetição/concessão/propriedade/conclusão ambígua e consistência arquivo/metadado.
- Reversão: Parar tarefas novas; preservar metadados/arquivos; trabalhador/leitura anterior compatível.

Arquivos envolvidos:

- EXISTENTE: `volktra-editor-main/interface/reserva.mjs`.
- EXISTENTE: `volktra-editor-main/interface/andamento.mjs`.
- EXISTENTE: `volktra-editor-main/interface/youtube/armazem.mjs`.
- PREVISTO: `apps/studio/server/jobs/`.
- PREVISTO: `apps/studio/server/db/`.

### MP-048 — Adicionar API/trabalhador servidor autenticados e downloads autorizados

- Aplicativo: Studio.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: XL.
- Dependências: MP-025, MP-045, MP-046, MP-047.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Exposição de caminho/comando/upload/limpeza arbitrários.
- Critérios de aceite: Rotas permitidas por projeto/arquivo, limites de recursos/tempo/temporários, fila e estado recuperável; sem entrada livre de shell.
- Testes: Negação de acesso cruzado/caminho/SSRF/comando/upload/limpeza e exportação autorizada.
- Reversão: Desativar rotas; imagem/modo privado anterior; manter tarefas e arquivos.

Arquivos envolvidos:

- EXISTENTE: `volktra-editor-main/interface/servidor.mjs`.
- EXISTENTE: `volktra-editor-main/interface/envio.mjs`.
- EXISTENTE: `volktra-editor-main/interface/limpeza.mjs`.
- PREVISTO: `apps/studio/server/worker.mjs`.

### MP-049 — Aplicar identidade Studio preservando avisos/mídias/licenças

- Aplicativo: Studio.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: M.
- Dependências: MP-002, MP-048.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Renomear remove atribuição ou busca Premium/fontes sem licença.
- Critérios de aceite: Nome Studio na interface, origem/avisos intactos; nenhum pacote pago baixado; capacidades claras.
- Testes: Títulos/links/exportações/avisos e manifesto de ativos licenciados.
- Reversão: Camada de marca anterior permitida; avisos/mídia originais intactos.

Arquivos envolvidos:

- EXISTENTE: `volktra-editor-main/interface/publico/index.html`.
- EXISTENTE: `volktra-editor-main/interface/publico/programa.js`.
- EXISTENTE: `volktra-editor-main/README.md`.
- EXISTENTE: `volktra-editor-main/LICENSE`.

### MP-050 — Homologar exportação, persistência, dispositivo e limites

- Aplicativo: Studio.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-049.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Uma renderização oculta fluxos quebrados ou vazamentos.
- Critérios de aceite: Edição/animação/carrossel/voz/projetos/YouTube preservados; etapas locais com cliente suportado ou limitação aceita.
- Testes: Comparações, reinício, credenciais, isolamento, concorrência e esgotamento de temporários.
- Reversão: Imagens anteriores e backup arquivo+metadado; não apagar/renderizar/publicar ao reverter.

Arquivos envolvidos:

- EXISTENTE: `volktra-editor-main/interface/testes`.
- EXISTENTE: `volktra-editor-main/interface/youtube/testes`.
- PREVISTO: `tests/integration/studio/`.

### MP-051 — Adaptar web/agendador/agente existentes ao Swarm e PG comum

- Aplicativo: Madison.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-008, MP-010, MP-012, MP-013, MP-024.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Âncoras/dependências/montagens Compose diferem no Swarm.
- Critérios de aceite: Adaptador versionado, serviços/volumes/schema separados e inicialização de migração explícita.
- Testes: Compilar/iniciar/ordenar/volumes/subdomínio/PG com empresa sintética.
- Reversão: Imagens/configuração compatíveis e snapshot empresa/banco; sem downgrade só de imagem.

Arquivos envolvidos:

- EXISTENTE: `madison-main/madison-main/compose.yaml`.
- EXISTENTE: `madison-main/madison-main/compose.build.yaml`.
- EXISTENTE: `madison-main/madison-main/Dockerfile`.
- EXISTENTE: `madison-main/madison-main/packages/core/db/migrate.ts`.

### MP-052 — Preservar isolamento do agente e aprovações humanas

- Aplicativo: Madison.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-018, MP-051.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Agente aprova própria alteração ou lê credenciais compartilhadas.
- Critérios de aceite: Usuário/rede/empresa gravável separados; sem banco/segredos de aprovação/socket Docker.
- Testes: Negar banco/sessão/aprovação, permitir análise; teste de alteração só com autorização.
- Reversão: Perfil restrito anterior; desabilitar capacidade externa afetada.

Arquivos envolvidos:

- EXISTENTE: `madison-main/madison-main/apps/server/src`.
- EXISTENTE: `madison-main/madison-main/infra/sandbox/Dockerfile`.
- EXISTENTE: `madison-main/madison-main/compose.yaml`.

### MP-053 — Verificar recuperação do agendador, Git de empresas e modelos

- Aplicativo: Madison.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: M.
- Dependências: MP-016, MP-051, MP-052.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Agendamentos duplicam, histórico some ou login de assinatura é presumido seguro.
- Critérios de aceite: Agendas/travas/rotinas/conhecimento recuperáveis, credenciais servidor explícitas e histórico preservado.
- Testes: Reinício/falha/backup/restauração/travas e provedores simulados.
- Reversão: Agendador/configuração/provedor anteriores; manter Git e histórico de tarefas.

Arquivos envolvidos:

- EXISTENTE: `madison-main/madison-main/apps/scheduler/src`.
- EXISTENTE: `madison-main/madison-main/packages/core/madison`.
- EXISTENTE: `madison-main/madison-main/scripts/setup`.

### MP-054 — Conciliar marca de serviço alterado e expor saúde/versão mínimas

- Aplicativo: Madison.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: M.
- Dependências: MP-002, MP-051.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Marcas sem direito ou diagnóstico vaza segredo.
- Critérios de aceite: Avisos preservados, marca aprovada e saúde/versão reais e mínimas.
- Testes: Avisos/marca/manifesto, autenticação da saúde e minimização de dados.
- Reversão: Marca/adaptador anteriores aprovados; manter avisos originais.

Arquivos envolvidos:

- EXISTENTE: `madison-main/madison-main/TRADEMARK.md`.
- EXISTENTE: `madison-main/madison-main/NOTICE`.
- EXISTENTE: `madison-main/madison-main/THIRD_PARTY_NOTICES.md`.
- EXISTENTE: `madison-main/madison-main/apps/web/app/(app)/page.tsx`.
- PREVISTO: `apps/madison/apps/web/app/api/imobos/v1/health/route.ts`.

### MP-055 — Homologar análise/chat/relatórios/regras e login servidor

- Aplicativo: Madison.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-026, MP-053, MP-054.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Interface funcional é confundida com escopos/aprovação corretos.
- Critérios de aceite: Leitura/análise/relatórios autorizados, configuração e aprovação de regras aceitas; sem mudanças externas automáticas.
- Testes: Suítes atuais, leitura em conta de teste, mutação proibida e falha/recuperação.
- Reversão: Módulo/adaptador IdP anteriores em modo público seguro; revisar estado externo manualmente.

Arquivos envolvidos:

- EXISTENTE: `madison-main/madison-main/package.json`.
- EXISTENTE: `madison-main/madison-main/e2e/package.json`.
- PREVISTO: `tests/integration/madison/`.

### MP-056 — Aprovar proposta visual e complementar exportações v0.2 existentes

- Aplicativo: DS.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: M.
- Dependências: MP-001, MP-002, MP-006.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Design System duplicado ou alteração de tokens sem suporte.
- Critérios de aceite: Proposta aprovada; hash canônico mantido; CSS/adaptadores no mesmo pacote; pt-BR principal e sem paleta oculta nova.
- Testes: Equivalência dos tokens, contraste, teclado, temas/idioma e hashes.
- Reversão: Exportação canônica anterior e controle de tema por aplicativo.

Arquivos envolvidos:

- PREVISTO: `packages/design-system/tokens.json`.
- PREVISTO: `packages/design-system/tokens.css`.
- PREVISTO: `packages/design-system/adapters/`.
- PREVISTO: `docs/master-plan/review.html`.

### MP-057 — Aplicar tokens/navegação às26 visões existentes

- Aplicativo: Studio.
- Classificação: Obrigatória. Prioridade: P1. Complexidade: L.
- Dependências: MP-050, MP-056.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Tema altera canvas/exportação ou controles de dispositivo.
- Critérios de aceite: Catálogo26 visões/componentes revisado, estrutura consistente e pt-BR, sem mudar saída renderizada.
- Testes: Capturas antes/depois, foco/responsividade e regressão de exportação/dispositivo.
- Reversão: CSS/estrutura Studio anteriores; projetos/renderizações intactos.

Arquivos envolvidos:

- EXISTENTE: `volktra-editor-main/interface/publico/index.html`.
- EXISTENTE: `volktra-editor-main/interface/publico/tema.css`.
- EXISTENTE: `volktra-editor-main/interface/publico/programa.css`.
- EXISTENTE: `volktra-editor-main/interface/publico/editor.css`.

### MP-058 — Mapear tokens product/legacy e navegação existentes

- Aplicativo: Madison.
- Classificação: Obrigatória. Prioridade: P1. Complexidade: L.
- Dependências: MP-055, MP-056.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Editar CSS gerado ou quebrar chat/aprovação de regras.
- Critérios de aceite: Gerador atual, semântica preservada,16 páginas/componentes revisados; ordem oficial e pt-BR.
- Testes: Capturas/teclado/contraste/idioma e análise/chat/aprovação.
- Reversão: Artefato gerado/adaptador anteriores; seletor de versões original preservado.

Arquivos envolvidos:

- EXISTENTE: `madison-main/madison-main/apps/web/libs/design-system/product-tokens.ts`.
- EXISTENTE: `madison-main/madison-main/apps/web/app/globals.css`.
- EXISTENTE: `madison-main/madison-main/apps/web/components/ui`.

### MP-059 — Mapear componentes Tailwind3/React18 e navegação

- Aplicativo: DMFlow.
- Classificação: Obrigatória. Prioridade: P1. Complexidade: M.
- Dependências: MP-039, MP-056.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Reuso React19 ou mudanças de classe quebram editor de fluxos.
- Critérios de aceite: 14 páginas/componentes, aliases HSL/semânticos e pt-BR; propriedades/eventos/ajuda preservados.
- Testes: Canvas/inbox/DM/teclado/tema/idioma/responsividade e regressões.
- Reversão: Tema/CSS anteriores; sem atualizar React ou dependências.

Arquivos envolvidos:

- EXISTENTE: `DmFlow-main/DmFlow-main/frontend/app/globals.css`.
- EXISTENTE: `DmFlow-main/DmFlow-main/frontend/tailwind.config.ts`.
- EXISTENTE: `DmFlow-main/DmFlow-main/frontend/lib/theme.ts`.
- EXISTENTE: `DmFlow-main/DmFlow-main/frontend/components/ui/button.tsx`.

### MP-060 — Aplicar tema/navegação separados de disparos e entrada

- Aplicativo: KLEAD.
- Classificação: Obrigatória. Prioridade: P1. Complexidade: L.
- Dependências: MP-035, MP-056.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Estrutura/cores quebram SDR/inbox/funil/roleta ou rotas legais/login.
- Critérios de aceite: 27 páginas/componentes, wz/Tailwind4 e valores fixos adaptados gradualmente; pt-BR e funções preservadas.
- Testes: Capturas/temas/teclado/idioma e regressão SDR/roleta/CRM/inbox/respostas.
- Reversão: Tokens/estrutura anteriores; sem reverter negócio/schema.

Arquivos envolvidos:

- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/frontend/app/globals.css`.
- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/frontend/components/AppShell.tsx`.
- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/frontend/components/AppHeader.tsx`.
- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/frontend/components/PageHeaderShell.tsx`.

### MP-061 — Aplicar tokens/navegação leves ao HTML de agente/admin

- Aplicativo: Oferta Ativa.
- Classificação: Obrigatória. Prioridade: P1. Complexidade: M.
- Dependências: MP-043, MP-056.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: CSS/DOM alteram chamadas ou visibilidade de permissões.
- Critérios de aceite: HTML/JS/eventos SIP preservados;2 telas e estados de perfis/diálogos em pt-BR revisados.
- Testes: Áudio/dispositivo/chamada/agente/relatório/teclado/tema/idioma/responsividade.
- Reversão: CSS/navegação anteriores; mesmos dados e sessões telefônicas.

Arquivos envolvidos:

- EXISTENTE: `ofertaativa-main/ofertaativa-main/frontend/index.html`.
- EXISTENTE: `ofertaativa-main/ofertaativa-main/frontend/atendimento.html`.
- EXISTENTE: `ofertaativa-main/ofertaativa-main/frontend/agent.js`.

### MP-062 — Implementar dashboard na raiz e navegação ordenada

- Aplicativo: Core.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-020, MP-056.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Core mostra dados fictícios ou vira passagem obrigatória.
- Critérios de aceite: Core independente pt-BR, ordem Conteúdo/Anúncios/Automação/CRM/Prospecção, subdomínios da mesma raiz e acesso por perfil.
- Testes: Rotas/ordem/URLs/RBAC/tema/teclado/idioma e entrada direta dos módulos.
- Reversão: Imagem anterior ou página de manutenção; módulos acessíveis diretamente.

Arquivos envolvidos:

- PREVISTO: `apps/core/package.json`.
- PREVISTO: `apps/core/app/layout.tsx`.
- PREVISTO: `apps/core/app/page.tsx`.
- PREVISTO: `apps/core/lib/module-registry.ts`.

### MP-063 — Implementar adaptadores versionados somente leitura de estado

- Aplicativo: Core.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-035, MP-039, MP-043, MP-050, MP-055, MP-062.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Core consulta tabelas internas ou inventa métricas.
- Critérios de aceite: Contratos autenticados de saúde/versão/capacidade para todos; observedAt e motivos; sem banco direto.
- Testes: Contrato/autenticação/timeout/indisponibilidade/cache antigo e ausência de indicadores falsos.
- Reversão: Desativar adaptador falho; mostrar indisponível com módulo funcionando.

Arquivos envolvidos:

- PREVISTO: `apps/core/lib/adapters/`.
- PREVISTO: `apps/core/app/api/v1/modules/route.ts`.
- PREVISTO: `tests/contracts/modules/`.

### MP-064 — Administrar referências de conexões e configurações

- Aplicativo: Core.
- Classificação: Obrigatória. Prioridade: P1. Complexidade: M.
- Dependências: MP-013, MP-019, MP-062, MP-063.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Chave universal concede acesso indevido entre módulos.
- Critérios de aceite: Somente referências/estado do módulo responsável, privilégio mínimo e administração protegida; sem exibir segredo global.
- Testes: RBAC/revogação/ocultação e provedor indisponível.
- Reversão: Registro/configuração anteriores; credenciais dos módulos intactas.

Arquivos envolvidos:

- PREVISTO: `apps/core/app/connections/page.tsx`.
- PREVISTO: `apps/core/app/settings/page.tsx`.
- PREVISTO: `apps/core/lib/connection-references.ts`.

### MP-065 — Homologar dashboard, SSO, independência e indisponibilidade

- Aplicativo: Core.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: M.
- Dependências: MP-026, MP-057, MP-058, MP-059, MP-060, MP-061, MP-063, MP-064.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Aparência unificada oculta acoplamento ou entrada direta quebrada.
- Critérios de aceite: Cada módulo abre direto; falha Core/de um módulo não bloqueia outros; proposta visual e pt-BR aceitos.
- Testes: Navegação/SSO/negação por perfil/métricas ausentes/responsividade/idioma.
- Reversão: Core/adaptadores anteriores; dados/serviços continuam pertencendo aos módulos.

Arquivos envolvidos:

- PREVISTO: `tests/integration/core/`.
- PREVISTO: `tests/visual/`.

### MP-069 — Implementar descoberta/pré-verificação somente leitura e propriedade

- Aplicativo: Instalador.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-007, MP-011, MP-013.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Recursos/configurações alheios adotados ou sobrescritos pelo nome.
- Critérios de aceite: Inventário OS/plataforma/recursos/portas/DNS/Docker/Swarm/imagens/propriedade e simulação determinística sem alteração.
- Testes: Instalação limpa/alheia, plataforma/disco/porta/permissão incompatíveis.
- Reversão: Sem alteração; manter snapshot sem segredos.

Arquivos envolvidos:

- PREVISTO: `installer/preflight/`.
- PREVISTO: `installer/discover/`.
- PREVISTO: `installer/schemas/`.

### MP-070 — Implementar plano aprovado, estado, trava e adoção de configuração

- Aplicativo: Instalador.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-069.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Plano alterado ignora aprovação ou execução concorrente corrompe estado.
- Critérios de aceite: Hash/aprovação/trava/estado privado e mudanças próprias exatas; preservar configurações/segredos.
- Testes: Concorrência, imagem/entrada alterada, conflito/retomada e ocultação de segredos.
- Reversão: Marco de estado/configuração anterior; sem reversão automática de dados.

Arquivos envolvidos:

- PREVISTO: `installer/plan/`.
- PREVISTO: `installer/state/`.
- PREVISTO: `installer/adapters/config/`.

### MP-071 — Implementar DNS/TLS idempotentes e entrada exata

- Aplicativo: Instalador.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-012, MP-070.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Domínio errado, limite ACME ou exclusão de DNS alheio.
- Critérios de aceite: Uma raiz/subdomínios ativos, listar/criar e registrar propriedade; certificado de teste antes do real; conflitos explícitos.
- Testes: A/AAAA/CNAME, modo manual, token inválido, repetição, falha ACME e renovação.
- Reversão: Restaurar só rotas/registros próprios anteriores; preservar DNS/certificados externos.

Arquivos envolvidos:

- PREVISTO: `installer/adapters/dns/`.
- PREVISTO: `installer/adapters/tls/`.
- PREVISTO: `infrastructure/ingress/`.

### MP-085 — Fixar catálogo dinâmico completo e contrato de credenciais/modelos

- Aplicativo: IA da suíte.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-001, MP-007, MP-013.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Lista parcial/fixa ou modelo incompatível; vazamento de chave/custo inesperado.
- Critérios de aceite: Gemini principal,3 provedores, paginação completa sem teto5, seleção explícita/capacidades/custo desconhecido; cache por credencial/workspace; sem geração ao cadastrar.
- Testes: Mais de5 modelos, páginas repetidas/interrompidas, chave inválida/rotacionada/revogada,429, modelo retirado e nenhuma alternativa paga automática.
- Reversão: Reverter contrato/adaptador sem apagar credenciais, escolhas ou histórico.

Arquivos envolvidos:

- PREVISTO: `docs/contracts/ai-catalog-v1.md`.
- PREVISTO: `tests/contracts/ai-catalog/`.
- EXISTENTE: `DmFlow-main/DmFlow-main/backend/src/lib/flow-ai-provider.ts`.
- EXISTENTE: `madison-main/madison-main/packages/core/madison/providers/providers.ts`.

### MP-086 — Homologar cadastro e link central via Gmail com senha de aplicativo

- Aplicativo: Identidade/Gmail.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-002, MP-019, MP-020.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: SMTP isolado não implementa login; extensão incompatível/licença ou consumo repetido do link.
- Critérios de aceite: Fonte/extensão/digest aprovados, Gmail por senha de app, primeiro cadastro protegido, link15min/uso único e SSO; sem publicação/contorno de login local.
- Testes: Envio autorizado, token expirado/repetido/concorrente, reinício/scanner, SMTP falho, usuário/callback errado, recuperação e sessões.
- Reversão: Preservar identidade/logins; desativar fluxo novo com recuperação privada auditada; sem tornar modo local público.

Arquivos envolvidos:

- PREVISTO: `infrastructure/identity/Dockerfile`.
- PREVISTO: `infrastructure/identity/auth-flows/`.
- PREVISTO: `apps/core/app/setup/`.
- PREVISTO: `tests/integration/auth-magic-link/`.
- EXISTENTE: `DmFlow-main/DmFlow-main/backend/src/routes/auth.ts`.

### MP-087 — Retirar Resend e integrar Gmail/SSO e modelos dinâmicos

- Aplicativo: DMFlow.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-022, MP-036, MP-085, MP-086.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Remover Resend quebra cadastro; whitelist estática permanece; fluxos/sessões alterados.
- Critérios de aceite: Alvo sem Resend, Gmail/senha de app configurado na ativação, cadastro/AuthSession/jti preservados, catálogo completo e validação estruturada sem teto nominal.
- Testes: SMTP ausente/inválido, link único/expirado, cadastro preservado em falha, workspace,3 catálogos/paginação/JSON e fluxos atuais.
- Reversão: Imagem/configuração compatíveis anteriores com permissão explícita de transporte; preservar cadastros, tokens e preferências.

Arquivos envolvidos:

- EXISTENTE: `DmFlow-main/DmFlow-main/backend/src/lib/email.ts`.
- EXISTENTE: `DmFlow-main/DmFlow-main/backend/src/env.ts`.
- EXISTENTE: `DmFlow-main/DmFlow-main/backend/src/routes/auth.ts`.
- EXISTENTE: `DmFlow-main/DmFlow-main/backend/src/lib/flow-ai-provider.ts`.
- EXISTENTE: `DmFlow-main/DmFlow-main/packages/flow-core/src/ai-models.ts`.
- PREVISTO: `apps/dmflow/tests/contracts/provider-catalog/`.
- EXISTENTE: `DmFlow-main/DmFlow-main/frontend/components/flow-editor/ai-flow-creator.tsx`.
- EXISTENTE: `DmFlow-main/DmFlow-main/backend/src/lib/flow-generation.ts`.
- EXISTENTE: `DmFlow-main/DmFlow-main/backend/src/routes/flow-generation.ts`.

### MP-088 — Adotar Gemini principal e catálogo dinâmico preservando os três ambientes

- Aplicativo: Madison.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-024, MP-051, MP-085.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Modelo listado não funciona no CLI; troca silenciosa de provedor/chats ou cobrança.
- Critérios de aceite: Gemini padrão só em novas configurações; catálogos3 provedores e modelo explícito; SDK/CLIs fixados; chats anteriores/aprovação/brain/agendador preservados.
- Testes: Chave/modelo por provedor, troca/reinício, catálogo com novas IDs, CLI incompatível,401/429 e negação de alteração externa não aprovada.
- Reversão: Adaptador/imagem anterior preservando escolhas/chats; não ativar outro provedor pago automaticamente.

Arquivos envolvidos:

- EXISTENTE: `madison-main/madison-main/packages/core/madison/providers/providers.ts`.
- EXISTENTE: `madison-main/madison-main/apps/server/src/model-choice.ts`.
- EXISTENTE: `madison-main/madison-main/apps/server/src/config.ts`.
- EXISTENTE: `madison-main/madison-main/packages/config/.env.schema`.
- PREVISTO: `apps/madison/tests/contracts/dynamic-models/`.
- EXISTENTE: `madison-main/madison-main/apps/web/app/(app)/model-provider/ModelProviderPanel.tsx`.
- EXISTENTE: `madison-main/madison-main/apps/web/app/api/setup/model/route.ts`.
- EXISTENTE: `madison-main/madison-main/apps/server/src/runtime/gemini-config.ts`.

### MP-089 — Adicionar suporte Gemini e catálogo sem alterar regras SDR existentes

- Aplicativo: KLEAD.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-021, MP-027, MP-085.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Nova opção interfere em qualificação, distribuição, respostas ou configurações antigas.
- Critérios de aceite: Adaptador aditivo Gemini/catálogo; instâncias atuais/modelos/prompts/Groq preservados; principal somente em novas escolhas; sem regra SDR/CRM nova.
- Testes: Regressão SDR/IA/resposta/follow-up/roleta/CRM e3 catálogos com simulação, falhas/JSON/sem envio externo.
- Reversão: Desativar opção nova, manter instâncias/segredos/histórico e mecanismo anterior; sem perda de dados.

Arquivos envolvidos:

- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/backend/services/responder_service.py`.
- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/backend/main.py`.
- PREVISTO: `apps/klead/dashboard/backend/services/model_catalog_service.py`.
- PREVISTO: `apps/klead/dashboard/backend/tests/test_gemini_catalog.py`.
- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/frontend/app/settings/ai/page.tsx`.
- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/frontend/lib/api.ts`.

### MP-090 — Integrar preferência Gemini e catálogo mantendo motores locais

- Aplicativo: Studio.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-025, MP-046, MP-085.
- Estado: IMPLEMENTADA LOCALMENTE SEM DOCKER — aguarda homologação VPS/Docker (`MP-045`/`MP-046`/`MP-072`). Evidência: [mp-090-studio-gemini-e-catalogo-ia.md](mp-090-studio-gemini-e-catalogo-ia.md) e [mp-090-verification.json](_evidence/mp-090-verification.json).
- Riscos: Catálogo API não é compatibilidade CLI; credenciais/processos entre projetos ou mudança de mídia.
- Critérios de aceite: Gemini preferido em novas configurações, modelos dinâmicos por chave, CLIs/projetos preservados, motores locais e nenhum gerador pago novo de imagem/vídeo.
- Testes: IDs novos/indisponíveis, conta/CLI ausente, isolamento de credenciais/projetos, exportações e nenhuma alteração automática de escolha.
- Reversão: Preferência/adaptador anterior, credenciais/projetos intactos; tarefas não são apagadas nem refeitas automaticamente.

Arquivos envolvidos:

- EXISTENTE: `volktra-editor-main/interface/ias.mjs`.
- EXISTENTE: `volktra-editor-main/interface/contas-ia.mjs`.
- PREVISTO: `apps/studio/interface/modelos-ia.mjs`.
- PREVISTO: `apps/studio/interface/testes/modelos-ia.test.mjs`.
- EXISTENTE: `volktra-editor-main/interface/servidor.mjs`.
- EXISTENTE: `volktra-editor-main/interface/publico/programa.js`.

### MP-072 — Orquestrar dados, identidade e aplicativos por dependência

- Aplicativo: Instalador.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: XL.
- Dependências: MP-010, MP-014, MP-015, MP-020, MP-035, MP-039, MP-043, MP-050, MP-055, MP-065, MP-070, MP-071, MP-086, MP-087, MP-088, MP-089, MP-090.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Swarm ignora depends_on e migrações competem.
- Critérios de aceite: Registro/espera/prontidão explícitos, uma imagem PG, versões dos módulos e início protegido; sem executar todos os instaladores antigos.
- Testes: Falha de migração/seed/início por limite e diferença entre saúde/prontidão.
- Reversão: Parar dependentes novos; preservar dados e recursos próprios já aceitos.

Arquivos envolvidos:

- PREVISTO: `installer/apply/`.
- PREVISTO: `installer/adapters/modules/`.
- PREVISTO: `infrastructure/swarm/`.

### MP-073 — Implementar retomada, atualização e reversão seguras

- Aplicativo: Instalador.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: XL.
- Dependências: MP-016, MP-072.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Reversão automática de banco ou duplicação externa/DNS.
- Critérios de aceite: Comparar estado/hash do plano, retomar idempotentemente e reverter conforme schema; sem exclusão destrutiva.
- Testes: Interromper/reiniciar por fase, ambiente alterado, schema incompatível e atualização falha.
- Reversão: Últimas imagens/configurações/estado aceitos; perda de dados exige decisão explícita.

Arquivos envolvidos:

- PREVISTO: `installer/recover/`.
- PREVISTO: `installer/update/`.
- PREVISTO: `installer/rollback/`.

### MP-074 — Homologar instalação limpa, repetição, adoção e recuperação

- Aplicativo: Instalador.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-069, MP-070, MP-071, MP-072, MP-073.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Um caso feliz vira promessa de instalador completo.
- Critérios de aceite: Instalação completa, repetição sem duplicar/resetar senhas, conflitos/adoção/falhas recuperáveis e entrega sem segredos em pt-BR.
- Testes: Matriz completa com domínios sintéticos, emissor de teste e VPS descartável autorizada.
- Reversão: Restauração verificada/implantação própria anterior; manter serviços alheios/dados originais.

Arquivos envolvidos:

- PREVISTO: `tests/installation/`.
- PREVISTO: `docs/operations/install-and-recover.md`.

### MP-075 — Executar regressão integrada e independente completa

- Aplicativo: Qualidade da suíte.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-065, MP-074, MP-085, MP-086, MP-087, MP-088, MP-089, MP-090.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Módulos isolados passam, mas autenticação/rede/recursos compartilhados falham.
- Critérios de aceite: Fluxos obrigatórios e falhas Core/IdP/módulo/provedor aceitos; telas/componentes revisados.
- Testes: Matriz T01–T19 com versões imutáveis e sem efeito real não autorizado.
- Reversão: Reverter apenas módulo/adaptador compatível falho; preservar dados/acesso direto.

Arquivos envolvidos:

- PREVISTO: `tests/integration/`.
- PREVISTO: `tests/contracts/`.
- PREVISTO: `tests/visual/`.

### MP-076 — Concluir proteção, revisão de dependências/imagens/segredos

- Aplicativo: Qualidade da suíte.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-018, MP-074, MP-075.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Falhas herdadas/novas ou conteúdo privado no pacote público.
- Critérios de aceite: Sem achados críticos pendentes na versão aceita; SBOM/avisos/direitos/segredos/portas/RBAC e riscos residuais assumidos.
- Testes: Portas externas/autenticação/perfis/SSRF/agente/segredos/contexto de compilação e regressões.
- Reversão: Conter exposição, reverter mudança insegura e rotacionar credenciais afetadas com autorização.

Arquivos envolvidos:

- PREVISTO: `tests/security/`.
- PREVISTO: `third-party/notices/`.
- PREVISTO: `infrastructure/releases/`.

### MP-077 — Medir capacidade e concorrência da suíte na VPS única

- Aplicativo: Qualidade da suíte.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-017, MP-075.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Renderização/agentes perdem tarefas inbox ou quebram RTP.
- Critérios de aceite: Carga representativa chamadas/inbox/renderização/Ads/filas, medir CPU/RAM/IO/latência/temporários e aprovar limites.
- Testes: Carga referência8vCPU/16GiB, esgotamento e degradação.
- Reversão: Reduzir concorrência/limites ou voltar configuração; não ocultar dimensionamento reprovado.

Arquivos envolvidos:

- PREVISTO: `tests/performance/`.
- PREVISTO: `infrastructure/swarm/resources/`.
- PREVISTO: `docs/operations/capacity.md`.

### MP-078 — Ensaiar desastre, restauração completa e retorno de versão

- Aplicativo: Qualidade da suíte.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: XL.
- Dependências: MP-016, MP-073, MP-075.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Backup não restaura sessões/chaves/arquivos/escritas recentes.
- Critérios de aceite: Dados/arquivos/credenciais/IdP/Evolution/empresa/SQLite consistentes; RPO/RTO medidos e conciliação explícita.
- Testes: Destruir apenas destino descartável autorizado, restaurar fluxos e medir tempo.
- Reversão: Manter backups verificados e host original; não sobrescrever única cópia íntegra.

Arquivos envolvidos:

- PREVISTO: `tests/restore/`.
- PREVISTO: `docs/operations/backup-and-restore.md`.

### MP-079 — Preparar manifesto público permitido e pacote operacional

- Aplicativo: Liberação.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: L.
- Dependências: MP-002, MP-007, MP-076, MP-077, MP-078.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Publicar fonte/histórico/mídia privados ou afirmar versão não testada.
- Critérios de aceite: Lista autorizada, avisos/ofertas de fonte aplicáveis, imagens fixas, testes/riscos/guias/checksums.
- Testes: Simular pacote e revisar segredos/direitos/manifestos/links/evidências; sem publicar.
- Reversão: Manter pacote/versão anteriores; retirar pacote local não aprovado da preparação.

Arquivos envolvidos:

- PREVISTO: `infrastructure/releases/manifest.json`.
- PREVISTO: `docs/operations/`.
- PREVISTO: `third-party/provenance/`.
- PREVISTO: `docs/master-plan/10-release-checklist.md`.

### MP-080 — Apresentar versão completa para aprovação explícita de liberação

- Aplicativo: Liberação.
- Classificação: Obrigatória. Prioridade: P0. Complexidade: S.
- Dependências: MP-079.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Aprovação de plano/tarefa é confundida com implantação/publicação.
- Critérios de aceite: Rica revisa versão concreta e autoriza ação exata separadamente; todos os critérios obrigatórios completos.
- Testes: Checklist/evidências/hashes/destino aprovado.
- Reversão: Sem efeito externo sem aprovação; manter versão e restauração aceitas.

Arquivos envolvidos:

- PREVISTO: `docs/master-plan/10-release-checklist.md`.
- PREVISTO: `docs/operations/release.md`.

### MP-066 — Adaptador opcional de agregados comerciais por campanha

- Aplicativo: Madison/KLEAD.
- Classificação: Opcional. Prioridade: P2. Complexidade: L.
- Dependências: MP-035, MP-055, MP-063.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Atribuição sem fundamento ou exportação de dados pessoais.
- Critérios de aceite: Definições campanha/intervalo/fuso/atribuição aprovadas, API agregada, controle opcional e rótulos de completude.
- Testes: Contrato com escopo, correlação ausente, sem atribuir venda indevida e falha.
- Reversão: Desativar conector/revogar credencial; preservar registros de origem.

Arquivos envolvidos:

- PREVISTO: `apps/klead/dashboard/backend/routers/imobos_metrics.py`.
- PREVISTO: `apps/madison/packages/core/integrations/klead.ts`.

### MP-067 — Encaminhamento opcional explícito de chamada/oportunidade

- Aplicativo: Oferta Ativa/KLEAD.
- Classificação: Opcional. Prioridade: P2. Complexidade: M.
- Dependências: MP-035, MP-043.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Contato duplicado ou follow-up involuntário.
- Critérios de aceite: Operador aprova chamada→instância autorizada, idempotência e telefonia sem CRM.
- Testes: Repetição, cliente incorreto, sem consentimento e CRM indisponível.
- Reversão: Desativar conector; preservar origem e auditoria no CRM.

Arquivos envolvidos:

- EXISTENTE: `ofertaativa-main/ofertaativa-main/backend/calls.py`.
- EXISTENTE: `KLEAD-main/KLEAD-main/dashboard/backend/routers/crm.py`.
- PREVISTO: `apps/oferta-ativa/backend/integrations/klead.py`.

### MP-068 — Integração opcional de exportação com rascunho/publicação

- Aplicativo: Studio/Zernio.
- Classificação: Opcional. Prioridade: P2. Complexidade: L.
- Dependências: MP-030, MP-050.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Renderização/repetição publica sem consentimento.
- Critérios de aceite: Exportação independente, conta/mídia/rascunho validados, publicação explícita e ID persistente.
- Testes: Idempotência/timeout/revogação/URL expirada e ausência de postagem automática.
- Reversão: Desativar conector; conciliar post externo manualmente e preservar exportação.

Arquivos envolvidos:

- PREVISTO: `apps/studio/server/integrations/zernio.mjs`.
- EXISTENTE: `volktra-editor-main/interface/publico/index.html`.

### MP-081 — Migração opcional SQLite→PostgreSQL do Oferta Ativa

- Aplicativo: Oferta Ativa.
- Classificação: Opcional. Prioridade: P3. Complexidade: XL.
- Dependências: MP-008, MP-043, MP-078.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Perda de equivalência SQL/tipos/travas/sessões/chamadas.
- Critérios de aceite: Aprovação explícita, inventário SQL completo, mapeamento sem perda/contagens/restrições/reversão na imagem comum.
- Testes: Perfis/sessões/discador/relatórios/reciclagem/importação/chamadas/restauração.
- Reversão: Parar escritores, restaurar SQLite/app compatível e conciliar escritas novas.

Arquivos envolvidos:

- EXISTENTE: `ofertaativa-main/ofertaativa-main/backend/models.py`.
- EXISTENTE: `ofertaativa-main/ofertaativa-main/backend/migrations.py`.
- EXISTENTE: `ofertaativa-main/ofertaativa-main/backend/auth.py`.
- PREVISTO: `apps/oferta-ativa/backend/data_adapter.py`.

### MP-082 — Migração opcional dos metadados SQLite YouTube preservados

- Aplicativo: Studio.
- Classificação: Opcional. Prioridade: P3. Complexidade: L.
- Dependências: MP-050, MP-078.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Perda de cotas/cache/upload ou vínculo de credenciais.
- Critérios de aceite: Tarefa aprovada separadamente, IDs estáveis e tokens fora do banco comum.
- Testes: Conexão/cota/upload/cache/contagens/reinício/recuperação.
- Reversão: Snapshot SQLite original e conciliação; preservar cofre.

Arquivos envolvidos:

- EXISTENTE: `volktra-editor-main/interface/youtube/armazem.mjs`.
- PREVISTO: `apps/studio/server/db/youtube-adapter.mjs`.

### MP-083 — Homologação opcional GPU para renderização/transcrição

- Aplicativo: Studio.
- Classificação: Opcional. Prioridade: P3. Complexidade: L.
- Dependências: MP-050, MP-077.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Dependência de hardware prejudica CPU ou excede recursos.
- Critérios de aceite: Hardware/perfil aprovados, saída equivalente e CPU ainda suportada.
- Testes: Equivalência GPU/CPU, dispositivo ausente, recursos/driver/permissões.
- Reversão: Voltar trabalhador CPU homologado; manter tarefas/arquivos.

Arquivos envolvidos:

- EXISTENTE: `volktra-editor-main/motor/dependencias.mjs`.
- EXISTENTE: `volktra-editor-main/motor/animado.mjs`.
- PREVISTO: `infrastructure/swarm/studio-gpu/`.

### MP-084 — Estudo futuro de múltiplas VPS e SaaS distribuído

- Aplicativo: Suíte.
- Classificação: Futura. Prioridade: P4. Complexidade: XL.
- Dependências: MP-080.
- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.
- Riscos: Introdução oculta contradiz a VPS única atual.
- Critérios de aceite: Pedido/decisão futura próprios; fora da implementação/dependências desta versão.
- Testes: Somente estudo/aprovação; sem dependência operacional inicial.
- Reversão: Manter arquitetura atual de uma VPS.

Arquivos envolvidos:

- PREVISTO: `docs/decisions/future-multi-vps.md`.

## Catálogos e revisão

[Backlog estruturado](_evidence/backlog.json) · [Ferramentas selecionadas](_evidence/tool-selection.json) · [Revisão visual](review.html). A versão anterior está preservada em before-tool-selection.json.
