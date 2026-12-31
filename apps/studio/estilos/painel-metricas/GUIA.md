# Estilo: Painel de Métricas (`painel-metricas`)

Use para apresentar resultados, indicadores comerciais, métricas de tráfego ou números de mercado imobiliário com clareza visual.

## Cena disponível: `painel-kpi`
```json
{
  "tipo": "painel-kpi",
  "titulo": "RESULTADO DO *MÊS*",
  "subtitulo": "Dados reais da operação",
  "itens": [
    { "rotulo": "Leads gerados", "valor": 148, "prefixo": "", "sufixo": "", "delta": "+32%", "pct": 0.82 },
    { "rotulo": "VGV em negociação", "valor": 4.2, "prefixo": "R$ ", "sufixo": " mi", "delta": "+18%", "pct": 0.68 },
    { "rotulo": "Taxa de resposta", "valor": 94, "prefixo": "", "sufixo": "%", "delta": "+11 pts", "pct": 0.94 }
  ],
  "dur": 5
}
```
- Mantenha de 1 a 3 itens por card para leitura rápida em 9:16.
- Use valores verdadeiros ou marque como estimativa no subtítulo.
