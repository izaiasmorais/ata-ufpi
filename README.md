# ATA

Plataforma aberta que transforma a gravação de uma reunião em português numa ata que diz quem disse o quê. Código do Trabalho de Conclusão de Curso em Ciência da Computação (UFPI, 2026).

Plataforma no ar, com cadastro aberto: https://ata-ufpi--app.us-east.modal.run

## Como funciona

1. O FFmpeg padroniza o áudio.
2. O WhisperX transcreve e o pyannote separa as vozes, gerando rótulos anônimos (`SPEAKER_00`, `SPEAKER_01`...).
3. **Módulo 1:** um LLM dá nome a cada rótulo usando só as pistas do diálogo (apresentações, vocativos, referências e papéis), com confiança e evidência, ou deixa o rótulo sem nome quando não há pista.
4. **Módulo 2:** o resumo speaker-aware usa esses nomes para atribuir decisões, posições e tarefas a cada pessoa.
5. A plataforma web mostra a transcrição com player, os falantes com nomes editáveis e a ata.

## Estrutura

| Pasta | Conteúdo |
|---|---|
| `api/ata/` | Pipeline: nomes dos falantes, resumo, linha de base por regras, juiz, autenticação |
| `api/eval/` | Scripts de avaliação: WER e CER, DER, acerto dos nomes, McNemar, juízes e gráficos |
| `api/tests/` | Testes do pipeline, das regras e da autenticação |
| `api/modal_app.py` | API (FastAPI) e funções de GPU no Modal |
| `web/` | Front em React (Vite, TypeScript, Tailwind e shadcn) |

Os prompts dos dois módulos estão em `api/ata/naming.py` (Módulo 1) e `api/ata/summary.py` (Módulo 2).

## Rodar

API, no [Modal](https://modal.com):

```
cd api
cp .env.example .env
uv sync
uv run pytest
modal deploy modal_app.py
```

O `.env` precisa de um token do Hugging Face com acesso aos modelos do pyannote (`HF_TOKEN`) e de uma chave do OpenRouter (`OPENROUTER_API_KEY`). Por padrão a API usa GPUs NVIDIA L4 e o DeepSeek V4.1 Flash nos dois módulos.

Front:

```
cd web
npm install
npm run dev:mock
```

O modo mock sobe com reuniões fictícias, sem backend. Detalhes em `web/README.md`.

## Dados

Os conjuntos de dados não fazem parte deste repositório. O CORAA e o NURC-SP são públicos; as reuniões do Senado vêm da API de dados abertos do Senado Federal. As reuniões de trabalho usadas na avaliação são privadas e protegidas pela LGPD.

## Licença

MIT. Veja `LICENSE`.
