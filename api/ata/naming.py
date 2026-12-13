import re

from ata.llm import GENERATOR_MODEL, chat_json
from ata.merge import render_turns, speaking_time

SYSTEM_PROMPT = """Você recebe a transcrição de uma reunião em português brasileiro. Cada turno começa com um rótulo anônimo de falante produzido por diarização, como [SPEAKER_00].
Sua tarefa é descobrir o nome real de cada rótulo usando SOMENTE pistas presentes no próprio diálogo:
- apresentações ("eu sou a Maria", "aqui é o João, da coordenação");
- vocativos e passagens de palavra ("Pedro, você pode falar?", "com a palavra o vereador Carlos"). Atenção: quem é chamado por um vocativo normalmente é quem fala no turno SEGUINTE, não quem fala o vocativo;
- referências a falas anteriores ("como o João disse");
- papéis explícitos ("como presidente desta sessão"), que podem ser usados como nome quando nenhum nome próprio estiver disponível.
Não use conhecimento externo sobre pessoas públicas. Se não houver evidência suficiente para um rótulo, devolva name null em vez de inventar um nome. Dois rótulos diferentes podem ser a mesma pessoa se a diarização tiver dividido uma voz; nesse caso, devolva o mesmo nome para os dois.
Responda apenas com JSON no formato:
{"speakers": [{"label": "SPEAKER_00", "name": "Maria Souza" ou null, "confidence": número de 0 a 1, "evidence": ["trecho literal curto que sustenta a decisão"]}]}
Inclua todos os rótulos listados pelo usuário."""

NAME_CUE = re.compile(
    r"\b("
    r"[A-ZÁÉÍÓÚÂÊÔÃÕÇ][a-záéíóúâêôãõçà]{2,}"
    r"|[Vv]ereador[a]?|[Pp]residente|[Dd]eputad[oa]|[Ss]ecretári[oa]|[Pp]refeit[oa]|[Dd]outor[a]?|[Pp]rofessor[a]?"
    r")\b"
)

NON_NAME_CAPITALIZED = {
    "Então", "Mas", "Porque", "Quando", "Aqui", "Isso", "Esse", "Essa", "Este", "Esta", "Agora", "Também",
    "Você", "Vocês", "Ele", "Ela", "Eles", "Elas", "Nós", "Que", "Como", "Onde", "Qual", "Quem", "Por", "Para",
    "Com", "Sem", "Uma", "Uns", "Umas", "Nos", "Nas", "Dos", "Das", "Pelo", "Pela", "Mais", "Menos", "Hoje",
    "Ontem", "Amanhã", "Depois", "Antes", "Assim", "Ainda", "Já", "Só", "Até", "Tem", "Vamos", "Vai", "Foi",
    "Era", "Está", "Estou", "Estamos", "Tá", "Né", "Olha", "Gente", "Pessoal", "Exatamente", "Certo", "Claro",
    "Acho", "Eu", "Meu", "Minha", "Seu", "Sua", "Nosso", "Nossa", "Aí", "Lá", "Ok", "Beleza", "Perfeito",
    "Brasil", "Deus", "Senhor", "Senhora", "Obrigado", "Obrigada", "Bom", "Boa", "Muito", "Tudo", "Sim", "Não",
    "Câmara", "Casa", "Projeto", "Lei", "Estado", "Governo", "Município", "Prefeitura", "Teresina", "Piauí",
}

CHUNK_CHARS = 120_000


def label_summary(turns: list[dict]) -> str:
    totals = speaking_time(turns)
    counts: dict[str, int] = {}
    for turn in turns:
        counts[turn["speaker"]] = counts.get(turn["speaker"], 0) + 1
    lines = [
        f"- {label}: {counts[label]} turnos, {totals[label] / 60:.1f} min de fala"
        for label in sorted(totals, key=lambda label: -totals[label])
    ]
    return "Rótulos presentes na reunião:\n" + "\n".join(lines)


def has_name_cue(text: str) -> bool:
    return any(match.group(1) not in NON_NAME_CAPITALIZED for match in NAME_CUE.finditer(text))


def extract_name_context(turns: list[dict], window: int = 1) -> list[dict]:
    selected: set[int] = set()
    for position, turn in enumerate(turns):
        if has_name_cue(turn["text"]):
            selected.update(range(max(0, position - window), min(len(turns), position + window + 1)))
    return [turns[position] for position in sorted(selected)]


def split_chunks(text: str, limit: int = CHUNK_CHARS) -> list[str]:
    chunks: list[str] = []
    current: list[str] = []
    size = 0
    for line in text.split("\n"):
        if size + len(line) > limit and current:
            chunks.append("\n".join(current))
            current, size = [], 0
        current.append(line)
        size += len(line) + 1
    if current:
        chunks.append("\n".join(current))
    return chunks


def participants_hint(candidates: list[str] | None) -> str:
    if not candidates:
        return ""
    return (
        "\n\nParticipantes informados pelo usuário (a transcrição automática pode ter grafado esses nomes de outro jeito; "
        "quando uma pista do diálogo corresponder a um deles, use a grafia desta lista; não atribua um nome da lista sem pista no diálogo): "
        + ", ".join(candidates)
    )


def ask(transcript: str, turns: list[dict], model: str, candidates: list[str] | None = None) -> list[dict]:
    user = f"{label_summary(turns)}{participants_hint(candidates)}\n\nTranscrição:\n{transcript}"
    response = chat_json(SYSTEM_PROMPT, user, model=model)
    speakers = response.get("speakers", [])
    return speakers if isinstance(speakers, list) else []


def consolidate(answers: list[list[dict]], labels: list[str]) -> dict[str, dict]:
    result: dict[str, dict] = {}
    for label in labels:
        votes: dict[str, float] = {}
        evidence: dict[str, list[str]] = {}
        for answer in answers:
            for item in answer:
                if item.get("label") != label or not item.get("name"):
                    continue
                name = str(item["name"]).strip()
                votes[name] = votes.get(name, 0.0) + float(item.get("confidence") or 0.0)
                evidence.setdefault(name, []).extend(item.get("evidence") or [])
        if votes:
            best = max(votes, key=lambda name: votes[name])
            confidence = votes[best] / max(1, sum(1 for answer in answers if any(i.get("label") == label for i in answer)))
            result[label] = {"name": best, "confidence": round(min(1.0, confidence), 3), "evidence": evidence[best][:5]}
        else:
            result[label] = {"name": None, "confidence": 0.0, "evidence": []}
    return result


def identify_speakers(
    turns: list[dict],
    strategy: str = "direct",
    model: str = GENERATOR_MODEL,
    candidates: list[str] | None = None,
) -> dict[str, dict]:
    labels = sorted({turn["speaker"] for turn in turns})
    if strategy == "direct":
        source = turns
    elif strategy == "extraction":
        source = extract_name_context(turns)
    else:
        raise ValueError(f"unknown strategy: {strategy}")
    if not source:
        return {label: {"name": None, "confidence": 0.0, "evidence": []} for label in labels}
    answers = [ask(chunk, turns, model, candidates) for chunk in split_chunks(render_turns(source))]
    return consolidate(answers, labels)


def names_only(identification: dict[str, dict]) -> dict[str, str | None]:
    return {label: item.get("name") for label, item in identification.items()}
