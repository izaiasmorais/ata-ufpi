import json
import sys
from math import comb

from eval.run_llm import gold_aliases, load, name_matches, names_only


def outcomes(runs: list[str], strategy: str, fuzzy: bool) -> list[bool]:
    results = []
    for run in runs:
        gold = gold_aliases(load(run, "gold.json"))
        predicted = names_only(load(run, f"naming-{strategy}.json"))
        for label in sorted(gold):
            if gold[label]:
                results.append(name_matches(predicted.get(label), gold[label], fuzzy=fuzzy))
    return results


def exact_mcnemar(only_left: int, only_right: int) -> float:
    discordant = only_left + only_right
    if not discordant:
        return 1.0
    tail = sum(comb(discordant, k) for k in range(0, min(only_left, only_right) + 1)) / 2**discordant
    return min(1.0, 2 * tail)


def main(spec_path: str) -> None:
    spec = json.loads(open(spec_path).read())
    for comparison in spec["comparisons"]:
        left = outcomes(comparison["left_runs"], comparison["left_strategy"], comparison["fuzzy"])
        right = outcomes(comparison["right_runs"], comparison["right_strategy"], comparison["fuzzy"])
        only_left = sum(1 for a, b in zip(left, right) if a and not b)
        only_right = sum(1 for a, b in zip(left, right) if b and not a)
        print(
            f"{comparison['name']:<48} left {sum(left)}/{len(left)} right {sum(right)}/{len(right)} "
            f"only_left {only_left} only_right {only_right} p={exact_mcnemar(only_left, only_right):.4f}"
        )


if __name__ == "__main__":
    main(sys.argv[1])
