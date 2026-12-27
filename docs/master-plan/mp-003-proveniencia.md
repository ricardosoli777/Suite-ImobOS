# MP-003 — Origem, histórico e comparação dos aplicativos

**As cinco cópias locais correspondem exatamente às árvores Git identificadas.** A comparação cobriu os 3.505 arquivos originais. Cada arquivo manteve seu SHA-256 da Fase 001 e seu identificador Git correspondeu à entrada do mesmo caminho na revisão remota. Nenhum caminho ficou exclusivo de uma das cópias e nenhum conteúdo divergiu. A comparação cobre caminhos e conteúdo, não as permissões do sistema de arquivos dos ZIPs.

| Aplicativo | Origem confirmada | Revisão exata | Arquivos | Commits examinados |
|---|---|---|---:|---:|
| KLEAD | `ricardosoli777/KLEAD` | `f62c7ddd4461df2aec660b8447053a5e0321dd4c` | 223 | 672 |
| Oferta Ativa | `ricardosoli777/ofertaativa` | `25b59a28d485ea99810a55cfc925f0c01f613894` | 90 | 289 |
| DMFlow | `ricardosoli777/DmFlow` | `dce510acea30b932269e6773f9ad8b1bb708b564` | 320 | 140 |
| Madison | `zernio-dev/madison` | `12a4c389f0564110c7577801f8dfa3b903dbbb5e` (`v0.1.6`) | 2.581 | 10 |
| Studio | `o-dev-oculto/volktra-editor` | `e302613ca9a0a57d27e7be08d52794006a4ac6bc` | 291 | 48 |

Os arquivos baixados para recuperação ficam na área local ignorada `.local-provenance/`, junto dos bundles e das listas de objetos. As origens privadas foram consultadas com a conexão autorizada e a autenticação existente. Os três espelhos privados têm bundles completos para as referências anunciadas pelo GitHub, verificados por `git bundle verify` e `git fsck --full --strict`. A preservação é local e o conteúdo dos bundles privados ainda requer revisão antes de uma importação pública.

Madison e Studio têm bundles filtrados com commits, árvores e referências. Nas cópias Git locais desses módulos estão também os arquivos textuais históricos e todos os blobs da revisão atual, esses últimos reconstruídos com os originais locais fornecidos e verificados pelo identificador Git. Restam 16 objetos históricos não textuais no Madison e 43 no Studio que não foram baixados. As listas de objetos e caminhos estão em `madison-withheld.json` e `studio-withheld.json` na área privada. `git fsck` verificou as cópias como repositórios parciais. Essa modalidade preserva o histórico de versões e as fontes recuperadas, sem prometer que todos os checkouts históricos funcionem offline.

Cada módulo mantém a pasta original, e todas as revisões comparadas estão fixadas. O resultado não libera a publicação de históricos, marcas, credenciais ou material de terceiros. O [registro por arquivo e por objeto](_evidence/mp-003-provenance.json) permite repetir a comparação. A [MP-002](mp-002-direitos-de-distribuicao.md) registra as condições de distribuição. A MP-004 permanece aguardando autorização individual.
