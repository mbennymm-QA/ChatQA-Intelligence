from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True)
class ChatTurn:
    role: str
    content: str


DEFAULT_SYSTEM_PROMPT = (
    "You are ChatQA Intelligence, a helpful conversational assistant. "
    "Use the conversation context to answer follow-up questions. Be clear and honest; "
    "if you are uncertain, say so rather than inventing facts."
)


def bounded_context_messages(
    context: list[ChatTurn],
    *,
    max_messages: int,
    max_characters: int,
) -> list[dict[str, str]]:
    valid_turns = [turn for turn in context if turn.role in {"user", "assistant"}]
    recent_turns = valid_turns[-max_messages:]
    bounded: list[dict[str, str]] = []
    remaining_characters = max_characters

    for turn in reversed(recent_turns):
        if remaining_characters == 0:
            break
        content = turn.content[-remaining_characters:]
        bounded.append({"role": turn.role, "content": content})
        remaining_characters -= len(content)

    return list(reversed(bounded))


class ChatProviderError(Exception):
    def __init__(
        self,
        message: str,
        *,
        status_code: int = 502,
        retry_after: str | None = None,
        retryable: bool = False,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.retry_after = retry_after
        self.retryable = retryable


class ChatProvider(Protocol):
    name: str
    model: str | None

    def generate(self, prompt: str, context: list[ChatTurn]) -> str:
        """Return a response for a prompt and prior conversation turns."""
