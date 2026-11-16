"""Lenient coercion for list-of-string fields in LLM-produced JSON.

Smaller/free-tier models frequently return a single newline- or bullet-joined string where the
schema calls for a list (e.g. `"details": "Coursework: X\\nGPA: 3.8"` instead of
`["Coursework: X", "GPA: 3.8"]`). Rather than relying on the model to always get this right (and
burning a retry-with-correction round trip every time it doesn't), these Annotated types coerce
the common shapes deterministically before pydantic validates the rest of the object.
"""

from typing import Annotated

from pydantic import BeforeValidator

_BULLET_PREFIXES = " -*•\t"


def _coerce_str_list(value: object) -> object:
    if value is None:
        return []
    if isinstance(value, str):
        lines = [line.strip(_BULLET_PREFIXES).strip() for line in value.splitlines()]
        lines = [line for line in lines if line]
        if lines:
            return lines
        return [value.strip()] if value.strip() else []
    if isinstance(value, list):
        # Some models nest single strings in odd wrappers; flatten one level defensively.
        return [v for item in value for v in (_coerce_str_list(item) if isinstance(item, str) else [item])]
    return value


def _coerce_str_list_dict(value: object) -> object:
    if not isinstance(value, dict):
        return {}
    return {str(k): _coerce_str_list(v) for k, v in value.items()}


StrList = Annotated[list[str], BeforeValidator(_coerce_str_list)]
StrListDict = Annotated[dict[str, list[str]], BeforeValidator(_coerce_str_list_dict)]
