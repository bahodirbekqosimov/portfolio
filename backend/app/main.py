from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from urllib.parse import urlsplit

from fastapi import APIRouter, FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, RedirectResponse
from starlette.middleware.gzip import GZipMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy.exc import IntegrityError

from app.api.v1 import admin, auth, blog, comments, home, notifications, profile, users
from app.core.config import settings
from app.core.database import engine


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    yield
    await engine.dispose()


app = FastAPI(title="Portfolio API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


SITE_HOST = urlsplit(settings.site_url).hostname or ""


class ApiGZipMiddleware:
    """API javoblari (JSON) gzip bilan siqiladi: masalan emojilar ro'yxati 170 KB -> ~20 KB.
    Media (rasm, video) siqilmaydi: ular allaqachon siqilgan, qayta siqish faqat CPU sarflaydi."""

    def __init__(self, app):
        self.app = app
        self.gzip = GZipMiddleware(app, minimum_size=1024)

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and scope["path"].startswith("/api/"):
            await self.gzip(scope, receive, send)
        else:
            await self.app(scope, receive, send)


app.add_middleware(ApiGZipMiddleware)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    """Har bir javobga xavfsizlik sarlavhalari. www.bahodirbek.uz -> bahodirbek.uz (sayt bitta manzilda).
    Yuklangan fayllar faqat o'z turida ochiladi (nosniff); blogdagi oddiy fayllar (posts/files/) sahifa
    sifatida emas, yuklab olish sifatida beriladi."""
    host = (request.headers.get("host") or "").split(":")[0].lower()
    if SITE_HOST and host == f"www.{SITE_HOST}":
        query = f"?{request.url.query}" if request.url.query else ""
        return RedirectResponse(f"https://{SITE_HOST}{request.url.path}{query}", status_code=301)

    response = await call_next(request)
    headers = response.headers
    headers.setdefault("X-Content-Type-Options", "nosniff")
    headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    headers.setdefault("X-Frame-Options", "DENY")
    if request.url.scheme == "https":
        headers.setdefault("Strict-Transport-Security", "max-age=63072000; includeSubDomains")
    path = request.url.path
    if path.startswith("/api/"):
        # JSON hech qachon sahifa sifatida ishlamasin
        headers.setdefault("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
    elif path.startswith("/media/posts/files/"):
        headers["Content-Disposition"] = "attachment"
        headers["Content-Security-Policy"] = "sandbox"
    return response


@app.exception_handler(IntegrityError)
async def integrity_error_handler(_: Request, __: IntegrityError) -> JSONResponse:
    return JSONResponse(
        status_code=status.HTTP_409_CONFLICT,
        content={"detail": "This record already exists or is linked to another record."},
    )


api_v1 = APIRouter(prefix="/api/v1")
for module in (auth, users, home, blog, comments, notifications, admin):
    api_v1.include_router(module.router)
api_v1.include_router(profile.public_router)
api_v1.include_router(profile.admin_router)
app.include_router(api_v1)

settings.media_dir.mkdir(parents=True, exist_ok=True)
app.mount("/media", StaticFiles(directory=settings.media_dir), name="media")


@app.get("/health", tags=["system"])
async def health() -> dict[str, str]:
    return {"status": "ok"}
