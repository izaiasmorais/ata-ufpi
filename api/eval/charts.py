import json
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

RUNS = Path(__file__).resolve().parents[1] / "runs"
CODES = ["15003", "14993", "15011", "15008", "13653", "15026", "15024", "14969", "15067", "15029", "15042", "15064", "15053", "15038", "15103"]

THEMES = {
    "paper": {
        "background": "#FFFFFF",
        "ink": "#1F1F1F",
        "muted": "#6B6B6B",
        "grid": "#E4E4E4",
        "accent": "#A8471F",
        "accent_light": "#E2B39C",
        "olive": "#3F5A3A",
        "olive_light": "#9DB394",
        "stone": "#B9B2A7",
        "stone_light": "#E3DED5",
        "font": "Helvetica",
        "scale": 1.0,
    },
    "beige": {
        "background": "#F4EEE2",
        "ink": "#2B2620",
        "muted": "#7A7064",
        "grid": "#E2D9C8",
        "accent": "#B4532A",
        "accent_light": "#E5B79C",
        "olive": "#4A5F3C",
        "olive_light": "#A9B98F",
        "stone": "#B3A894",
        "stone_light": "#DDD3C1",
        "font": "Helvetica",
        "scale": 1.25,
    },
    "mono": {
        "background": "#F4F3EF",
        "ink": "#2A2B2E",
        "muted": "#6A6B6F",
        "grid": "#E1DFDA",
        "accent": "#2A2B2E",
        "accent_light": "#8E8F93",
        "olive": "#2A2B2E",
        "olive_light": "#A9A8A4",
        "stone": "#B9B7B2",
        "stone_light": "#DEDCD7",
        "bad": "#A4442E",
        "reference_dark": "#2A2B2E",
        "others_dark": "#77787C",
        "others_light": "#CFCDC8",
        "font": "Helvetica",
        "scale": 1.25,
    },
}

THEMES["article"] = {**THEMES["mono"], "background": "#FFFFFF", "grid": "#E6E6E6", "scale": 1.0, "width": 5.5}
THEMES["slide"] = {**THEMES["mono"], "background": "none", "separator": "#F4F3EF"}


def size(theme: dict, height: float) -> tuple[float, float]:
    width = theme.get("width", 6.3)
    return width, height * width / 6.3


NAMING_LABELS = {
    "rules (baseline)": "Regras (linha de base)",
    "gpt-oss-20b direct": "GPT-OSS 20B",
    "qwen3-235b direct": "Qwen3 235B",
    "llama-4-maverick direct": "Llama 4 Maverick",
    "gemma-4-31b direct": "Gemma 4 31B",
    "deepseek extraction": "DeepSeek, extração",
    "deepseek direct": "DeepSeek, direta",
    "ASR prompt + deepseek": "Lista no Whisper",
    "deepseek + candidates": "Lista no LLM",
    "ASR prompt + deepseek + candidates": "Lista no Whisper e no LLM",
}


def style(theme: dict) -> None:
    plt.rcParams.update(
        {
            "font.family": theme["font"],
            "font.size": 9 * theme["scale"],
            "axes.edgecolor": theme["muted"],
            "axes.labelcolor": theme["ink"],
            "xtick.color": theme["ink"],
            "ytick.color": theme["ink"],
            "text.color": theme["ink"],
            "figure.facecolor": theme["background"],
            "axes.facecolor": theme["background"],
            "savefig.facecolor": theme["background"],
            "axes.spines.top": False,
            "axes.spines.right": False,
            "pdf.fonttype": 42,
        }
    )


def comma(value: float, digits: int = 1) -> str:
    return f"{value:.{digits}f}".replace(".", ",")


def naming_chart(theme: dict, out: Path) -> None:
    data = json.loads((RUNS / "naming_senate15.json").read_text())
    names = list(NAMING_LABELS)
    fig, ax = plt.subplots(figsize=size(theme, 3.6))
    for index, name in enumerate(names):
        row = data[name]
        is_reference = name == "deepseek direct"
        color = theme["accent"] if is_reference else theme.get("others_dark", theme["olive"])
        light = theme["accent_light"] if is_reference else theme.get("others_light", theme["olive_light"])
        ax.barh(index, row["tolerant"], color=light, height=0.62, zorder=2)
        ax.barh(index, row["strict"], color=color, height=0.62, zorder=3)
        ax.plot([row["tolerant_low"], row["tolerant_high"]], [index, index], color=theme["ink"], linewidth=0.9, zorder=4)
        ax.text(row["tolerant_high"] + 1.2, index, comma(row["tolerant"]), va="center", fontsize=8 * theme["scale"], color=theme["ink"])
    ax.set_yticks(range(len(names)), [NAMING_LABELS[name] for name in names])
    ax.set_xlim(0, 105)
    ax.set_xlabel("Acurácia nos 80 rótulos identificáveis (%)")
    ax.grid(axis="x", color=theme["grid"], linewidth=0.6, zorder=0)
    ax.tick_params(axis="y", length=0)
    handles = [
        plt.Rectangle((0, 0), 1, 1, color=theme.get("others_light", theme["olive_light"])),
        plt.Rectangle((0, 0), 1, 1, color=theme.get("others_dark", theme["olive"])),
        plt.Line2D([0], [0], color=theme["ink"], linewidth=0.9),
    ]
    ax.legend(handles, ["tolerante à grafia", "grafia exata", "IC 95% (Wilson)"], loc="lower right", frameon=False, fontsize=7.5 * theme["scale"])
    fig.tight_layout()
    fig.savefig(out, dpi=300)
    plt.close(fig)


def errors_chart(theme: dict, out: Path) -> None:
    conditions = [
        ("Regras", "errors-rules-senate"),
        ("GPT-OSS 20B", "errors-direct-gptoss20b-senate"),
        ("DeepSeek", "errors-direct-senate"),
        ("DeepSeek com\nlista no Whisper", "errors-direct-senate-vocab"),
    ]
    buckets = [
        ("Nome exato", ["exact"], theme["olive"]),
        ("Grafia diferente", ["spelling"], theme["olive_light"]),
        ("Irreconhecível ou cargo", ["outside_list"], theme["stone"]),
        ("Nome de outra pessoa", ["other_speaker", "mentioned_participant"], theme.get("bad", theme["accent"])),
        ("Abstenção", ["abstained"], theme["stone_light"]),
    ]
    fig, ax = plt.subplots(figsize=size(theme, 2.5))
    for index, (_, filename) in enumerate(conditions):
        counts = json.loads((RUNS / f"{filename}.json").read_text())
        left = 0
        for _, keys, color in buckets:
            value = sum(counts.get(key, 0) for key in keys)
            if value:
                ax.barh(index, value, left=left, color=color, height=0.6, edgecolor=theme.get("separator", theme["background"]), linewidth=0.8)
                if value >= 4:
                    dark = color in (theme["olive"], theme["accent"], theme.get("bad"))
                    ax.text(left + value / 2, index, str(value), ha="center", va="center", fontsize=8 * theme["scale"], color="#FFFFFF" if dark else theme["ink"])
            left += value
    ax.set_yticks(range(len(conditions)), [label for label, _ in conditions])
    ax.invert_yaxis()
    ax.set_xlim(0, 80)
    ax.set_xlabel("Rótulos identificáveis")
    ax.tick_params(axis="y", length=0)
    handles = [plt.Rectangle((0, 0), 1, 1, color=color) for _, _, color in buckets]
    ax.legend(handles, [label for label, _, _ in buckets], loc="upper center", bbox_to_anchor=(0.45, -0.32), ncol=5, frameon=False, fontsize=7.2 * theme["scale"], handlelength=1, columnspacing=1)
    fig.tight_layout()
    fig.savefig(out, bbox_inches="tight", dpi=300)
    plt.close(fig)


def meeting_label(code: str) -> str:
    meeting = json.loads((RUNS / "senate" / f"senate-{code}" / "senate_meeting.json").read_text())["DetalheReuniao"]["reuniao"]
    date = meeting["dataInicio"][8:10] + "/" + meeting["dataInicio"][5:7]
    return f"{meeting['colegiadoCriador']['sigla']} {date}"


def attribution_chart(theme: dict, out: Path) -> None:
    rows = []
    for code in CODES:
        data = json.loads((RUNS / "senate" / f"senate-{code}" / "attribution.json").read_text())
        rows.append((meeting_label(code), data["plain"]["correct"], data["speaker_aware"]["correct"]))
    seen: dict[str, int] = {}
    unique = []
    for label, plain, aware in rows:
        seen[label] = seen.get(label, 0) + 1
        unique.append((label if seen[label] == 1 else f"{label} (2ª)", plain, aware))
    rows = sorted(unique, key=lambda row: row[2] - row[1])
    fig, ax = plt.subplots(figsize=size(theme, 3.9))
    for index, (_, plain, aware) in enumerate(rows):
        color = theme["accent"]
        ax.plot([plain, aware], [index, index], color=theme["stone"], linewidth=2, zorder=1)
        ax.scatter(plain, index, s=28 * theme["scale"], color=theme["stone"], zorder=2)
        ax.scatter(aware, index, s=34 * theme["scale"], color=color, zorder=3)
    ax.set_yticks(range(len(rows)), [row[0] for row in rows])
    ax.set_xlabel("Atribuições corretas no resumo (juiz GLM 5.3)")
    ax.grid(axis="x", color=theme["grid"], linewidth=0.6, zorder=0)
    ax.tick_params(axis="y", length=0)
    handles = [
        plt.Line2D([0], [0], marker="o", color="none", markerfacecolor=theme["stone"], markersize=6),
        plt.Line2D([0], [0], marker="o", color="none", markerfacecolor=theme["accent"], markersize=6),
    ]
    ax.legend(handles, ["texto corrido", "speaker-aware"], loc="lower right", frameon=False, fontsize=8 * theme["scale"])
    fig.tight_layout()
    fig.savefig(out, dpi=300)
    plt.close(fig)


def judges_chart(theme: dict, out: Path) -> None:
    data = json.loads((RUNS / "judge_agreement15.json").read_text())
    judges = [("GLM 5.3", "glm"), ("Qwen3 235B", "qwen3")]
    fig, ax = plt.subplots(figsize=size(theme, 2.8))
    width = 0.36
    for index, (label, key) in enumerate(judges):
        plain = data[key]["claims"]["plain"]["correct"]
        aware = data[key]["claims"]["speaker_aware"]["correct"]
        ax.bar(index - width / 2, plain, width, color=theme["stone"])
        ax.bar(index + width / 2, aware, width, color=theme["accent"])
        ax.text(index - width / 2, plain + 4, str(plain), ha="center", fontsize=9 * theme["scale"])
        ax.text(index + width / 2, aware + 4, f"{aware} (+{round(100 * (aware / plain - 1))}%)", ha="center", fontsize=9 * theme["scale"], color=theme["accent"])
    ax.set_xticks(range(len(judges)), [label for label, _ in judges])
    ax.set_ylabel("Atribuições corretas (15 reuniões)")
    ax.set_ylim(0, 300)
    ax.grid(axis="y", color=theme["grid"], linewidth=0.6, zorder=0)
    ax.set_axisbelow(True)
    handles = [plt.Rectangle((0, 0), 1, 1, color=theme["stone"]), plt.Rectangle((0, 0), 1, 1, color=theme["accent"])]
    ax.legend(handles, ["texto corrido", "speaker-aware"], loc="upper center", frameon=False, ncol=2)
    fig.tight_layout()
    fig.savefig(out, dpi=300)
    plt.close(fig)


def main() -> None:
    theme_name, out_dir, extension = sys.argv[1], Path(sys.argv[2]), sys.argv[3]
    out_dir.mkdir(parents=True, exist_ok=True)
    theme = THEMES[theme_name]
    style(theme)
    naming_chart(theme, out_dir / f"qp2-naming.{extension}")
    errors_chart(theme, out_dir / f"qp2-errors.{extension}")
    attribution_chart(theme, out_dir / f"qp3-attribution.{extension}")
    judges_chart(theme, out_dir / f"qp3-judges.{extension}")
    print("ok", out_dir)


if __name__ == "__main__":
    main()
