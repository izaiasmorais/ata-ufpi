# ATA: plataforma web

Front em React (Vite, TypeScript, Tailwind e shadcn) que consome a API do ATA (FastAPI no Modal), com tema claro e escuro.

## Rodar

```
npm install
npm run dev
```

Abre em http://localhost:5050. As chamadas a `/api` vão para a API no Modal (`https://ata-ufpi--app.us-east.modal.run`). Para apontar para outra URL: `VITE_API_PROXY=https://... npm run dev`.

## Modo mock (sem backend)

```
npm run dev:mock
```

Sobe com reuniões fictícias em cada etapa do processamento (na fila, pré-processando, transcrevendo, identificando falantes, gerando resumo, só transcrição e com erro) e duas prontas, com áudio silencioso, para desenvolver e tirar prints sem gastar GPU. Qualquer email e senha entram; `admin@ata.local` é a conta administradora, que vê todas as reuniões e os créditos. Para entrar direto como administradora (útil em prints sem clicar), abra `/api/auth/dev-login?next=/meetings`, que só existe no modo mock.

## Build

```
npm run build
npm run lint
```

O build sai em `dist/`. No deploy (`modal deploy modal_app.py` em `codigo/api`), a API serve esse `dist/` na raiz, então front e API ficam na mesma URL.

## Telas

- **Início** (`/`): números gerais, reuniões recentes e as que estão em processamento.
- **Reuniões** (`/meetings`): todas as reuniões agrupadas por dia.
- **Gravar reunião** (`/record`): grava o microfone e, se marcado, o áudio de uma aba (por exemplo, a chamada do Google Meet) direto no navegador, sem bot. Mostra tempo e nível de cada fonte, permite pausar e, ao encerrar, envia a gravação para o pipeline. No modo mock, `/record?preview=recording` mostra o estado de gravação sem usar o microfone.
- **Reunião** (`/meetings/:id`): andamento do pipeline enquanto processa; depois, resumo, falantes com nomes editáveis e transcrição com player de áudio.
