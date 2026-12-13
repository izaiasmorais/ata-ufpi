from statistics import mean

from ata.llm import JUDGE_MODEL, chat_json

CRITERIA = {
    "fidelity": (
        "Fidelidade",
        "O resumo contém apenas informações sustentadas pela transcrição, sem fatos, decisões ou números inventados.",
        "1. Leia a transcrição. 2. Liste cada afirmação do resumo. 3. Verifique se cada afirmação é sustentada pela "
        "transcrição. 4. Atribua 5 se todas forem sustentadas e reduza a nota conforme a quantidade e a gravidade "
        "das afirmações sem suporte.",
    ),
    "completeness": (
        "Completude",
        "O resumo cobre as decisões, posições e tarefas relevantes discutidas na reunião.",
        "1. Leia a transcrição e liste as decisões, posições e tarefas relevantes. 2. Verifique quais aparecem no "
        "resumo. 3. Atribua 5 se todas as relevantes aparecerem e reduza a nota conforme as omissões.",
    ),
    "attribution": (
        "Correção das atribuições",
        "Cada decisão, posição e tarefa do resumo está associada à pessoa que de fato a propôs, defendeu ou assumiu.",
        "1. Para cada item do resumo que cita uma pessoa, verifique na transcrição quem realmente falou aquilo. "
        "2. Itens atribuídos à pessoa errada são erros graves; itens sem atribuição quando a transcrição deixa a "
        "autoria clara são erros leves. 3. Atribua 5 se não houver erros e reduza a nota conforme os erros.",
    ),
    "coherence": (
        "Coerência",
        "O resumo é bem organizado, claro e sem repetições, permitindo entender a reunião sem ler a transcrição.",
        "1. Leia o resumo. 2. Avalie organização, clareza e repetições. 3. Atribua de 1 a 5.",
    ),
}

SYSTEM_PROMPT = """Você é um avaliador rigoroso de resumos de reuniões em português brasileiro. Siga os passos de avaliação, raciocine brevemente e atribua uma nota inteira de 1 a 5 ao critério pedido.
Responda apenas com JSON no formato {"reasoning": "raciocínio curto", "score": nota}."""


def judge_criterion(transcript: str, summary_text: str, criterion: str, samples: int, model: str) -> float:
    name, definition, steps = CRITERIA[criterion]
    user = (
        f"Critério: {name}\nDefinição: {definition}\nPassos de avaliação:\n{steps}\n\n"
        f"Transcrição de referência (com o nome real de quem fala em cada turno):\n{transcript}\n\n"
        f"Resumo avaliado:\n{summary_text}"
    )
    scores = []
    for _ in range(samples):
        response = chat_json(SYSTEM_PROMPT, user, model=model, temperature=0.7 if samples > 1 else 0.0, max_tokens=12000, reasoning_effort="low")
        scores.append(float(response.get("score") or 0))
    return mean(scores)


def judge_summary(transcript: str, summary_text: str, samples: int = 3, model: str = JUDGE_MODEL) -> dict[str, float]:
    return {criterion: judge_criterion(transcript, summary_text, criterion, samples, model) for criterion in CRITERIA}


ATTRIBUTION_SYSTEM = """Você verifica atribuições em resumos de reuniões em português brasileiro. Recebe a transcrição de referência, em que cada turno traz o nome real de quem fala, e uma lista numerada de afirmações do resumo que atribuem algo a uma pessoa (quem propôs uma decisão, qual a posição de um participante, quem ficou responsável por uma tarefa).
Para cada afirmação, responda:
- "correct" se a transcrição mostra que a pessoa citada de fato propôs, defendeu ou assumiu aquilo;
- "incorrect" se a transcrição mostra que foi outra pessoa, ou que a pessoa citada não disse aquilo;
- "unverifiable" se a transcrição não permite decidir.
Trate variações de grafia do mesmo nome como a mesma pessoa. Responda apenas com JSON no formato {"verdicts": [{"id": 1, "verdict": "correct" | "incorrect" | "unverifiable"}]}."""


def attribution_claims(structured: dict) -> list[str]:
    claims = []
    for item in structured.get("decisions") or []:
        person = item.get("proposed_by")
        if person and str(person).strip().lower() not in ("", "não informado", "null", "none"):
            claims.append(f"Decisão proposta por {person}: {item.get('decision', '')}")
    for item in structured.get("positions") or []:
        person = item.get("participant")
        if person:
            claims.append(f"Posição de {person}: {item.get('position', '')}")
    for item in structured.get("tasks") or []:
        person = item.get("owner")
        if person and str(person).strip().lower() not in ("", "não informado", "null", "none"):
            claims.append(f"Tarefa de {person}: {item.get('task', '')}")
    return claims


def judge_attributions(transcript: str, structured: dict, model: str = JUDGE_MODEL) -> dict[str, float]:
    claims = attribution_claims(structured)
    if not claims:
        return {"claims": 0, "correct": 0, "incorrect": 0, "unverifiable": 0, "precision": 0.0}
    listing = "\n".join(f"{index}. {claim}" for index, claim in enumerate(claims, start=1))
    user = f"Transcrição de referência:\n{transcript}\n\nAfirmações do resumo:\n{listing}"
    verdicts: list[str] = []
    for _ in range(3):
        response = chat_json(ATTRIBUTION_SYSTEM, user, model=model, max_tokens=12000, reasoning_effort="low")
        verdicts = [str(item.get("verdict", "unverifiable")) for item in response.get("verdicts") or []]
        if len(verdicts) >= len(claims) / 2:
            break
    counts = {name: verdicts.count(name) for name in ("correct", "incorrect", "unverifiable")}
    decided = counts["correct"] + counts["incorrect"]
    return {"claims": len(claims), **counts, "precision": 100 * counts["correct"] / decided if decided else 0.0}
