# AI Whiteboard Agent

An AI agent that works on a shared whiteboard: it sees the canvas and answers by drawing, editing and generating images on it, not only by chatting.

![Python 3.11+](https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-SSE-009688?logo=fastapi&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![HackNU 2026](https://img.shields.io/badge/HackNU-2026-555)

Built on 4–5 April 2026 at the HackNU hackathon for the "AI Brainstorm Canvas" brief. The canvas is [tldraw](https://tldraw.dev); the client started from the tldraw agent starter kit ([what is ours and what is not](#template-and-own-work)).

## What it does

- **Acts on the canvas.** The model returns a stream of typed actions (create, move, align, draw with a pen, set a todo and so on, 24 in total). Shapes appear while the answer is still being generated.
- **Sees the board.** Each request carries a screenshot of the viewport, simplified shape data, the selection, recent user edits, the chat history and automatic layout warnings.
- **Checks its own work.** The agent can review an area, keep a todo list and schedule follow-up requests until the list is done.
- **Generates images and slide decks.** One action creates a single picture; another plans a deck, researches missing facts, and renders each slide. Results are placed on the canvas.
- **Uses your reference files.** Images and text files uploaded in the sidebar belong to one canvas page and guide the images generated there.
- **Listens to voice commands.** Say the name of one of five personas (Beket, Bauka, Adik, Dilnaz, Salta) and a command. The persona sets the tone of the answer.
- **Auto-Suggest.** When switched on, the agent reacts after 2.5 seconds without edits and fixes or completes the drawing.
- **Shared rooms.** People who open the same `?room=` link edit the same board.

## Architecture

```mermaid
flowchart LR
    subgraph browser["Browser: React + tldraw"]
        input["Chat, voice, Auto-Suggest"] --> agent["Agent<br/>collects canvas context"]
        actions["Action handlers"] --> canvas["Canvas"]
        canvas --> agent
        sidebar["Context sidebar"]
    end

    subgraph backend["Backend: FastAPI"]
        stream["POST /stream<br/>prompt builder, JSON stream parser"]
        imagegen["/api/image-gen<br/>single image, slide deck"]
        context["/api/context/temporary<br/>reference files"]
        disk[("Local disk")]
        context --> disk
        imagegen --> disk
    end

    agent -->|"prompt as JSON"| stream
    stream -->|"actions over SSE"| actions
    actions -->|"generateImage"| imagegen
    sidebar --> context

    stream --> llm["Claude on Bedrock<br/>Gemini, GPT"]
    imagegen --> gemini["Gemini, Imagen"]
    imagegen --> perplexity["Perplexity"]
    canvas <-->|"room sync"| sync["tldraw demo server"]
```

**One agent turn**

1. The client builds a prompt from 17 kinds of context parts and posts it to `/stream`.
2. The backend builds the system prompt (rules plus the JSON schema of the allowed actions) and calls the selected model.
3. The reply is one growing JSON object. The backend closes the open brackets of each partial reply, parses it and sends every action as `complete: false` until the next one starts.
4. The client applies each action, reverts the unfinished version when an update arrives, and stores the diff in the chat history.
5. If the agent scheduled a review, requested data or left todos open, the client starts the next turn by itself.

**Slide deck:** Gemini looks for missing facts → Perplexity answers up to four queries → Gemini writes a slide-by-slide scenario → Gemini renders each slide, with Imagen as the fallback. A single image skips straight to rendering.

## Tech

| Part | Used for |
|---|---|
| React 19, TypeScript, Vite 7 | Client |
| tldraw 4, `@tldraw/sync` | Canvas and shared rooms |
| Zod | Action schemas, exported to JSON for the backend |
| Web Speech API | Voice commands |
| FastAPI, Pydantic, Uvicorn | API, prompt validation, SSE |
| boto3, `openai`, `google-genai`, `anthropic` | Model providers |
| Pillow | Shrinking screenshots to the Bedrock size limit |

### Models

| Name in the UI | Model ID | Provider |
|---|---|---|
| `claude-sonnet-4-5` (default) | `eu.anthropic.claude-sonnet-4-6` | Amazon Bedrock |
| `claude-opus-4-5` | `eu.anthropic.claude-opus-4-20250514-v1:0` | Amazon Bedrock |
| `gemini-3-pro-preview`, `gemini-3-flash-preview` | same | Google |
| `gpt-5.2-2025-12-11` | same | OpenAI |

The two Claude names do not match the model IDs behind them. The list lives in `backend/app/models_config.py` and `web/shared/models.ts`; keep both files in step.

## Repository layout

```text
backend/
  app/main.py              FastAPI app and POST /stream
  app/agent_service.py     model call -> stream of actions
  app/llm_stream.py        one streaming function per provider
  app/prompt/              system prompt and message builders
  app/data/schemas/        action schemas exported from web/
  app/imagegen/            image pipeline, upload routes, default brand files
  tests/
web/
  client/agent/            agent loop and its managers
  client/actions/          one handler per action
  client/parts/            one builder per kind of context
  client/components/       chat, sidebar, voice, Auto-Suggest
  shared/                  schemas, types and shape conversion
```

## Run it locally

> These steps come from the code and the lock files. They were not re-run after the last cleanup of this repository.

You need Python 3.11+, [uv](https://docs.astral.sh/uv/), Node.js 20.19+ or 22.12+, and credentials for at least one model provider.

```bash
git clone https://github.com/BeketML/ai-whiteboard-agent.git
cd ai-whiteboard-agent
```

**Backend**, on port 8000:

```bash
cd backend
cp .env.example .env   # fill in the providers you use
uv sync --extra dev
uv run uvicorn app.main:app --env-file .env --port 8000
```

**Web client**, in a second terminal:

```bash
cd web
npm install
npm run dev
```

Open <http://localhost:5173>. The dev server sends `/stream` and `/api` to the backend and also listens on your local network. Voice commands need a browser with the Web Speech API, and `localhost` or HTTPS for microphone access.

**Tests** (no keys needed; the live image test is skipped without `GOOGLE_API_KEY`):

```bash
cd backend
uv run pytest
```

## Configuration

Backend variables, see [`backend/.env.example`](backend/.env.example):

| Variable | Needed for | Default |
|---|---|---|
| `AWS_REGION` and AWS credentials | Claude models | `eu-central-1`, standard AWS credential chain |
| `GOOGLE_API_KEY` | Gemini models and all image generation | none |
| `OPENAI_API_KEY` | GPT model | none |
| `PERPLEXITY_API_KEY` | Research for slide decks | none, research is skipped |
| `GEMINI_TEXT_MODEL`, `GEMINI_IMAGE_MODEL`, `IMAGEN_MODEL` | Image pipeline models | see `.env.example` |
| `IMAGEGEN_CONTEXT_DIR`, `IMAGEGEN_ARTIFACTS_DIR` | Storage folders | inside `backend/` |
| `CORS_ORIGINS` | Client on another origin | `*` |
| `LOG_LEVEL`, `LOG_FILE` | Logging | `INFO`, stderr only |

Finer image settings are in `backend/app/imagegen/config.py`; more logging options are in `backend/app/logging_config.py`.

Client variables, see [`web/.env.example`](web/.env.example):

| Variable | Purpose | Default |
|---|---|---|
| `VITE_AGENT_API` (shell variable) | Target of the dev proxy | `http://127.0.0.1:8000` |
| `VITE_STREAM_URL`, `VITE_AGENT_API_BASE` | Backend on another origin | same origin |
| `VITE_DEFAULT_ROOM_ID` | Room without a `?room=` parameter | `ai-whiteboard-agent-default` |
| `VITE_SPEECH_LANG` | Voice recognition language | `ru-RU` |

### API

| Method and path | Purpose |
|---|---|
| `POST /stream` | Agent prompt in, actions out as server-sent events |
| `POST /api/image-gen/single` | Generate one image |
| `POST /api/image-gen/deck` | Generate 1 to 12 slides |
| `GET /api/image-gen/jobs/{job_id}/{file}` | Download a result |
| `GET`, `POST /api/context/temporary/boards` | List or create page folders |
| `DELETE /api/context/temporary/boards/{id}` | Delete a page folder |
| `GET`, `POST`, `DELETE .../boards/{id}/files` | List, upload or clear reference files |
| `GET`, `DELETE .../boards/{id}/files/{name}` | Read or delete one file |

## Limitations

- **Boards are public.** Rooms use tldraw's demo sync server: anyone with the room ID can join, and boards are cleared after about a day. Do not put private data on them.
- **The API is open.** There is no login or rate limit, so anyone who can reach the backend can spend your model credits. Keep it on a private network.
- **Every generated image carries the default brand.** The files in `backend/app/imagegen/context/static/` (Higgsfield AI logos and a company description, used for the hackathon demo) go into each image request. Replace them to use your own brand.
- PDF files can be uploaded, but image generation ignores them. Uploaded files are not part of the chat agent's prompt either.
- Uploads and generated images stay on the local disk and are never cleaned up. They are keyed by page ID, so pages with the same ID in different rooms share files.
- The Anthropic API client exists in the code, but no model in the list uses it.
- There is no deployment setup here. The `prod` branch has Docker and AWS CDK files written for the old folder layout.

## Template and own work

| From the tldraw agent starter kit | Written for this project |
|---|---|
| Agent loop, managers and modes | Python backend that replaces the starter kit's Cloudflare Worker |
| Canvas actions and prompt parts, except `generateImage` | `generateImage` action and the whole image and deck pipeline |
| Shape formats, chat history UI, icons | Context sidebar and reference file storage |
| Text of the system prompt and the streaming method, ported to Python | Voice personas, Auto-Suggest, shared rooms, styling changes |

## Team

A team project from the HackNU 2026 hackathon.

## Licence

The team has not chosen a licence for its own code. The starter kit code is MIT, © 2024 tldraw Inc. ([notice](web/LICENSE.md)); the `tldraw` packages have [their own licence](https://github.com/tldraw/tldraw/blob/main/LICENSE.md), which needs a licence key for production use. Higgsfield names and logos belong to their owner.
