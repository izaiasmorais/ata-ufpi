import re
from collections import Counter, defaultdict

from ata.naming import NON_NAME_CAPITALIZED

UPPER = "A-ZÁÉÍÓÚÂÊÔÃÕÇ"
LOWER = "a-záéíóúâêôãõçà"
WORD = rf"[{UPPER}][{LOWER}]+"
NAME = rf"(?P<name>{WORD}(?:\s+(?:d[aeo]s?\s+)?{WORD}){{0,2}})"
TITLE = (
    r"(?:senador[a]?|deputad[oa]|vereador[a]?|presidente|doutor[a]?|dr\.?|dra\.?|professor[a]?|prof\.?"
    r"|sr\.?|sra\.?|senhor[a]?|ministr[oa]|secretári[oa]|relator[a]?)"
)
OPTIONAL_TITLE = rf"(?:(?i:{TITLE})\s+)?"

FORWARD = [
    re.compile(rf"(?i:concedo|passo|dou|devolvo)\s+(?i:a\s+palavra)\s+(?i:a[o]?|à|para\s+(?:o|a)?)\s*{OPTIONAL_TITLE}{NAME}"),
    re.compile(rf"(?i:com\s+a\s+palavra),?\s*(?i:o|a)?\s*{OPTIONAL_TITLE}{NAME}"),
    re.compile(rf"(?:^|[.?!]\s+){OPTIONAL_TITLE}{NAME},\s+(?i:você|vc|pode|poderia|quer|gostaria|por\s+favor|fala|fique|sua\s+vez)"),
    re.compile(rf"{OPTIONAL_TITLE}{NAME}\s*\?\s*$"),
]
BACKWARD = [
    re.compile(rf"(?i:obrigad[oa]|valeu|muito\s+bem|perfeito|concordo\s+com)(?:\s+(?i:o|a))?,?\s+{OPTIONAL_TITLE}{NAME}"),
]
SELF = [
    re.compile(rf"(?i:eu\s+sou|meu\s+nome\s+é|aqui\s+é|aqui\s+quem\s+fala\s+é|falo\s+como)\s+(?i:o|a)?\s*{OPTIONAL_TITLE}{NAME}"),
]


EXTRA_NON_NAMES = {
    "Presidente", "Presidenta", "Senador", "Senadora", "Deputado", "Deputada", "Vereador", "Vereadora", "Relator",
    "Relatora", "Ministro", "Ministra", "Secretário", "Secretária", "Doutor", "Doutora", "Professor", "Professora",
    "Excelência", "Vossa", "Todavia", "Contudo", "Porém", "Portanto", "Inclusive", "Bem", "Agradeço", "Parabéns",
    "Pois", "Enfim", "Sobre", "Item", "Comissão", "Senado", "Federal", "Plenário",
}


def is_non_name(word: str) -> bool:
    return word in NON_NAME_CAPITALIZED or word in EXTRA_NON_NAMES


def clean(name: str) -> str | None:
    words = name.split()
    while words and is_non_name(words[-1]):
        words.pop()
    while words and is_non_name(words[0]):
        words.pop(0)
    if not words or words[0].islower():
        return None
    return " ".join(words)


def matches(patterns: list[re.Pattern[str]], text: str) -> list[tuple[str, str]]:
    found = []
    for pattern in patterns:
        for match in pattern.finditer(text):
            name = clean(match.group("name"))
            if name:
                found.append((name, match.group(0).strip()))
    return found


def identify_by_rules(turns: list[dict]) -> dict[str, dict]:
    votes: dict[str, Counter] = defaultdict(Counter)
    evidence: dict[str, list[str]] = defaultdict(list)
    labels = sorted({turn["speaker"] for turn in turns})
    for position, turn in enumerate(turns):
        targets = [
            (SELF, position),
            (FORWARD, position + 1),
            (BACKWARD, position - 1),
        ]
        for patterns, target in targets:
            if not 0 <= target < len(turns) or turns[target]["speaker"] == turn["speaker"] and target != position:
                continue
            for name, snippet in matches(patterns, turn["text"]):
                label = turns[target]["speaker"]
                votes[label][name] += 1
                evidence[label].append(snippet)
    result = {}
    for label in labels:
        if votes[label]:
            name, count = votes[label].most_common(1)[0]
            total = sum(votes[label].values())
            result[label] = {"name": name, "confidence": round(count / total, 2), "evidence": evidence[label][:3]}
        else:
            result[label] = {"name": None, "confidence": 0.0, "evidence": []}
    return result
