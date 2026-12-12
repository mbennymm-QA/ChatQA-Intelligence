import re

from app.providers.base import ChatTurn


class MockChatProvider:
    name = "deterministic-mock"
    model: str | None = None

    def generate(self, prompt: str, context: list[ChatTurn]) -> str:
        text = prompt.strip()
        normalized = text.lower()
        words = set(re.findall(r"\b[\w'-]+\b", normalized))

        if words.intersection({"hello", "hi", "hey"}) and len(words) < 8:
            return "Hello! I’m the ChatQA demo assistant. What would you like to explore today?"
        if "password" in normalized and any(word in normalized for word in ("change", "reset", "forgot")):
            return (
                "For a secure password reset, use the account settings page after signing in. "
                "If you cannot sign in, use your organization’s verified recovery process. "
                "Never share a password or one-time code in chat."
            )
        if "python" in normalized:
            return (
                "Python is a general-purpose programming language known for readable syntax. "
                "A useful way to approach your question is to isolate the input, expected output, "
                "and any error message. Share those details and I can help reason through it."
            )
        if "test" in normalized or "quality" in normalized:
            return (
                "A practical quality approach starts with the user journey: define observable "
                "acceptance criteria, cover a representative success path and important edge cases, "
                "then make failures easy to diagnose with useful logs and stable identifiers."
            )
        if "summar" in normalized:
            return (
                "I can help summarize text you provide. This demo uses a deterministic mock response "
                "provider rather than a real AI model, so treat its output as illustrative."
            )
        if "help" in normalized or "what can you do" in normalized:
            return (
                "I can discuss common topics, help organize a problem, and suggest next steps. "
                "This is a deterministic demo assistant—not a real AI model—and responses are generated locally."
            )

        if context:
            return (
                f"You said: “{text[:500]}”. Based on the conversation so far, a useful next step is to "
                "clarify the outcome you want and any constraints. This response comes from the local "
                "deterministic mock provider, not a real AI model."
            )
        return (
            f"You said: “{text[:500]}”. I can help think this through. Tell me a little more about "
            "your goal or the result you expect. This is a deterministic local mock response, not a real AI model."
        )
