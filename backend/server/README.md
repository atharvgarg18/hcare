# Healthcare Coordination Backend

Express.js API for real-time healthcare resource coordination.

## Features

- OTP-based public request verification
- Hospital/admin role-based authentication with JWT
- Real-time emergency request routing with Socket.IO
- Automatic allocation engine with 30-second hospital rejection window
- Supabase PostgreSQL integration

## Run

1. Install dependencies
   - `npm install`
2. Copy env template
   - `cp .env.example .env`
3. Fill Supabase credentials in `.env`
4. Start dev server
   - `npm run dev`

## API Base

- `GET /api/health`
- `POST /api/auth/login`
- `POST /api/auth/otp/request`
- `POST /api/auth/otp/verify`
- `POST /api/emergency`
- `GET /api/emergency/queue`
- `POST /api/emergency/:requestId/decision`
- `GET /api/analytics/admin`
- `GET /api/analytics/hospital`
- `GET /api/hospital-dashboard/overview`
- `GET/PUT /api/hospital-dashboard/resources`
- `GET/POST /api/hospital-dashboard/patients`
- `PATCH /api/hospital-dashboard/patients/:patientId/assign-bed`
- `PATCH /api/hospital-dashboard/patients/:patientId/discharge`
- `GET /api/hospital-dashboard/staff`
- `POST /api/hospital-dashboard/staff/doctors`
- `PATCH /api/hospital-dashboard/staff/doctors/:doctorId/availability`
- `POST /api/hospital-dashboard/staff/nurses`
- `POST /api/hospital-dashboard/staff/schedules`
- `GET/PUT /api/hospital-dashboard/equipment`
- `GET/POST /api/hospital-dashboard/ambulances`
- `PATCH /api/hospital-dashboard/ambulances/:ambulanceId`

## DB Setup For HMS Modules

- Run `backend/database/schema.sql` first.
- Then run `backend/database/hospital_dashboard_migration.sql` for patients, nurses, schedules, and equipment tables.
