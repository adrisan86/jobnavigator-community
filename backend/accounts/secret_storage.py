"""Encrypt credentials in PostgreSQL with a separately mounted key."""

import os
from functools import lru_cache
from pathlib import Path

from cryptography.fernet import Fernet, InvalidToken

PROTECTED = frozenset({"openrouter_api_key", "dashboard_api_key"})
PREFIX = "jn:fernet:v1:"


@lru_cache(maxsize=1)
def _cipher():
    path = os.environ.get("JN_SETTINGS_KEY_FILE")
    if not path:
        return None
    try:
        return Fernet(Path(path).read_bytes().strip())
    except (OSError, ValueError):
        raise RuntimeError("The JobNavigator settings encryption key is unavailable or invalid") from None


def encode(key, value):
    if key not in PROTECTED or not value:
        return value
    cipher = _cipher()
    if cipher is None:
        return value
    return PREFIX + cipher.encrypt(f"{key}\n{value}".encode()).decode("ascii")


def decode(key, value):
    if key not in PROTECTED or not value or not value.startswith(PREFIX):
        return value
    cipher = _cipher()
    if cipher is None:
        raise RuntimeError("The JobNavigator settings encryption key is unavailable")
    try:
        stored_key, stored_value = cipher.decrypt(value[len(PREFIX):].encode()).decode().split("\n", 1)
    except (InvalidToken, ValueError):
        raise RuntimeError("A protected JobNavigator setting could not be decrypted") from None
    if stored_key != key:
        raise RuntimeError("A protected JobNavigator setting has an invalid type")
    return stored_value


def migrate(db):
    from backend.models.db import Setting

    cipher = _cipher()
    if cipher is None:
        return
    rows = db.query(Setting).filter(Setting.key.in_(PROTECTED)).with_for_update().all()
    for row in rows:
        if row.value.startswith(PREFIX):
            decode(row.key, row.value)
        else:
            row.value = encode(row.key, row.value)
    db.commit()
