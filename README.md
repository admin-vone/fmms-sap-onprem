# FMMS — Factory Maintenance Management System

A CMMS (Computerized Maintenance Management System) for Tee Yih Jia Food Manufacturing: assets, maintenance schedules, tickets/work orders, spare-parts inventory, stock transactions, safety inspections, employees, and shift management. Deployed **on-premises** at the client site via Docker; currently being integrated with the client's on-prem **SAP S/4HANA 2020** (parts inventory + goods issue/receipt).

## Stack

- **Frontend:** Next.js 15 (App Router) · React 19 · TypeScript · Tailwind 3.4 · Radix/shadcn · Zustand + TanStack Query
- **Backend:** Next.js API routes (parts/stock hit MongoDB directly) + Express 4 (`server/`, port 5001) for other modules
- **Data:** MongoDB 6 (database `cmms`) · MinIO for media (S3-compatible, replaces Cloudinary on-prem)
- **Auth:** JWT with department-scoped RBAC (`super_admin` / `department_admin` / `normal_user`)

## Run

```bash
# Local dev (two processes + Mongo running)
npm install && npm run dev                 # frontend :3000
cd server && npm install && npm run dev    # backend :5001

# Full on-prem stack (Mongo + MinIO + backend + frontend)
docker-compose up --build -d               # see README.docker.md for the real runbook
```

Environment: copy `env.example`, set `MONGODB_URI`, `JWT_SECRET` (≥32 chars), `SERVER_BASE_URL`, `NEXT_PUBLIC_SERVER_URL` (baked at image build time — LAN/IP changes require a rebuild).

## Documentation map

| File | What it is |
|---|---|
| `PLAYBOOK.md` | **Read first.** Binding working method for AI/engineer sessions |
| `AUDIT_FINDINGS.md` | Known issues from the full code audit, with exact fixes |
| `README.docker.md` | On-prem Docker deployment runbook (the source of truth for deploy) |
| `PROJECT_ANALYSIS.md` | Stack/structure map |
| `docs/client/` | Client-facing deliverables (TYJ) — do not edit casually, do not add SAP technicals |
| `server/README.md` | Express backend module docs |
