"""Authentication, password hashing, RBAC, and table schema allowlists."""

from datetime import datetime, timedelta, timezone
from typing import Any
import bcrypt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import (
    DemoDepartment,
    DemoEmployee,
    DemoOrder,
    DemoProduct,
    DemoStudent,
    User,
)

settings = get_settings()
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)

ROLE_PERMISSIONS: dict[str, set[str]] = {
    "admin": {"view", "create", "edit", "delete", "restore", "audit_view", "manage_locks"},
    "restorer": {"view", "create", "edit", "delete", "restore", "audit_view"},
    "auditor": {"view", "audit_view"},
    "viewer": {"view"},
}

TABLE_REGISTRY: dict[str, dict[str, Any]] = {
    "Students": {
        "model": DemoStudent,
        "pk": "student_id",
        "display_field": "name",
        "description": "Academic student marks, attendance, and enrollment records",
        "columns": [
            {"key": "student_id", "label": "Student ID", "type": "string", "readonly": True},
            {"key": "name", "label": "Name", "type": "string", "required": True},
            {"key": "roll_number", "label": "Roll Number", "type": "string", "required": True},
            {"key": "subject", "label": "Subject", "type": "string", "required": True},
            {"key": "marks", "label": "Marks", "type": "integer", "min": 0, "max": 100, "required": True},
            {"key": "attendance_pct", "label": "Attendance %", "type": "integer", "min": 0, "max": 100, "required": True},
            {"key": "semester", "label": "Semester", "type": "string", "required": True},
            {"key": "status", "label": "Status", "type": "string", "required": True},
        ],
    },
    "Employees": {
        "model": DemoEmployee,
        "pk": "employee_id",
        "display_field": "name",
        "description": "Engineering & operations staff directory and compensation",
        "columns": [
            {"key": "employee_id", "label": "Employee ID", "type": "string", "readonly": True},
            {"key": "name", "label": "Name", "type": "string", "required": True},
            {"key": "department", "label": "Department", "type": "string", "required": True},
            {"key": "role_title", "label": "Role Title", "type": "string", "required": True},
            {"key": "salary_usd", "label": "Salary (USD)", "type": "integer", "min": 10000, "max": 1000000, "required": True},
            {"key": "performance_rating", "label": "Rating", "type": "string", "required": True},
            {"key": "status", "label": "Status", "type": "string", "required": True},
        ],
    },
    "Products": {
        "model": DemoProduct,
        "pk": "product_id",
        "display_field": "name",
        "description": "Hardware & software SKU inventory and pricing catalog",
        "columns": [
            {"key": "product_id", "label": "Product ID", "type": "string", "readonly": True},
            {"key": "sku", "label": "SKU", "type": "string", "required": True},
            {"key": "name", "label": "Product Name", "type": "string", "required": True},
            {"key": "category", "label": "Category", "type": "string", "required": True},
            {"key": "unit_price", "label": "Unit Price ($)", "type": "integer", "min": 1, "max": 500000, "required": True},
            {"key": "stock_qty", "label": "Stock Qty", "type": "integer", "min": 0, "max": 100000, "required": True},
            {"key": "warehouse", "label": "Warehouse", "type": "string", "required": True},
        ],
    },
    "Orders": {
        "model": DemoOrder,
        "pk": "order_id",
        "display_field": "customer_name",
        "description": "Customer fulfillment orders, quantities, and dispatch status",
        "columns": [
            {"key": "order_id", "label": "Order ID", "type": "string", "readonly": True},
            {"key": "customer_name", "label": "Customer", "type": "string", "required": True},
            {"key": "product_sku", "label": "Product SKU", "type": "string", "required": True},
            {"key": "quantity", "label": "Quantity", "type": "integer", "min": 1, "max": 10000, "required": True},
            {"key": "total_amount", "label": "Total ($)", "type": "integer", "min": 1, "max": 10000000, "required": True},
            {"key": "order_status", "label": "Order Status", "type": "string", "required": True},
            {"key": "priority", "label": "Priority", "type": "string", "required": True},
        ],
    },
    "Departments": {
        "model": DemoDepartment,
        "pk": "department_id",
        "display_field": "name",
        "description": "Organizational units, budgets, and facility allocations",
        "columns": [
            {"key": "department_id", "label": "Department ID", "type": "string", "readonly": True},
            {"key": "name", "label": "Department Name", "type": "string", "required": True},
            {"key": "head_name", "label": "Department Head", "type": "string", "required": True},
            {"key": "annual_budget", "label": "Annual Budget ($)", "type": "integer", "min": 1000, "max": 100000000, "required": True},
            {"key": "headcount", "label": "Headcount", "type": "integer", "min": 1, "max": 5000, "required": True},
            {"key": "building", "label": "Building", "type": "string", "required": True},
        ],
    },
}


def hash_password(password: str) -> str:
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8"), hashed_password.encode("utf-8"))
    except ValueError:
        return False


def create_access_token(subject: str, role: str) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_expire_minutes)
    payload = {"sub": subject, "role": role, "exp": expire}
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def has_permission(user: User, permission: str) -> bool:
    return permission in ROLE_PERMISSIONS.get(user.role, set())


def validate_table_name(table_name: str) -> dict[str, Any]:
    """Validate against strict allowlist to prevent arbitrary table access or SQL injection."""
    if table_name not in TABLE_REGISTRY:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Table '{table_name}' is not in the tracked allowlist.",
        )
    return TABLE_REGISTRY[table_name]


def sanitize_and_validate_record_data(table_name: str, data: dict[str, Any], require_all: bool = True) -> dict[str, Any]:
    """Validate incoming fields strictly against the table schema allowlist."""
    meta = validate_table_name(table_name)
    col_map = {col["key"]: col for col in meta["columns"]}
    pk_field = meta["pk"]

    unknown_keys = [k for k in data.keys() if k not in col_map]
    if unknown_keys:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Unsupported fields for {table_name}: {', '.join(unknown_keys)}",
        )

    cleaned: dict[str, Any] = {}
    for key, col in col_map.items():
        if key not in data:
            if require_all and col.get("required"):
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Field '{col['label']}' ({key}) is required.",
                )
            continue

        val = data[key]
        if col["type"] == "integer":
            if isinstance(val, bool) or not isinstance(val, (int, float)) and not (
                isinstance(val, str) and val.strip().lstrip("-").isdigit()
            ):
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Field '{col['label']}' must be an integer.",
                )
            int_val = int(val)
            if "min" in col and int_val < col["min"]:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Field '{col['label']}' must be >= {col['min']}.",
                )
            if "max" in col and int_val > col["max"]:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Field '{col['label']}' must be <= {col['max']}.",
                )
            cleaned[key] = int_val
        else:
            str_val = str(val).strip()
            if col.get("required") and not str_val:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Field '{col['label']}' cannot be empty.",
                )
            if len(str_val) > 160:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Field '{col['label']}' exceeds maximum length (160).",
                )
            cleaned[key] = str_val

    if pk_field in cleaned and not cleaned[pk_field]:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Primary identifier '{pk_field}' cannot be empty.",
        )

    return cleaned


def get_current_user(
    token: str | None = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Resolve authenticated user from Bearer JWT."""
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please sign in with a platform account.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        payload = jwt.decode(token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
        email: str | None = payload.get("sub")
        if not email:
            raise ValueError("Missing subject")
    except (JWTError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = db.query(User).filter(User.email == email).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account not found.",
        )
    return user


def get_optional_user(
    token: str | None = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User | None:
    """Resolve user if token is provided; used only on read-only demo endpoints if unauthenticated."""
    if not token:
        return None
    try:
        payload = jwt.decode(token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
        email: str | None = payload.get("sub")
        if not email:
            return None
        return db.query(User).filter(User.email == email).first()
    except JWTError:
        return None
