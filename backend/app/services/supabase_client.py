from typing import Optional
import httpx
from app.core.config import get_settings

settings = get_settings()


def _get_secret_key() -> str:
    return settings.SUPABASE_SECRET_KEY or settings.SUPABASE_SERVICE_ROLE_KEY


def is_supabase_storage_enabled() -> bool:
    return bool(settings.SUPABASE_URL and _get_secret_key())


async def upload_to_supabase_storage(
    object_path: str,
    content: bytes,
    content_type: str,
) -> Optional[str]:
    """
    Upload incident evidence to Supabase Storage when SUPABASE_SECRET_KEY or SUPABASE_SERVICE_ROLE_KEY is configured.
    Returns the public object URL on success, or None if unconfigured/unavailable.
    """
    secret_key = _get_secret_key()
    if not settings.SUPABASE_URL or not secret_key:
        return None

    bucket = settings.SUPABASE_STORAGE_BUCKET
    upload_url = f"{settings.SUPABASE_URL.rstrip('/')}/storage/v1/object/{bucket}/{object_path}"
    headers = {
        "Authorization": f"Bearer {secret_key}",
        "apikey": secret_key,
        "Content-Type": content_type,
        "x-upsert": "true",
    }
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(upload_url, content=content, headers=headers)
            if resp.status_code in (200, 201):
                return f"{settings.SUPABASE_URL.rstrip('/')}/storage/v1/object/public/{bucket}/{object_path}"
    except Exception:
        return None
    return None
