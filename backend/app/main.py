from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .routers import auth, config, groups, health, receipts, sync

app = FastAPI(title="FinWise API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origin_list,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
for module in (auth, config, sync, groups, receipts):
    app.include_router(module.router, prefix="/api/v1")
