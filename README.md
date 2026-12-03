# Hublio — Phase 3 MVP

Learner wellbeing check-in, teacher alerts, case management, and school administration. **Powered by Mivali.**

**Repository:** https://github.com/ThabisoEugeneMaboe/hublio-mivali  
**Live app:** https://hublio-mivali.onrender.com/login.html  
**Developer handoff:** see [HANDOFF.md](HANDOFF.md)

## Run locally

```bat
cd C:\Projects\Hublio
node api/server.js
```

Open **http://localhost:3000/login.html**

### Demo accounts

| Role | Sign-in | Secret |
|------|---------|--------|
| Learner | code `024` (also `031`, `018`) | PIN `1234` |
| Teacher | `kholofelo@school.local` | `demo` |
| School admin | `admin@demo.school` | `demo` |
| Parent (MY-EDU) | `parent@school.local` | `demo` |
| Aftercare tutor (MY-EDU) | `tutor@school.local` | `demo` |

## What this MVP covers

- Role-based sign-in (learner / teacher / school admin)
- Learner **I'm Okay** / **I'm Not Okay** check-in, concern categories, optional 280-character message
- Teacher alerts, acknowledgement, follow-up notes, case status, basic escalation
- School admin: school config, teachers, learners, classes/grades
- Dashboard, basic reporting, audit trail
- Session cookies, hashed passwords/PINs, staff-only learner records

MY-EDU sits beside the wellness check-in. Learners in the signed-in class can replay the teacher's maths explanation. The linked parent can share that lesson with aftercare and withdraw it later. Tutors only see a shared lesson. Wellness alerts stay with teachers and school admin.

Not in this MVP: AI counselling, advanced analytics, SMS gateways.

## Documentation

| Document | Use |
|----------|-----|
| [docs/DOCUMENTATION-SPEC.md](docs/DOCUMENTATION-SPEC.md) | Phase 3 product and technical specification |
| [docs/DEMO-PRESENTATION-SPEC.md](docs/DEMO-PRESENTATION-SPEC.md) | Slide outline, talk track, and live demo script |

## API

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/api/auth/login` | Sign in |
| POST | `/api/auth/logout` | Sign out |
| GET | `/api/auth/me` | Current user |
| GET | `/api/dashboard` | Role-scoped dashboard |
| POST | `/api/checkin` | Learner check-in |
| PUT | `/api/alerts/:id` | Acknowledge / update alert |
| POST | `/api/cases/:id/followups` | Follow-up + status / escalation |
| POST | `/api/teachers` | Admin: add teacher |
| POST | `/api/learners` | Admin/teacher: add learner |
| POST | `/api/classes` | Admin: add class |
| PUT | `/api/school` | Admin: school configuration |

Production SQL target: [`database/schema.sql`](database/schema.sql). Demo data: [`api/data.json`](api/data.json).
