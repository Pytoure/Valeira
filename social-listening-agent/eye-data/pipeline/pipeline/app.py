"""FastAPI application — Eye Data Pipeline service."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from pipeline.routes.chat import router as chat_router
from pipeline.routes.health import router as health_router
from pipeline.routes.run import router as run_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: verify config loads
    from pipeline.config import settings  # noqa: F401

    yield
    # Shutdown: nothing to clean up yet


app = FastAPI(
    title="Eye Data Pipeline",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health_router)
app.include_router(chat_router)
app.include_router(run_router)
