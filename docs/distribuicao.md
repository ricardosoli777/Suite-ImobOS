# Distribuição, versões e licenças

## Entrega
O cliente instala na própria VPS; não exigir acesso ao código-fonte do monorepo para o runtime. Proposta: imagens de cada módulo em registro autorizado, versão/digest fixados no manifesto da suíte; credencial de registro com escopo de leitura e proteção. Instalação independente de git clone dos códigos privados no servidor. Nenhuma imagem/release existe ainda neste repositório.

## Versionamento
SemVer para Core e release da suíte; manter tabela de compatibilidade dos módulos. Cada módulo tem ciclo próprio; release da suíte documenta versões exatas, pré-requisitos, migrations, contratos, changelog e rollback. Não atualizar tudo automaticamente quando um módulo muda. Build reproduzível, lockfiles, revisão e testes de integração.

## Licenças
A visibilidade pública do repositório não concede automaticamente permissão de redistribuição ou sublicença. Não incluir licença de código sem decisão do proprietário. O repositório atualmente é público; auditar titularidade, segredos e licenças antes de importar qualquer fonte, histórico ou asset. Recomenda-se torná-lo privado para distribuição proprietária; a decisão de visibilidade pertence ao proprietário. Validar direitos dos módulos próprios, componentes de terceiros e respectivas licenças/avisos, assets e marcas. Madison: verificar licença/NOTICE no commit selecionado e manter atribuições exigidas antes de distribuição. Verificar termos Zernio, Evolution Go, Meta, provedores IA e telefonia; não prometer gratuidade nem acesso irrestrito. Modelo comercial e contrato de suporte são decisões futuras.
