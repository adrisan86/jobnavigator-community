"""Short-lived dashboard cookies without exposing the install key."""

import hashlib
import hmac
import os
import secrets
import time

MAX_AGE = 12 * 60 * 60


def secure_cookies():
    return os.environ.get("JN_SECURE_COOKIES") == "1"


def allow_setup():
    return os.environ.get("JN_ALLOW_UNCONFIGURED_AUTH") == "1"


def _signature(key, issued, nonce):
    message = f"jobnavigator-install-session:v1:{issued}:{nonce}".encode()
    return hmac.new(key.encode(), message, hashlib.sha256).hexdigest()


def issue(key):
    issued = str(int(time.time()))
    nonce = secrets.token_hex(16)
    return f"v1.{issued}.{nonce}.{_signature(key, issued, nonce)}"


def matches(key, token):
    if not key or not token or len(token) > 160:
        return False
    try:
        version, issued, nonce, signature = token.split(".")
        age = time.time() - int(issued)
    except ValueError:
        return False
    if version != "v1" or not 0 <= age < MAX_AGE or not signature.isascii():
        return False
    return hmac.compare_digest(_signature(key, issued, nonce), signature)
