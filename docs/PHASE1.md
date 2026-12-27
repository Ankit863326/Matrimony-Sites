# Phase 1 brief

Build **Lovely Friendship Club**, a production-ready adult friendship and social networking membership platform.

Required stack: React, Vite, TypeScript, Tailwind CSS and Shadcn UI; Node.js, Express, MongoDB Atlas/Mongoose, JWT refresh tokens/bcrypt/OTP, Socket.IO and Cloudinary. The repository must have `frontend/`, `backend/`, `admin/`, `docs/`, `.github/workflows/`, Docker composition, environment templates and clean architecture.

Required data models: Users, Admins, Profiles, Memberships, MembershipPlans, PaymentRequests (reference ID, user, plan, amount, status, WhatsApp/Telegram channel, UTR, proof, expiry and review fields), Payments, Refunds, FriendshipRequests, Conversations, Messages, Notifications, Categories, Banners, SupportTickets, Reports, WebsiteSettings/payment settings and AuditLogs. Use indexes, validation and pagination.

Phase 1 includes secure adult-only registration, OTP, login, password reset, role protection, secure refresh cookies, rate limits, Helmet/CORS, sanitisation and CSRF/XSS/NoSQL-injection protections. It includes premium responsive Hindi/English customer public pages and customer functions: profile/photo/privacy/preferences, discovery filters, friendship requests, notifications, support, reporting/blocking, account deletion and membership status. Chat, payments and admin UI are reserved for Phase 2, with no dead customer-facing buttons.

Fixed safety rules: 18+ only, genuine/consenting profiles, fictional data clearly labelled for development; no government endorsements, financial promises or payment gateway; never expose secrets/admin passwords. Use placeholders/local mocks if external credentials are absent, and disable mock OTP in production.
