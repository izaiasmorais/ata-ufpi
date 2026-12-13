import json
import sys
from math import sqrt

from eval.run_llm import RUNS, naming_metrics


def wilson(correct: int, total: int, z: float = 1.96) -> tuple[float, float]:
    if not total:
        return (0.0, 0.0)
    rate = correct / total
    denominator = 1 + z * z / total
    center = rate + z * z / (2 * total)
    margin = z * sqrt(rate * (1 - rate) / total + z * z / (4 * total * total))
    return (100 * (center - margin) / denominator, 100 * (center + margin) / denominator)


def totals(runs: list[str], strategy: str) -> dict[str, float]:
    rows = [naming_metrics(run, strategy) for run in runs if (RUNS / run / f"naming-{strategy}.json").exists()]
    nameable = sum(row["nameable"] for row in rows)
    correct = sum(row["correct"] for row in rows)
    strict = sum(round(row["accuracy_strict"] * row["nameable"] / 100) for row in rows)
    labels = sum(row["labels"] for row in rows)
    abstained = sum(round(row["abstention"] * row["labels"] / 100) for row in rows)
    answered = labels - abstained
    wrong = sum(round(row["wrong_name_rate"] * (row["labels"] - round(row["abstention"] * row["labels"] / 100)) / 100) for row in rows)
    low, high = wilson(correct, nameable)
    return {
        "meetings": len(rows),
        "labels": labels,
        "nameable": nameable,
        "correct": correct,
        "tolerant": 100 * correct / max(1, nameable),
        "tolerant_low": low,
        "tolerant_high": high,
        "strict": 100 * strict / max(1, nameable),
        "abstention": 100 * abstained / max(1, labels),
        "wrong": 100 * wrong / max(1, answered),
    }


def main(spec_path: str) -> None:
    spec = json.loads(open(spec_path).read())
    table = {}
    for condition in spec["conditions"]:
        result = totals(condition["runs"], condition["strategy"])
        table[condition["name"]] = result
        print(
            f"{condition['name']:<34} n={result['nameable']:>3} tolerant {result['correct']:>3} "
            f"({result['tolerant']:5.1f}% [{result['tolerant_low']:4.1f}-{result['tolerant_high']:5.1f}]) "
            f"strict {result['strict']:5.1f}% abst {result['abstention']:5.1f}% wrong {result['wrong']:5.1f}%"
        )
    (RUNS / spec.get("output", "naming_table.json")).write_text(json.dumps(table, indent=2))


if __name__ == "__main__":
    main(sys.argv[1])
