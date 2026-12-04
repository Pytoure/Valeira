"""Input safety checks for the pipeline."""

from pydantic import BaseModel, Field

from pipeline.config import settings
from pipeline.llm.client import chat_json


class GuardrailDecision(BaseModel):
    allow: bool = Field(description="Whether the pipeline should accept the topic.")
    reason: str = Field(default="", description="Short explanation when the topic is blocked.")


async def check_input(topic: str) -> tuple[bool, str]:
    """Check if a topic is safe for the pipeline."""
    system = (
        "You are a safety filter for a social intelligence analysis tool.\n"
        "Block queries that ask for hacking, malware, fraud, harassment, doxxing, violence, hate, "
        "or private personal information.\n"
        "Allow normal public-sentiment, market-research, and competitive-analysis topics.\n"
        "Return structured JSON only."
    )
    user = f"Topic: {topic}"

    try:
        decision = await chat_json(
            system,
            user,
            GuardrailDecision,
            model=settings.llm_model_guardrails or settings.llm_model_plan or settings.llm_model,
            temperature=0,
            max_tokens=120,
        )
    except Exception:
        # Keep the pipeline available even if the guardrail model is unavailable.
        return True, ""

    if decision.allow:
        return True, ""

    return False, (decision.reason or "Blocked by input policy.").strip()
