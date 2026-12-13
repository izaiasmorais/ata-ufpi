from ata.merge import merge, render_turns, speaking_time
from ata.naming import consolidate, extract_name_context, has_name_cue


def make_segments() -> list[dict]:
    return [
        {
            "start": 0.0,
            "end": 3.0,
            "text": "Bom dia a todos. Pedro, pode começar?",
            "words": [
                {"word": "Bom", "start": 0.0, "end": 0.3},
                {"word": "dia", "start": 0.3, "end": 0.6},
                {"word": "a", "start": 0.6, "end": 0.7},
                {"word": "todos.", "start": 0.7, "end": 1.2},
                {"word": "Pedro,", "start": 1.5, "end": 1.9},
                {"word": "pode", "start": 2.0, "end": 2.3},
                {"word": "começar?", "start": 2.3, "end": 2.9},
            ],
        },
        {
            "start": 3.2,
            "end": 5.0,
            "text": "Obrigado, Maria. São 2 pontos.",
            "words": [
                {"word": "Obrigado,", "start": 3.2, "end": 3.6},
                {"word": "Maria.", "start": 3.6, "end": 4.0},
                {"word": "São", "start": 4.1, "end": 4.3},
                {"word": "2"},
                {"word": "pontos.", "start": 4.5, "end": 5.0},
            ],
        },
    ]


def make_diarization() -> list[dict]:
    return [
        {"start": 0.0, "end": 3.0, "speaker": "SPEAKER_01"},
        {"start": 3.1, "end": 5.2, "speaker": "SPEAKER_00"},
    ]


def test_merge_groups_words_into_turns_by_speaker():
    turns = merge(make_segments(), make_diarization())
    assert [turn["speaker"] for turn in turns] == ["SPEAKER_01", "SPEAKER_00"]
    assert turns[0]["text"] == "Bom dia a todos. Pedro, pode começar?"
    assert turns[1]["text"] == "Obrigado, Maria. São 2 pontos."


def test_word_without_timestamp_inherits_previous_speaker():
    turns = merge(make_segments(), make_diarization())
    assert "2" in turns[1]["text"].split()


def test_word_in_gap_goes_to_nearest_segment():
    diarization = [
        {"start": 0.0, "end": 1.0, "speaker": "SPEAKER_00"},
        {"start": 4.0, "end": 6.0, "speaker": "SPEAKER_01"},
    ]
    segments = [{"start": 3.5, "end": 3.8, "text": "oi", "words": [{"word": "oi", "start": 3.5, "end": 3.8}]}]
    assert merge(segments, diarization)[0]["speaker"] == "SPEAKER_01"


def test_render_turns_uses_names_and_keeps_unknown_labels():
    turns = merge(make_segments(), make_diarization())
    text = render_turns(turns, {"SPEAKER_01": "Maria", "SPEAKER_00": None})
    assert text.splitlines()[0].startswith("[Maria]")
    assert text.splitlines()[1].startswith("[SPEAKER_00]")


def test_speaking_time_sums_turn_durations():
    totals = speaking_time(merge(make_segments(), make_diarization()))
    assert round(totals["SPEAKER_01"], 1) == 2.9
    assert round(totals["SPEAKER_00"], 1) == 1.8


def test_name_cues_ignore_sentence_start_and_common_words():
    assert has_name_cue("Bom dia. Pedro, pode começar?")
    assert has_name_cue("pode começar, Pedro?")
    assert not has_name_cue("Então, vamos votar. Obrigado a todos.")
    assert has_name_cue("com a palavra o vereador Carlos")
    assert not has_name_cue("então vamos votar o projeto agora")


def test_extraction_keeps_neighbor_turns():
    turns = [
        {"speaker": "SPEAKER_00", "start": 0, "end": 1, "text": "vamos começar"},
        {"speaker": "SPEAKER_01", "start": 1, "end": 2, "text": "passo a palavra para a Joana"},
        {"speaker": "SPEAKER_02", "start": 2, "end": 3, "text": "obrigada pela palavra"},
        {"speaker": "SPEAKER_00", "start": 3, "end": 4, "text": "seguimos com a pauta"},
        {"speaker": "SPEAKER_01", "start": 4, "end": 5, "text": "sem mais"},
    ]
    selected = extract_name_context(turns)
    assert [turn["text"] for turn in selected] == [
        "vamos começar",
        "passo a palavra para a Joana",
        "obrigada pela palavra",
    ]


def test_consolidate_votes_across_chunks_and_abstains():
    answers = [
        [{"label": "SPEAKER_00", "name": "Joana", "confidence": 0.9, "evidence": ["a"]}],
        [
            {"label": "SPEAKER_00", "name": "Joana", "confidence": 0.7, "evidence": ["b"]},
            {"label": "SPEAKER_01", "name": None, "confidence": 0.0, "evidence": []},
        ],
    ]
    result = consolidate(answers, ["SPEAKER_00", "SPEAKER_01"])
    assert result["SPEAKER_00"]["name"] == "Joana"
    assert result["SPEAKER_00"]["evidence"] == ["a", "b"]
    assert result["SPEAKER_01"]["name"] is None
