"""Private board metadata stored in the account's existing Persona row.

Legacy dashboards can read the original key; only the board endpoint changes it.
The key is never part of a candidate's AI prompt.
"""

BOARD_KEY = "kanvas_application_board_v1"
REVISION_KEY = "_revision"


def board_state(preferences):
    """Treat the old revisionless format as revision zero; don't rewrite on GET."""
    raw = preferences.get(BOARD_KEY) if isinstance(preferences, dict) else None
    state = raw.copy() if isinstance(raw, dict) else {}
    revision = state.pop(REVISION_KEY, 0)
    return state, revision if type(revision) is int and revision >= 0 else 0


def persona_prompt_preferences(preferences):
    if not isinstance(preferences, dict):
        return {}
    return {key: value for key, value in preferences.items() if key != BOARD_KEY}
