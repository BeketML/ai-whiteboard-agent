import json
import logging
import os
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from .agent_service import stream_agent_actions
from .imagegen.context_routes import router as context_router
from .imagegen.routes import router as imagegen_router
from .logging_config import configure_logging
from .request_logging_middleware import RequestLoggingMiddleware
from .schemas.agent_prompt import AgentPromptModel, validated_prompt_to_dict

logger = logging.getLogger(__name__)

SSE_HEADERS = {
    "Cache-Control": "no-cache, no-transform",
    "X-Accel-Buffering": "no",
}

CORS_ORIGINS = [o.strip() for o in os.environ.get("CORS_ORIGINS", "*").split(",") if o.strip()]


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    configure_logging()
    yield


app = FastAPI(title="AI whiteboard agent backend", lifespan=lifespan)
app.include_router(imagegen_router)
app.include_router(context_router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type"],
)
app.add_middleware(RequestLoggingMiddleware)


def _sse_event(data: dict) -> bytes:
    return f"data: {json.dumps(data, ensure_ascii=False)}\n\n".encode()


def _sse_events(prompt: dict) -> Iterator[bytes]:
    try:
        for change in stream_agent_actions(prompt):
            yield _sse_event(change)
    except Exception:
        logger.exception("SSE stream failed")
        yield _sse_event({"error": "The model request failed. See the server log for details."})


@app.post("/stream")
async def stream(request: Request):
    try:
        model = AgentPromptModel.model_validate(await request.json())
        events = _sse_events(validated_prompt_to_dict(model))
    except ValueError as e:  # malformed JSON or a pydantic ValidationError
        logger.warning("Invalid prompt: %s", e)
        events = iter([_sse_event({"error": "Invalid prompt"})])

    return StreamingResponse(events, media_type="text/event-stream", headers=SSE_HEADERS)
