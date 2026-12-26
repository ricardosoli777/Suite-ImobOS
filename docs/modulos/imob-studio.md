# Imob Studio — descoberta

Objetivo: criar carrosséis de imagem, posts e vídeos curtos para corretores. Nome provisório. Repositório de origem e stack ainda não confirmados; não confundir automaticamente com projetos de agendamento ou player de vídeo.

## Perguntas obrigatórias
- Qual repositório e revisão correspondem ao Studio?
- Quais funções já existem (templates, editor, imagem, vídeo, render, exportação)?
- Render local (FFmpeg/Remotion/outro) ou API externa? CPU/RAM/GPU, runtime e limites.
- Onde ficam assets, projetos, mídia, credenciais e trabalhos assíncronos?
- Há publicação via Zernio? Quais permissões e quotas?
- Licenças de fontes, templates, mídia e modelos; regras de uso comercial.

## Plano condicionado
Auditar sem alterar; criar matriz de dependências e sizing; adaptar ao Docker e storage privado quando compatível; preservar pipeline de renderização; integrar studio.<domínio>, SSO e tokens; testar exportação de carrossel e vídeo. Não inventar banco ou dependência antes de evidência.

## Gate
Criação/edição/exportação reproduzíveis, isolamento, consumo medido e licenças verificadas. Publicação externa somente com confirmação do usuário.
