"""Snapshot diffing service for comparing any two record versions."""

from typing import Any
from app.security import TABLE_REGISTRY


def compute_snapshot_diff(
    table_name: str,
    old_snapshot: dict[str, Any] | None,
    new_snapshot: dict[str, Any] | None,
) -> tuple[list[dict[str, Any]], dict[str, int]]:
    """Compute field-level differences between two JSON record snapshots."""
    old_data = old_snapshot or {}
    new_data = new_snapshot or {}

    columns = TABLE_REGISTRY.get(table_name, {}).get("columns", [])
    ordered_keys = [col["key"] for col in columns]
    label_map = {col["key"]: col["label"] for col in columns}

    # Include any extra keys deterministically after declared columns
    all_keys = list(ordered_keys)
    for k in sorted(set(old_data.keys()) | set(new_data.keys())):
        if k not in all_keys:
            all_keys.append(k)

    diffs: list[dict[str, Any]] = []
    summary = {"added": 0, "modified": 0, "deleted": 0, "unchanged": 0}

    for key in all_keys:
        in_old = key in old_data and old_data[key] is not None
        in_new = key in new_data and new_data[key] is not None
        old_val = old_data.get(key)
        new_val = new_data.get(key)

        if not in_old and in_new:
            status = "added"
        elif in_old and not in_new:
            status = "deleted"
        elif old_val != new_val:
            status = "modified"
        else:
            status = "unchanged"

        summary[status] += 1
        diffs.append(
            {
                "field": key,
                "label": label_map.get(key, key.replace("_", " ").title()),
                "status": status,
                "old_value": old_val,
                "new_value": new_val,
            }
        )

    return diffs, summary
