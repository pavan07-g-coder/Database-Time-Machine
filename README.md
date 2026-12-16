# DB TIME MACHINE — Database Versioning, Auditing & Recovery Platform

> **Travel Through Your Data's History.**

A full-stack CSE database versioning, audit-ledger, version-comparison, and safe point-in-time recovery platform built with **FastAPI**, **SQLAlchemy**, **Pydantic**, **React**, **TypeScript**, **Tailwind CSS**, **Framer Motion**, and **Recharts**.

## Key Capabilities

- **Immutable Record Versioning**: Every create, update, soft delete, and restore appends a new `RecordVersion` snapshot without erasing prior history.
- **Field-Level Diff Comparison**: Compare any two historical versions of a record side-by-side (`ADDED`, `MODIFIED`, `DELETED`, `UNCHANGED`).
- **Transactional Safe Restore Protocol**:
  1. Select historical snapshot from interactive timeline
  2. Preview diff & run pre-flight safety checks (RBAC permission, record existence, version ownership, schema validation, business-rule lock check)
  3. Provide mandatory audit reason
  4. Confirm & execute inside an atomic SQLAlchemy transaction with optimistic concurrency verification (`expected_current_version`)
  5. Append a new `restored` version and an immutable `AuditLog` entry
- **Recovery Center & Soft Delete**: Safely soft-delete and recover records with multi-facet filtering.
- **Role-Based Access Control (RBAC)**: `admin`, `restorer`, `auditor`, and `viewer` roles enforced on the backend API.
- **Live SQL Analytics & Global Search**: Real database aggregations and instant keyboard-navigable (`Ctrl+K`) search across IDs, tables, operators, and change descriptions.

## Demo Login Accounts

| Role | Email | Password | Permissions |
| --- | --- | --- | --- |
| Admin | `admin@dbtimemachine.dev` | `Admin@123` | Create, Edit, Soft Delete, Restore, Lock/Unlock |
| Restorer | `restorer@dbtimemachine.dev` | `Restore@123` | Create, Edit, Soft Delete, Restore |
| Auditor | `auditor@dbtimemachine.dev` | `Audit@123` | Read, Compare, View Audit Logs (Restore Blocked) |
| Viewer | `viewer@dbtimemachine.dev` | `View@123` | Read-Only Explorer |

## Running Locally

### Backend (FastAPI + SQLite Demo DB)

```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### Frontend (React + Vite)

```bash
cd frontend
npm install
npm run dev
```
