import logging
from collections.abc import Awaitable, Callable
from pathlib import Path
from time import perf_counter

from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.config import ENV_FILE, settings
from app.routers import admin, auth, conversations, profile

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger("chatqa")

app = FastAPI(
    title="ChatQA Intelligence API",
    description="A persisted chat application API with configurable mock and AI response providers.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.middleware("http")
async def log_request(request: Request, call_next: Callable[[Request], Awaitable[Response]]) -> Response:
    started = perf_counter()
    response = await call_next(request)
    elapsed_ms = (perf_counter() - started) * 1000
    logger.info("%s %s %s %.1fms", request.method, request.url.path, response.status_code, elapsed_ms)
    return response


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(_request: Request, exc: StarletteHTTPException) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": {"message": exc.detail, "status": exc.status_code}},
        headers=exc.headers,
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_request: Request, exc: RequestValidationError) -> JSONResponse:
    details = [
        {"loc": error.get("loc"), "message": error.get("msg"), "type": error.get("type")}
        for error in exc.errors()
    ]
    return JSONResponse(
        status_code=422,
        content={"error": {"message": "Request validation failed", "details": details, "status": 422}},
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled request error", exc_info=exc)
    return JSONResponse(status_code=500, content={"error": {"message": "Internal server error", "status": 500}})


@app.get("/api/health", tags=["health"])
def health() -> dict[str, str | bool | None]:
    if settings.llm_provider == "openai_compatible":
        api_key = settings.llm_api_key
        api_key_variable = "LLM_API_KEY"
    else:
        api_key = None
        api_key_variable = None
    api_key_value = api_key.get_secret_value() if api_key is not None else None
    model = (
        settings.ollama_model
        if settings.llm_provider == "ollama"
        else settings.llm_model
        if settings.llm_provider == "openai_compatible"
        else None
    )

    return {
        "status": "ok",
        "llm_provider": settings.llm_provider,
        "llm_model": model,
        "llm_api_key_variable": api_key_variable,
        "llm_api_key_present": api_key is not None,
        "llm_api_key_empty": api_key_variable is not None
        and (not api_key_value or not api_key_value.strip()),
        "env_file_loaded": _env_file_loaded(),
    }


def _env_file_loaded() -> bool:
    return Path(ENV_FILE).is_file()


app.include_router(auth.router)
app.include_router(conversations.router)
app.include_router(profile.router)
app.include_router(admin.router)
