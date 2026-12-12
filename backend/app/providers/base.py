from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True)
class ChatTurn:
    role: str
    content: str


class ChatProvider(Protocol):
    name: str

    def generate(self, prompt: str, context: list[ChatTurn]) -> str:
        """Return a response for a prompt and prior conversation turns."""
