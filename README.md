# Jobs-bot

Busca vagas de emprego todos os dias, manda um resumo no Telegram e mostra tudo numa página com filtros.

Roda de graça no GitHub Actions e a página é publicada no GitHub Pages. Não precisa de servidor nem de deixar o computador ligado.

## Como funciona

1. Todo dia às 8h (horário de Brasília), o GitHub Actions executa `scripts/run.mjs`.
2. O script coleta vagas das fontes ativas: Remotive, RemoteOK, Arbeitnow e Gupy.
3. Ele compara com a busca anterior para saber quais vagas são novas.
4. As vagas novas que batem com os filtros do `config.json` vão num resumo diário no Telegram.
5. Todas as vagas são salvas em `docs/jobs.json`, que alimenta a página em `docs/index.html`.

## Estrutura

```
config.json                  filtros, fontes e limites do resumo
scripts/run.mjs              coleta as vagas e envia o resumo
docs/index.html              página para consultar as vagas
docs/jobs.json               vagas coletadas (atualizado pelo workflow)
.github/workflows/vagas.yml  agendamento diário
```

## Configuração

### 1. Bot do Telegram

1. No Telegram, abra o **@BotFather** e envie `/newbot`.
2. Escolha um nome e um username terminado em `bot`. Guarde o **token** que ele enviar.
3. Abra o seu bot e envie `/start` e uma mensagem qualquer.
4. No navegador, acesse `https://api.telegram.org/bot<SEU_TOKEN>/getUpdates` e anote o número em `"chat":{"id":...}`. Esse é o seu **chat ID**.

> O token é uma senha. Nunca coloque no código, em issues ou em prints.

### 2. Secrets no GitHub

Em **Settings > Secrets and variables > Actions > New repository secret**, crie:

| Nome | Valor |
| --- | --- |
| `TELEGRAM_TOKEN` | token do BotFather |
| `TELEGRAM_CHAT_ID` | seu chat ID |

### 3. GitHub Pages

Em **Settings > Pages**, escolha **Deploy from a branch**, branch `main` e pasta `/docs`. O link da página aparece ali depois de alguns minutos.

### 4. Primeira execução

Vá em **Actions > Buscar vagas > Run workflow**. Se tudo estiver certo, o resumo chega no Telegram e a página passa a mostrar as vagas.

Depois, cole o link da página em `pageUrl` no `config.json` para ele aparecer no final do resumo.

## Filtros

Os filtros ficam em `config.json`. Lista vazia significa "aceitar tudo".

```json
"filtros": {
  "cargos": ["qa", "analista de testes"],
  "palavrasChave": ["cypress", "playwright"],
  "modalidades": ["remote", "hybrid"],
  "localidades": ["são paulo"],
  "niveis": ["junior", "pleno"]
}
```

| Filtro | O que faz |
| --- | --- |
| `cargos` | procura no título da vaga |
| `palavrasChave` | procura no título e na descrição |
| `modalidades` | `remote`, `hybrid` ou `onsite` |
| `localidades` | procura na localização; vale só para vagas não remotas |
| `niveis` | `estagio`, `junior`, `pleno` ou `senior` (detectado pelo título) |

Os filtros valem para o **resumo do Telegram**. A página mostra todas as vagas coletadas e tem os próprios filtros.

### Outras opções

- `telegram.maxVagas`: quantas vagas listar no resumo (o restante fica só na página).
- `telegram.avisarSeVazio`: se `true`, avisa também nos dias sem vagas novas.
- `fontes`: liga ou desliga cada fonte (`true` ou `false`).
- `gupy.buscas`: termos pesquisados na Gupy, que exige uma busca por palavra. Edite a lista para a sua área.

## Página de vagas

- Busca por texto e filtros de modalidade, nível, localidade, fonte e situação.
- Cada vaga pode ser marcada como **Vista**, **Candidatei** ou **Descartar**. Essas marcações ficam salvas só no navegador em que foram feitas.
- Vagas novas da última busca aparecem destacadas.

## Observações

- Se uma fonte falhar ou mudar de formato, o resumo avisa no final e as outras continuam funcionando.
- Vagas que somem das fontes continuam na página por 14 dias.
- Em repositório público, a lista de vagas também fica pública. O token e o chat ID não aparecem, porque ficam nos Secrets.
- LinkedIn e Indeed não são usados, porque bloqueiam coleta automática.

## Testar no computador

Precisa do Node.js 20 ou mais novo.

```bash
node scripts/run.mjs
```

Sem as variáveis `TELEGRAM_TOKEN` e `TELEGRAM_CHAT_ID`, o resumo aparece no terminal em vez de ser enviado.
