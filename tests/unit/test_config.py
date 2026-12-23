import re
from pathlib import Path

import pytest
import yaml


CONFIG = Path(__file__).resolve().parents[2] / "config"


def test_workflow_and_agent_steps() -> None:
    config = yaml.safe_load((CONFIG / "agents.yaml").read_text(encoding="utf-8"))
    steps = config["workflow"]
    assert steps == ["brief", "scope", "plan", "router", "context", "execute", "verify"]
    for agent in config["agents"].values():
        assert agent["step"] in steps


def test_effort_tiers_and_support_sampling() -> None:
    effort = yaml.safe_load((CONFIG / "effort.yaml").read_text(encoding="utf-8"))
    models = yaml.safe_load((CONFIG / "models.yaml").read_text(encoding="utf-8"))
    profiles = models["profiles"]
    assert {"free-local", "free", "hybrid", "paid"} <= profiles.keys()

    for level, rate in {"low": 0.0, "medium": 0.3, "high": 1.0}.items():
        config = effort[level]
        assert config["support_sample_rate"] == rate
        for step in ("brief", "scope", "plan", "execute"):
            tier = config[step]
            if level == "low" and step == "plan":
                assert tier is None
            else:
                assert all(isinstance(profile[tier], list) for profile in profiles.values())


@pytest.mark.parametrize(
    ("name", "jurisdictions"),
    [("law_vn", ["VN"]), ("law_eu", ["EU"]), ("law_compare", ["VN", "EU"])],
)
def test_domain_resolves_rules_once(name: str, jurisdictions: list[str]) -> None:
    config = CONFIG / "domains" / f"{name}.yaml"
    domain = yaml.safe_load(config.read_text(encoding="utf-8"))
    assert domain["domain"] == name
    assert domain["jurisdictions"] == jurisdictions
    assert "local_files" in domain["connectors"]
    assert domain["rules"][0] == "global.md"
    ids: list[str] = []
    for filename in domain["rules"]:
        rules = (CONFIG / "rules" / filename).read_text(encoding="utf-8")
        ids.extend(re.findall(r"^- \*\*([GL]-\d+)\*\*", rules, re.MULTILINE))
    assert len(ids) == len(set(ids))
    assert {f"{group}-{i:02d}" for group in "GL" for i in range(1, 9)} <= set(ids)
