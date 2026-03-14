# User Frontend Placeholder

This folder is reserved for the existing user-facing frontend where patients submit emergency requests.

Required API integrations from this backend:

- `POST /api/auth/otp/request`
- `POST /api/auth/otp/verify`
- `POST /api/emergency`

Request creation requires a verified `otpSessionToken`.
