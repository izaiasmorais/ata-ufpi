from ata.rules import identify_by_rules


def turn(speaker: str, text: str) -> dict:
    return {"speaker": speaker, "start": 0.0, "end": 1.0, "text": text}


def test_forward_vocative_names_next_speaker() -> None:
    turns = [
        turn("SPEAKER_00", "Concedo a palavra ao senador Izalci Lucas."),
        turn("SPEAKER_01", "Obrigado, presidente."),
    ]
    result = identify_by_rules(turns)
    assert result["SPEAKER_01"]["name"] == "Izalci Lucas"
    assert result["SPEAKER_00"]["name"] is None


def test_backward_thanks_names_previous_speaker() -> None:
    turns = [
        turn("SPEAKER_00", "Eu acho que a coleta é o mais difícil."),
        turn("SPEAKER_01", "Obrigada, Carla. Vamos seguir."),
    ]
    assert identify_by_rules(turns)["SPEAKER_00"]["name"] == "Carla"


def test_self_introduction_and_question_vocative() -> None:
    turns = [
        turn("SPEAKER_00", "Bom dia, eu sou a Maria Souza, da coordenação. Pedro?"),
        turn("SPEAKER_01", "Oi, tudo bem."),
    ]
    result = identify_by_rules(turns)
    assert result["SPEAKER_00"]["name"] == "Maria Souza"
    assert result["SPEAKER_01"]["name"] == "Pedro"


def test_ignores_non_names() -> None:
    turns = [turn("SPEAKER_00", "Então, você pode ver isso?"), turn("SPEAKER_01", "Posso.")]
    assert identify_by_rules(turns)["SPEAKER_01"]["name"] is None
