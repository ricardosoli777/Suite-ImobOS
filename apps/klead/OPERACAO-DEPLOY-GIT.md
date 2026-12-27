# Operacao de Deploy e Git do KLEAD

Este documento existe para evitar retrabalho na hora de:
- publicar no VPS
- fazer commit
- dar push para o GitHub

Ele resume o fluxo que deve ser seguido neste repositorio.

---

## Regras fixas

1. Frontend sempre precisa de `docker build` antes do `docker service update`.
2. Mudancas de UI podem exigir arquivos novos no `deploy.py`.
3. Nao assumir que o build do VPS vai ver arquivos novos automaticamente.
4. Nao fazer `push` antes de resolver divergencias com `origin/main`.
5. Nao usar `force push` sem pedido explicito.

---

## Fluxo recomendado para trabalho normal

### 1. Implementar a mudanca

- editar os arquivos necessarios
- conferir se nao ficou nenhum import quebrado
- conferir se nenhum componente novo foi esquecido no `deploy.py`

### 2. Validar localmente

Antes de publicar:

- revisar `git diff`
- verificar se nao ha erro de JSX ou import
- conferir se o worktree nao ficou com arquivo sem querer

Comandos uteis:

```bash
git status --short --branch
git diff --check
```

---

## Deploy no VPS

### Script oficial

Use `deploy.py`.

### Variaveis necessarias

- `KLEAD_DEPLOY_HOST`
- `KLEAD_DEPLOY_USER`
- `KLEAD_DEPLOY_PASSWORD`
- opcional: `KLEAD_DEPLOY_PORT`

### Targets suportados

- `backend`
- `frontend`
- `all`

### Comandos

```bash
python deploy.py frontend
python deploy.py backend
python deploy.py all
```

### Regra critica do frontend

O frontend precisa seguir esta ordem:

1. enviar os arquivos para o VPS
2. rodar `docker build`
3. rodar `docker service update --force --image ...`

Se o build falhar, normalmente significa uma destas coisas:

- arquivo novo nao foi incluido no `deploy.py`
- import novo nao existe no VPS
- JSX/TSX quebrou no build

### Regra critica do backend

Se a mudanca afeta o backend, nao assumir que so o frontend basta.

---

## O que revisar antes do deploy

Checklist:

- [ ] arquivo novo foi adicionado no `deploy.py`
- [ ] `git diff --check` passou
- [ ] nao existe conflito de import
- [ ] frontend compila localmente ou pelo menos nao tem erro obvio de JSX
- [ ] backend alterado foi incluido no alvo correto
- [ ] nao houve mudanca fora do escopo

---

## Fluxo de commit

### Antes de commitar

Confirme:

```bash
git status --short
```

### Padrao de mensagem

Use mensagem curta e objetiva, por exemplo:

- `Fix header layout`
- `Fix auth and queue resilience`
- `Unify page headers`

### Comando

```bash
git add <arquivos>
git commit -m "mensagem"
```

---

## Fluxo de push para o GitHub

### Caso normal

```bash
git push https://github.com/ricardosoli777/klead.git main:main
```

### Se o push for rejeitado

Significa que o remoto andou na frente.

Fluxo correto:

1. `git fetch`
2. `git rebase origin/main` ou rebase no remoto correto
3. resolver conflitos
4. `git rebase --continue`
5. repetir o `push`

### Nao fazer

- nao apagar historia remota sem pedido
- nao usar `push --force` por conveniencia
- nao ignorar conflito de rebase

---

## Erros comuns e o que significam

### `Can't resolve '@/components/PageHeaderShell'`

O arquivo novo existe localmente, mas nao foi enviado pelo `deploy.py`.

### `Expected '</', got 'jsx text'`

Tem erro de JSX/TSX no componente alterado.

### `Module not found`

O alias/import existe no codigo local, mas o arquivo nao foi copiado para o VPS.

### `fetch first` no push

O `main` remoto tem commits que a branch local ainda nao tem.

### `docker service update` sem `docker build`

Isso publica a imagem antiga e nao leva a mudanca do frontend.

---

## Ordem pratica que deve ser seguida

1. Alterar codigo
2. Validar `git diff`
3. Rodar deploy no target correto
4. Testar no VPS
5. Fazer commit
6. Fazer push para `main`

Se houver conflito entre etapas, a ordem acima prevalece.
