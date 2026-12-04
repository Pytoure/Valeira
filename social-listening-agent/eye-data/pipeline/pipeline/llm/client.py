"""Hosted LLM client — structured output via OpenAI-compatible API."""

from pathlib import Path
from typing import TypeVar

from langchain_openai import ChatOpenAI
from pydantic import BaseModel

from pipeline.config import settings

T = TypeVar("T", bound=BaseModel)

_PROMPTS_DIR = Path(__file__).resolve().parent.parent / "prompts"


def _get_client(**overrides) -> ChatOpenAI:
    """Create an OpenAI-compatible chat client with default settings."""
    return ChatOpenAI(
        model=overrides.pop("model", settings.llm_model),
        api_key=overrides.pop("api_key", settings.llm_api_key),
        base_url=overrides.pop("base_url", settings.llm_base_url),
        temperature=overrides.pop("temperature", 0.6),
        top_p=overrides.pop("top_p", 0.9),
        max_completion_tokens=overrides.pop("max_tokens", 4096),
        default_headers=overrides.pop(
            "default_headers",
            {
                "HTTP-Referer": "https://eye-data.local",
                "X-Title": "Eye Data",
            },
        ),
        **overrides,
    )


def load_prompt(name: str) -> tuple[str, str]:
    """Load a prompt .md file, return (system, user_template).

    The file is split on '## System' and '## User' headers.
    """
    path = _PROMPTS_DIR / f"{name}.md"
    text = path.read_text(encoding="utf-8")

    system = ""
    user = ""
    current = None

    for line in text.splitlines():
        stripped = line.strip().lower()
        if stripped == "## system":
            current = "system"
            continue
        elif stripped == "## user":
            current = "user"
            continue
        elif stripped.startswith("# "):
            # Title line — skip
            continue

        if current == "system":
            system += line + "\n"
        elif current == "user":
            user += line + "\n"

    return system.strip(), user.strip()


async def chat_json(
    system: str,
    user: str,
    response_model: type[T],
    *,
    model: str | None = None,
    temperature: float = 0.2,
    max_tokens: int = 4096,
) -> T:
    """Call the configured model endpoint and parse response into a Pydantic model.

    Uses with_structured_output for models that support it,
    falls back to manual JSON parsing.
    """
    llm = _get_client(model=model or settings.llm_model, temperature=temperature, max_tokens=max_tokens)

    structured_llm = llm.with_structured_output(response_model)
    result = await structured_llm.ainvoke(
        [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ]
    )
    return result


async def chat_text(
    system: str,
    user: str,
    *,
    model: str | None = None,
    temperature: float = 0.2,
    max_tokens: int = 650,
) -> str:
    """Call the configured model endpoint and return plain text response."""
    llm = _get_client(model=model or settings.llm_model, temperature=temperature, max_tokens=max_tokens)
    resp = await llm.ainvoke(
        [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ]
    )
    return str(resp.content)
