import json

import pytest

from app import agent_service


@pytest.mark.parametrize("chunk_size", [7, 10_000])
def test_every_action_is_completed_once(monkeypatch: pytest.MonkeyPatch, chunk_size: int) -> None:
    """All actions must be completed, even when one chunk contains several of them."""
    reply = json.dumps(
        {"actions": [{"_type": "message", "text": text} for text in ("one", "two", "three")]}
    )
    chunks = [reply[i : i + chunk_size] for i in range(0, len(reply), chunk_size)]
    monkeypatch.setattr(agent_service, "_text_stream_for_model", lambda *_: iter(chunks))

    prompt = {"mode": {"type": "mode", "modeType": "working", "partTypes": [], "actionTypes": []}}
    events = list(agent_service.stream_agent_actions(prompt))

    assert [e["text"] for e in events if e["complete"]] == ["one", "two", "three"]
