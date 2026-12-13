import argparse
import json
import re
import subprocess
import tempfile
from datetime import date, timedelta
from pathlib import Path

import httpx

BASE = "https://legis.senado.leg.br/dadosabertos"
ROOT = Path(__file__).resolve().parents[1]
SENATE_RUNS = ROOT / "runs" / "senate"
HEADERS = {"Accept": "application/json", "User-Agent": "ata-research-client"}
MIN_SPEECH_SECONDS = 20.0
MIN_PURITY = 0.6


def get_json(client: httpx.Client, path: str) -> dict | list:
    response = client.get(f"{BASE}{path}", headers=HEADERS, timeout=60)
    response.raise_for_status()
    return response.json()


def find_key(data: object, key: str) -> list:
    found = []
    if isinstance(data, dict):
        for name, value in data.items():
            if name == key:
                found.append(value)
            found.extend(find_key(value, key))
    elif isinstance(data, list):
        for item in data:
            found.extend(find_key(item, key))
    return found


def meetings_on(client: httpx.Client, day: date) -> list[dict]:
    try:
        data = get_json(client, f"/comissao/agenda/{day:%Y%m%d}.json")
    except httpx.HTTPError:
        return []
    meetings = []
    for item in find_key(data, "reuniao") + find_key(data, "Reuniao"):
        for meeting in item if isinstance(item, list) else [item]:
            if isinstance(meeting, dict):
                meetings.append(meeting)
    return meetings


def units_of(client: httpx.Client, code: str) -> list[dict]:
    try:
        data = get_json(client, f"/taquigrafia/videos/reuniao/{code}")
    except httpx.HTTPError:
        return []
    return data if isinstance(data, list) else find_key(data, "unidades")[0] if find_key(data, "unidades") else []


def discover(start: str, end: str) -> None:
    first, last = date.fromisoformat(start), date.fromisoformat(end)
    with httpx.Client() as client:
        day = first
        while day <= last:
            for meeting in meetings_on(client, day):
                code = str(meeting.get("codigo") or meeting.get("Codigo") or "")
                minutes_url = meeting.get("urlUltimaAtaPublicada")
                if not code or not minutes_url or meeting.get("situacao") not in (None, "Realizada"):
                    continue
                units = units_of(client, code)
                if not units:
                    continue
                speakers = {unit.get("nomeOrador") for unit in units if unit.get("nomeOrador")}
                minutes = sum(float(unit.get("duracaoAudio") or 0) for unit in units) / 60
                committee = meeting.get("colegiadoCriador", {}).get("sigla", "") if isinstance(meeting.get("colegiadoCriador"), dict) else ""
                kind = meeting.get("tipo", {}).get("descricao", "") if isinstance(meeting.get("tipo"), dict) else meeting.get("tipo", "")
                print(f"{day} {code:>6} {committee:<8} {minutes:6.1f} min {len(units):3d} units {len(speakers):2d} speakers  {kind}  {meeting.get('titulo', '')[:60]}")
            day += timedelta(days=1)


def speaker_name(unit: dict) -> str:
    name = (unit.get("nomeOrador") or "").strip()
    return re.sub(r"\s*\(.*\)\s*$", "", name) or "Desconhecido"


def build(code: str) -> None:
    folder = SENATE_RUNS / f"senate-{code}"
    folder.mkdir(parents=True, exist_ok=True)
    with httpx.Client(follow_redirects=True) as client:
        units = sorted(units_of(client, code), key=lambda unit: unit["dataUnidade"])
        notes = get_json(client, f"/taquigrafia/notas/reuniao/{code}")
        meeting = get_json(client, f"/comissao/reuniao/{code}.json")
        (folder / "senate_units.json").write_text(json.dumps(units, ensure_ascii=False, indent=2))
        (folder / "senate_notes.json").write_text(json.dumps(notes, ensure_ascii=False, indent=2))
        (folder / "senate_meeting.json").write_text(json.dumps(meeting, ensure_ascii=False, indent=2))
        minutes_urls = find_key(meeting, "urlUltimaAtaPublicada") + find_key(meeting, "urlAta")
        with tempfile.TemporaryDirectory() as temporary:
            parts = []
            for index, unit in enumerate(units):
                target = Path(temporary) / f"{index:04d}.mp3"
                response = client.get(unit["enderecoAudio"], timeout=300)
                response.raise_for_status()
                target.write_bytes(response.content)
                parts.append(target)
            listing = Path(temporary) / "list.txt"
            listing.write_text("".join(f"file '{part}'\n" for part in parts))
            subprocess.run(
                ["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(listing), "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", str(folder / "input.wav")],
                check=True,
                capture_output=True,
            )
            offsets = []
            position = 0.0
            for part in parts:
                probe = subprocess.run(
                    ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(part)],
                    check=True,
                    capture_output=True,
                    text=True,
                )
                length = float(probe.stdout.strip())
                offsets.append((position, position + length))
                position += length
        if minutes_urls:
            response = client.get(minutes_urls[0], timeout=120)
            if response.status_code == 200 and response.content[:4] == b"%PDF":
                (folder / "minutes.pdf").write_bytes(response.content)
                subprocess.run(["pdftotext", "-layout", str(folder / "minutes.pdf"), str(folder / "minutes.txt")], check=False)
    segments = [
        {
            "start": start,
            "end": end,
            "speaker": speaker_name(unit),
            "role": unit.get("nomeOrador", ""),
            "kind": unit.get("descricao", ""),
            "started_at": unit["dataUnidade"],
        }
        for unit, (start, end) in zip(units, offsets)
    ]
    reference = {
        "source": f"{BASE}/taquigrafia/videos/reuniao/{code}",
        "code": code,
        "speech_genre": "senate-committee",
        "num_speakers": len({segment["speaker"] for segment in segments}),
        "duration": position,
        "segments": segments,
    }
    (folder / "reference.json").write_text(json.dumps(reference, ensure_ascii=False, indent=2))
    print(f"senate-{code}: {len(segments)} units, {reference['num_speakers']} speakers, {position / 60:.1f} min, minutes={'yes' if (folder / 'minutes.pdf').exists() else 'no'}")


BOILERPLATE = re.compile(r"^(SENADO FEDERAL|Secretaria-Geral da Mesa|Assinado eletronicamente.*|Para verificar as assinaturas.*)$")


def minutes_summary(text: str) -> str:
    lines = [line.strip() for line in text.splitlines()]
    body = " ".join(line for line in lines if line and not BOILERPLATE.match(line))
    body = re.sub(r"\s+", " ", body)
    closing = re.search(r"íntegra das notas taquigráficas\.|notas taquigráficas\.", body, re.I)
    if closing:
        return body[: closing.end()]
    transcript = re.search(r"\b(O SR\.|A SRA\.) [A-ZÀ-Ú]", body)
    return body[: transcript.start()].strip() if transcript else body


def overlap(a_start: float, a_end: float, b_start: float, b_end: float) -> float:
    return max(0.0, min(a_end, b_end) - max(a_start, b_start))


def gold(code: str) -> None:
    folder = SENATE_RUNS / f"senate-{code}"
    reference = json.loads((folder / "reference.json").read_text())
    transcript = json.loads((folder / "transcript.json").read_text())
    totals: dict[str, dict[str, float]] = {}
    for item in transcript["diarization"]:
        votes = totals.setdefault(item["speaker"], {})
        for segment in reference["segments"]:
            shared = overlap(item["start"], item["end"], segment["start"], segment["end"])
            if shared:
                votes[segment["speaker"]] = votes.get(segment["speaker"], 0.0) + shared
    speech: dict[str, float] = {}
    for item in transcript["diarization"]:
        speech[item["speaker"]] = speech.get(item["speaker"], 0.0) + item["end"] - item["start"]
    speakers = {}
    purity = {}
    for label, votes in sorted(totals.items()):
        if not votes:
            speakers[label] = None
            continue
        best = max(votes, key=votes.get)
        purity[label] = round(votes[best] / sum(votes.values()), 3)
        reliable = speech.get(label, 0.0) >= MIN_SPEECH_SECONDS and purity[label] >= MIN_PURITY
        speakers[label] = best if reliable else None
    minutes = (folder / "minutes.txt").read_text() if (folder / "minutes.txt").exists() else ""
    data = {"speakers": speakers, "purity": purity, "reference_summary": minutes_summary(minutes), "derived_from": "senate units overlap"}
    (folder / "gold.json").write_text(json.dumps(data, ensure_ascii=False, indent=2))
    print(json.dumps({"speakers": speakers, "purity": purity}, ensure_ascii=False, indent=2))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["discover", "build", "gold"])
    parser.add_argument("values", nargs="+")
    args = parser.parse_args()
    if args.command == "discover":
        discover(args.values[0], args.values[1])
    elif args.command == "build":
        for code in args.values:
            build(code)
    else:
        for code in args.values:
            gold(code)


if __name__ == "__main__":
    main()
