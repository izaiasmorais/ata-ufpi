from ata.llm import GENERATOR_MODEL, chat_json
from ata.merge import render_plain, render_turns

OUTPUT_FORMAT = """Responda apenas com JSON no formato:
{"overview": "parágrafo curto com o objetivo e o andamento da reunião",
 "decisions": [{"decision": "o que foi decidido", "proposed_by": "nome de quem propôs ou null"}],
 "positions": [{"participant": "nome do participante ou null", "position": "posição defendida"}],
 "tasks": [{"task": "tarefa", "owner": "responsável ou null", "deadline": "prazo citado ou null"}]}
Use null sempre que a informação não estiver explícita. Não invente nomes, decisões, prazos nem responsáveis."""

PLAIN_SYSTEM = f"""Você é um assistente que redige o resumo de uma reunião em português brasileiro a partir da sua transcrição.
A transcrição é um texto corrido, sem indicação de quem fala em cada trecho. Se um nome for mencionado no texto, você pode usá-lo, mas não deduza autoria sem evidência.
{OUTPUT_FORMAT}"""

SPEAKER_AWARE_SYSTEM = f"""Você é um assistente que redige o resumo de uma reunião em português brasileiro a partir da sua transcrição.
Cada turno da transcrição começa com o nome do participante que fala, entre colchetes. Rótulos no formato SPEAKER_XX indicam participantes cujo nome não foi identificado: mantenha o rótulo nesses casos.
Use a estrutura de falantes para atribuir cada decisão, posição e tarefa à pessoa correta.
{OUTPUT_FORMAT}"""


def summarize(
    turns: list[dict],
    variant: str,
    names: dict[str, str | None] | None = None,
    model: str = GENERATOR_MODEL,
) -> dict:
    if variant == "plain":
        return chat_json(PLAIN_SYSTEM, f"Transcrição:\n{render_plain(turns)}", model=model)
    if variant == "speaker_aware":
        return chat_json(SPEAKER_AWARE_SYSTEM, f"Transcrição:\n{render_turns(turns, names)}", model=model)
    raise ValueError(f"unknown variant: {variant}")


def or_dash(value: object) -> str:
    return str(value) if value else "não informado"


def render_summary(summary: dict) -> str:
    lines = ["Visão geral", str(summary.get("overview") or ""), "", "Decisões"]
    for item in summary.get("decisions") or []:
        lines.append(f"- {item.get('decision')} (proposta por: {or_dash(item.get('proposed_by'))})")
    lines += ["", "Posições"]
    for item in summary.get("positions") or []:
        lines.append(f"- {or_dash(item.get('participant'))}: {item.get('position')}")
    lines += ["", "Tarefas"]
    for item in summary.get("tasks") or []:
        lines.append(
            f"- {item.get('task')} (responsável: {or_dash(item.get('owner'))}; prazo: {or_dash(item.get('deadline'))})"
        )
    return "\n".join(lines).strip()
