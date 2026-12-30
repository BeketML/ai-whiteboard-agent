from __future__ import annotations

import logging
from typing import Literal

from openai import OpenAI

from ..config import get_settings

logger = logging.getLogger(__name__)

_client: OpenAI | None = None


def _client_or_raise() -> OpenAI:
    global _client
    settings = get_settings()
    if not (settings.perplexity_api_key or "").strip():
        raise ValueError("PERPLEXITY_API_KEY is not set")
    if _client is None:
        _client = OpenAI(
            api_key=settings.perplexity_api_key,
            base_url=settings.perplexity_base_url,
        )
    return _client


SYSTEM_PROMPT = (
    "You are a precise research assistant. "
    "Answer the question factually and concisely, citing up-to-date information. "
    "If the topic has changed recently, prefer the most current data. "
    "Keep your answer focused and no longer than 3–4 short paragraphs unless more detail is requested."
)


def search(
    query: str,
    depth: Literal["fast", "normal", "deep"] = "normal",
) -> dict:
    settings = get_settings()
    model = settings.perplexity_model_map[depth]
    client = _client_or_raise()

    response = client.chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": query},
        ],
    )

    answer = response.choices[0].message.content or ""

    # "citations" is a Perplexity extension, so the OpenAI client keeps it in model_extra.
    citations = (response.model_extra or {}).get("citations") or []

    return {
        "query": query,
        "answer": answer,
        "citations": citations,
    }


def run(
    queries: list[str],
    depth: Literal["fast", "normal", "deep"] = "normal",
) -> list[dict]:
    """Answer each query; failed queries are logged and left out of the result."""
    results: list[dict] = []
    for q in queries:
        logger.info("Research query: %s", q[:120])
        try:
            results.append(search(q, depth=depth))
        except Exception as exc:
            logger.warning("Research failed for query: %s", exc)
    return results


def format_research_block(results: list[dict]) -> str:
    lines = ["=== RESEARCH FINDINGS ===\n"]
    for r in results:
        lines.append(f"Q: {r['query']}")
        lines.append(f"A: {r['answer']}")
        if r["citations"]:
            lines.append("Sources: " + ", ".join(r["citations"][:3]))
        lines.append("")
    lines.append("=== END OF RESEARCH ===")
    return "\n".join(lines)
