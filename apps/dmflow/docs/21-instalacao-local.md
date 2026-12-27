# Instalação local - Windows, Linux e macOS

[README](../README.md) - [Instalador guiado completo](29-instalador-guiado.md)

Use o [instalador guiado](29-instalador-guiado.md#começar). Ele baixa o aplicativo, verifica ferramentas, oferece instalar dependências e pede os dados necessários. Não é mais preciso copiar o .env.example nem gerar senhas manualmente.

Se já baixou o código, abra um terminal na pasta do projeto.

Windows:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\setup.ps1 -Mode local
```

macOS/Linux:

```bash
bash setup.sh --mode local
```

O assistente gera `.env` e `.dmflow-install/credenciais.txt`, pede nome/celular/e-mail do administrador, configura Gmail/Resend e sobe banco, fila, armazenamento, migrações, API, worker e painel. O painel fica em http://localhost:3000/login por padrão; a porta pode ser escolhida no assistente. Entre com o e-mail informado, usando o link recebido. Sem provedor de e-mail, login é uma pendência explícita; links não são impressos em logs.

Para configurar sem subir: `-ConfigureOnly` ou `--configure-only`. Para revisar: `-Reconfigure` ou `--reconfigure`. Repita o comando após reinicialização do Docker/WSL. Credenciais existentes são preservadas. Se existe `.env` manual, faça backup e use `-ImportEnv` ou `--import-env` para adotar.

## Configurar o .env

O preenchimento agora é guiado. Valores manuais avançados continuam documentados em [.env.example](../.env.example). Guarde a chave de criptografia e as senhas originais: não troque essas chaves numa instalação com dados.

## Receber eventos reais no computador

Localhost permite preparar/testar a interface, mas não recebe callbacks de um provedor externo. Para Instagram, a API precisa de HTTPS público. Use o modo VPS para instalação permanente, ou configure um túnel/proxy com o mesmo endereço em PUBLIC_API_URL e NEXT_PUBLIC_API_URL e refaça o build do frontend. O túnel deve encaminhar para a porta local da API, 4000 por padrão.

[Conexões e primeiro uso](22-conexoes-e-primeiro-uso.md) - [Backup, atualização e recuperação](23-operacao-backup-e-diagnostico.md)
