# Real-Time Healthcare Resource Coordination Platform

Monorepo scaffold for a city-wide healthcare coordination system.

## Structure

- `hospital/` - user-facing request frontend placeholder
- `backend/server/` - Express API with allocation engine and realtime events
- `backend/database/schema.sql` - Supabase PostgreSQL schema
- `backend/dashboards/admin_dashboard/` - admin command center
- `backend/dashboards/hospital_dashboard/` - hospital operations dashboard

## Quick Start

1. Configure database
   - Run `backend/database/schema.sql` in Supabase SQL editor.
   - Run `backend/database/hospital_dashboard_migration.sql` in Supabase SQL editor.
   - Optional demo data: run `backend/database/demo_seed_hospital.sql`.
2. Start backend
   - `cd backend/server`
   - `npm install`
   - `cp .env.example .env`
   - fill env values
   - `npm run dev`
3. Start dashboards
   - Admin: `cd backend/dashboards/admin_dashboard && npm install && npm run dev`
   - Hospital: `cd backend/dashboards/hospital_dashboard && npm install && npm run dev`

## Deployment Model

- Backend API: separate deployment URL
- Admin dashboard: separate deployment URL
- Hospital dashboard: separate deployment URL
- User frontend: separate deployment URL

## Notes

- The backend uses service-role Supabase key and should never be exposed to browsers.
- Dashboards use `POST /api/auth/login` for login.
- 30-second reject window is implemented server-side using timers.

## Demo Hospital Login

- Email: `hospital.demo@cityhealth.local`
- Password: `Hospital@12345`
