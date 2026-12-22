# German Academy

**Backend API for a German-language video course platform.** Built as a freelance client project, it handles the path from browsing a course and paying for it to watching lessons and tracking progress.

This repository contains the Node.js API. The React frontend is maintained separately.

## What the platform does

- **Students** can browse courses, apply coupons at checkout, watch lessons after enrollment, mark lessons complete, and resume where they left off.
- **Admins** can manage courses, lessons, coupons, and user roles through role-restricted API endpoints.

## How it works

| Area | Implementation |
| --- | --- |
| Checkout and enrollment | The API starts a Paymob checkout. A verified, successful Paymob webhook triggers enrollment rather than relying on the browser's checkout redirect. |
| Lesson playback | The student API checks enrollment before returning course lessons and uses time-limited Bunny Stream playback URLs. |
| Course browsing | The course catalog paginates results and selects only the fields needed for listings. An in-memory LRU cache can be backed by Upstash Redis. |
| Accounts and media | JWT authentication and role checks control account and admin actions. Cloudinary stores course images, and Resend sends password-reset and purchase-confirmation emails. |

**Stack:** Node.js, Express, MongoDB, Mongoose, Upstash Redis, Paymob, Bunny Stream, Cloudinary, and Resend.

## Repository map

- [`src/server.js`](src/server.js): Express entry point and route registration
- [`src/routes/`](src/routes/): API endpoints for courses, lessons, checkout, student accounts, and admin actions
- [`src/controllers/`](src/controllers/): Course, enrollment, and progress logic
- [`src/models/`](src/models/): MongoDB models
- [`src/middleware/`](src/middleware/): Authentication, role checks, and upload handling
- [`src/utils/`](src/utils/): Paymob, Bunny Stream, and cache integrations

## Run the API locally

From the repository root, with Node.js 22 or later, npm, and a MongoDB instance available:

```bash
npm ci
```

Create a local `.env` file with `MONGO_URI`, `JWT_SECRET`, and `RESEND_API_KEY`. The API initializes its email client on startup. Set `PORT` if you want to use a port other than `5000`. Use development credentials and keep `.env` out of version control.

```bash
node --env-file=.env src/server.js
```

Open `http://localhost:5000/` to check that the server is responding. To exercise checkout, video, or image uploads, configure Paymob, Bunny Stream, or Cloudinary in your development environment. Upstash Redis is optional.
