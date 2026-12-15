# Relique — Project Documentation

> **Current portfolio flow** — Winning bids create a pending invoice. Confirmed payment completes the order and auction. Unsold auctions create no order. Legacy fulfillment and dispute references below describe the original prototype only.

> **Single source of truth** for the Relique MERN auction house platform.  
> Last updated: 2026-08-29 · MVP: 28/28 features complete

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Problem Statement](#2-problem-statement)
3. [Product Vision](#3-product-vision)
4. [Target Users](#4-target-users)
5. [User Roles and Permissions](#5-user-roles-and-permissions)
6. [Complete Feature List](#6-complete-feature-list)
7. [MVP vs Advanced vs Future Features](#7-mvp-vs-advanced-vs-future-features)
8. [Complete User Workflows](#8-complete-user-workflows)
9. [Business Rules](#9-business-rules)
10. [Auction State Machine](#10-auction-state-machine)
11. [Frontend Pages and Navigation](#11-frontend-pages-and-navigation)
12. [Frontend Architecture](#12-frontend-architecture)
13. [Backend Architecture](#13-backend-architecture)
14. [Complete Folder Structure](#14-complete-folder-structure)
15. [MongoDB Collections](#15-mongodb-collections)
16. [Database Relationships](#16-database-relationships)
17. [Database Indexes](#17-database-indexes)
18. [REST API Documentation](#18-rest-api-documentation)
19. [Socket.IO Events](#19-socketio-events)
20. [Real-Time Auction Architecture](#20-real-time-auction-architecture)
21. [Authentication and Authorization](#21-authentication-and-authorization)
22. [Security Architecture](#22-security-architecture)
23. [Valuation Algorithm](#23-valuation-algorithm)
24. [Provenance Architecture](#24-provenance-architecture)
25. [Payment Workflow](#25-payment-workflow)
26. [Notification Workflow](#26-notification-workflow)
27. [Admin Workflow](#27-admin-workflow)
28. [External Services](#28-external-services)
29. [Environment Variables](#29-environment-variables)
30. [Local Installation](#30-local-installation)
31. [How to Run the Project](#31-how-to-run-the-project)
32. [Seed Data](#32-seed-data)
33. [Demo Accounts/Roles](#33-demo-accountsroles)
34. [Testing Strategy](#34-testing-strategy)
35. [Important Test Cases](#35-important-test-cases)
36. [Deployment](#36-deployment)
37. [Known Limitations](#37-known-limitations)
38. [Future Enhancements](#38-future-enhancements)
39. [Important Architecture Decisions](#39-important-architecture-decisions)
40. [Technical Trade-offs](#40-technical-trade-offs)
41. [Major Challenges](#41-major-challenges)
42. [Interview Explanation](#42-interview-explanation)
43. [Likely Interview Questions and Answers](#43-likely-interview-questions-and-answers)

---

## 1. Project Overview

**Relique** is a full-stack online auction house platform for art and antiques, built as a MERN application with real-time bidding, expert valuation, provenance tracking, and integrated payments.

| Layer | Stack |
|-------|-------|
| **Client** | React 19, Vite 8, Tailwind CSS 4, React Router 7, Socket.IO Client |
| **Server** | Node.js 20, Express 5, Mongoose 9, Socket.IO 4, Stripe, Cloudinary |
| **Database** | MongoDB 7 |
| **DevOps** | Docker Compose, Jest, concurrently |

### Repository Layout

```
Relique/
├── client/          # React SPA (Vite + Tailwind)
├── server/          # Express API + Socket.IO + cron jobs
├── docker-compose.yml
├── package.json     # Root scripts (dev, seed, test)
├── PROJECT_PROGRESS.md
└── PROJECT_DOCUMENTATION.md   # This file
```

**Why MERN + Socket.IO:** MongoDB's flexible document model suits heterogeneous listing metadata (images, provenance events, valuation reports). Express provides a thin REST layer; Socket.IO handles sub-second bid propagation without polling. React delivers a responsive auction room UX.

---

## 2. Problem Statement

Traditional art and antique marketplaces suffer from:

- **Trust deficit** — buyers cannot verify authenticity or ownership history
- **Fragmented workflows** — listing, expert review, auction, payment, and shipping live in separate systems
- **Stale bidding UX** — page-refresh bidding causes missed bids and poor UX during live auctions
- **Opaque pricing** — no structured expert valuation before items go to auction
- **Manual admin overhead** — seller verification, listing approval, and audit trails are ad hoc

Relique unifies these workflows into a single platform with role-based access, real-time auctions, and end-to-end order fulfillment.

---

## 3. Product Vision

Relique aims to become a **trusted digital auction house** where:

1. Sellers submit authenticated items with documented provenance
2. Domain experts provide structured valuations before public listing
3. Buyers participate in transparent, timed live auctions
4. Winners pay securely; sellers ship with tracked fulfillment
5. Admins maintain platform integrity via audit logs and approval gates

**North-star metric:** time from seller submission to completed sale, with trust signals (valuation + provenance) visible at every step.

---

## 4. Target Users

| Persona | Goals | Key Actions |
|---------|-------|-------------|
| **Buyer / Collector** | Discover, bid, win, and receive authenticated items | Browse, watchlist, live bid, pay, confirm delivery |
| **Seller / Consignor** | List items, reach qualified buyers, get paid | Submit listings, manage provenance, ship sold items |
| **Expert / Appraiser** | Review assigned items, submit professional valuations | Review assignments, submit condition/authenticity reports |
| **Platform Admin** | Maintain quality, schedule auctions, verify sellers | Approve listings, assign experts, audit actions |


---

## 5. User Roles and Permissions

Defined in `server/src/utils/constants.js` → `ROLES = ['buyer', 'seller', 'expert', 'admin']`.

| Capability | Buyer | Seller | Expert | Admin |
|------------|:-----:|:------:|:------:|:-----:|
| Browse listings / auctions | ✓ | ✓ | ✓ | ✓ |
| Register / login | ✓ | ✓ | ✓ | ✓ |
| Place bids (REST or Socket) | ✓ | ✓ | ✗ | ✗ |
| Watchlist | ✓ | ✗ | ✗ | ✓ |
| Create / submit listings | ✗ | ✓* | ✗ | ✓ |
| Manage provenance | ✗ | ✓ | ✓ | ✓ |
| Submit valuations | ✗ | ✗ | ✓ | ✓ |
| Pay for orders | ✓ | ✗ | ✗ | ✓ |
| Update shipping | ✗ | ✓ | ✗ | ✓ |
| Admin dashboard | ✗ | ✗ | ✗ | ✓ |
| Approve listings / schedule auctions | ✗ | ✗ | ✗ | ✓ |

\* Sellers must have `sellerVerification.status === 'verified'` (enforced by `requireVerifiedSeller` middleware in `server/src/middleware/rbac.js`).

**Why four roles:** Separates bidding (buyer), consignment (seller), professional review (expert), and governance (admin). Experts cannot bid — avoids conflict of interest. Admins inherit elevated access for operational tasks.

---

## 6. Complete Feature List

### MVP (Implemented — 28 features)

| # | Feature | Primary Files |
|---|---------|---------------|
| 1 | JWT authentication (access + refresh) | `server/src/services/auth.service.js` |
| 2 | Role-based authorization | `server/src/middleware/rbac.js` |
| 3 | Buyer / Seller / Expert / Admin roles | `server/src/models/User.js` |
| 4 | User profiles | `client/src/pages/ProfilePage.jsx` |
| 5 | Artwork & antique listings | `server/src/models/Listing.js` |
| 6 | Image & document uploads (Cloudinary) | `server/src/services/upload.service.js` |
| 7 | Search & filtering | `server/src/controllers/listing.controller.js` |
| 8 | Seller item submission | `client/src/pages/SellerSubmitPage.jsx` |
| 9 | Admin listing approval | `server/src/controllers/admin.controller.js` |
| 10 | Expert valuation | `server/src/controllers/valuation.controller.js` |
| 11 | Provenance timeline | `client/src/components/ProvenanceTimeline.jsx` |
| 12 | Timed auctions | `server/src/models/Auction.js` |
| 13 | Starting price | `Auction.startPrice` |
| 14 | Reserve price | `Auction.reservePrice` |
| 15 | Minimum bid increment | `Auction.minIncrement`, `getMinNextBid()` |
| 16 | Server-side bid validation | `server/src/services/auctionEngine.service.js` |
| 17 | Bid history | `server/src/models/Bid.js` |
| 18 | Real-time bidding (Socket.IO) | `server/src/sockets/auction.socket.js` |
| 19 | Auction countdown | `client/src/components/CountdownTimer.jsx` |
| 20 | Auction closing (cron) | `server/src/jobs/auctionJobs.js` |
| 21 | Winner selection | `auctionEngine.closeAuction()` |
| 22 | Watchlist | `server/src/models/Watchlist.js` |
| 23 | Outbid & auction notifications | `server/src/services/notification.service.js` |
| 24 | Orders & invoices | `server/src/models/Order.js` |
| 25 | Stripe payment integration | `server/src/services/order.service.js` |
| 26 | Shipping / order tracking | `server/src/models/ShippingRecord.js` |
| 27 | Admin dashboard | `client/src/pages/AdminDashboardPage.jsx` |
| 28 | Audit logs | `server/src/middleware/auditLog.js` |

---

## 7. MVP vs Advanced vs Future Features

### MVP — Fully Implemented

All 28 features above are production-ready in the codebase.

### Advanced — Schema Stubs Only (Designed, Not Implemented)

| Feature | Stub Location | Notes |
|---------|---------------|-------|
| Live auction rooms | `Auction.advancedFeatures.liveRoomEnabled` | Video/streaming not built |
| Auctioneer controls | — | No UI or API |
| Artist profiles | `server/src/models/ArtistProfile.js` | Model only |
| Price-history analytics | — | No aggregation pipeline |
| Personalized recommendations | — | No ML/recommendation engine |
| Collection management | — | No user collections model |
| Reviews & ratings | `server/src/models/Review.js` | Model only |
| Saved searches | — | Not implemented |
| Email / SMS notifications | — | In-app only |
| Fraud / anomaly detection | — | Not implemented |
| AI-assisted valuation | — | Manual expert workflow only |
| Similar artwork recommendations | — | Not implemented |

### Future — Not Started

- Blockchain-backed provenance
- Mobile application (React Native / Flutter)
- Video / audio auction streaming
- Sophisticated ML valuation models
- Computer-vision authenticity checks
- Multi-language / multi-currency support
- Virtual exhibitions

---

## 8. Complete User Workflows

### 8.1 Buyer Registration & Bidding

```mermaid
sequenceDiagram
    participant B as Buyer
    participant FE as React Client
    participant API as Express API
    participant WS as Socket.IO
    participant DB as MongoDB

    B->>FE: Register / Login
    FE->>API: POST /auth/register
    API->>DB: Create User
    API-->>FE: accessToken + refreshToken cookie

    B->>FE: Open Auction Room
    FE->>WS: auction:join { auctionId }
    WS->>DB: getAuctionSnapshot
    WS-->>FE: auction:state

    B->>FE: Place bid
    FE->>WS: bid:place { auctionId, amount, requestId }
    WS->>DB: placeBid (conditional auction write)
    WS-->>FE: Acknowledgement with bid receipt
    WS-->>FE: bid:placed (room)
    WS-->>FE: notification:new (outbid user)
```

| Step | Action | Route / Event |
|------|--------|---------------|
| 1 | Register as buyer | `POST /api/v1/auth/register` |
| 2 | Browse live auctions | `/auctions?state=live` |
| 3 | Enter auction room | `/auctions/:id` → `auction:join` |
| 4 | Place bid | `bid:place` or `POST /auctions/:id/bids` |
| 5 | Win auction | Cron closes → order created |
| 6 | Pay via Stripe | `POST /orders/:id/checkout` |
| 7 | Confirm delivery | `POST /orders/:id/confirm-delivery` |

### 8.2 Seller Listing Submission

| Step | Action | Route | Listing Status |
|------|--------|-------|----------------|
| 1 | Admin verifies seller | `PATCH /admin/users/:id/verify-seller` | — |
| 2 | Seller creates draft | `POST /listings` | `draft` |
| 3 | Upload images | `POST /uploads/images` | — |
| 4 | Add provenance | `PUT /provenance/:listingId` | — |
| 5 | Submit for review | `POST /listings/:id/submit` | `submitted` |
| 6 | Admin assigns expert | `PATCH /admin/listings/:id/assign-expert` | `expert_review` |
| 7 | Expert submits valuation | `POST /valuations` | `seller_review` |
| 8 | Seller accepts, requests changes or withdraws | `POST /valuations/listing/:id/terms` | `pending_approval`, `negotiating` or `withdrawn` |
| 9 | Admin responds to a request | Same endpoint with `offer` | `seller_review` |
| 10 | Admin approves listing | `PATCH /admin/listings/:id/approve` | `approved` |
| 11 | Admin creates & schedules auction | `POST /admin/auctions` → `PATCH .../schedule` | `in_auction` |

The first offer uses the lower USD estimate as the reserve and half that estimate, rounded up to cents, as the opening bid. Both sides can propose different prices without changing the expert report. Each response references the latest terms entry by its `_id` in `revision`. A stale response returns 409. A seller may withdraw while reviewing an offer or waiting for an admin reply. Admins must send even an unchanged seller request back for explicit acceptance. Only the seller and admin dashboards receive negotiation history. Older listings without recorded consent require a fresh expert review before scheduling.

Sellers can save drafts and resume them from the dashboard. They can also correct rejected listings. Resubmission clears the previous expert assignment, rejection reason, estimate and terms, then locks edits during review.

A verified seller can use `POST /listings/:id/relist` on their own unsold item. Repeated requests return the same successor listing. The new draft starts with the item details and photos. The original auction and bid history stay intact. Documents, provenance, valuation, approvals and bids do not carry over. The new listing needs fresh review and seller consent.

### 8.3 Expert Valuation Workflow

| Step | Frontend | API | Result |
|------|----------|-----|--------|
| 1 | `/expert/assignments` | `GET /valuations/assignments` | List assigned listings |
| 2 | Review listing + provenance | `GET /listings/:id`, `GET /provenance/:listingId` | — |
| 3 | Submit valuation form | `POST /valuations` | Valuation record + listing → `seller_review` |
| 4 | Seller reviews terms | `POST /valuations/listing/:id/terms` | Accept, negotiate or withdraw |

### 8.4 Post-auction payment

The winner selects Pay now in Orders. A verified paid Stripe Checkout event completes the sale. Development servers without Stripe offer an explicit simulated payment. Failed or cancelled checkout leaves the invoice pending for retry.

## 9. Business Rules

| Rule | Enforcement | Why |
|------|-------------|-----|
| Only verified sellers can create listings | `requireVerifiedSeller` middleware | Prevents unvetted consignors |
| Self-bidding prohibited | `auctionEngine.placeBid()` | Prevents price manipulation |
| Minimum bid = current + increment (or start price if no bids) | `Auction.getMinNextBid()` | Standard auction increment rules |
| Bids only in `LIVE` or `EXTENDED` states | `BIDDABLE_STATES` check | Prevents bids on closed auctions |
| Reserve must be met for sale | `closeAuction()` logic | Protects seller floor price |
| One auction per listing | `listingId` unique index on Auction | Prevents duplicate auctions |
| One order per auction | `auctionId` unique index on Order | Single winner per lot |
| Sellers cannot bid on their own listings | Seller ID check | Conflict of interest |
| Only buyers and sellers can bid | Socket + REST RBAC | Role separation |
| Registration limited to buyer/seller | `auth.service.registerUser()` | expert/admin created by seed/admin |
| Password minimum 8 characters | `auth.controller` validation | Basic security |
| Stripe webhook requires raw body | `app.js` raw middleware on webhook path | Signature verification |
| Mock payment disabled in production | `order.controller.mockPay()` | Prevents bypass in prod |

---

## 10. Auction State Machine

Defined in `server/src/utils/auctionStates.js`.

```mermaid
stateDiagram-v2
    direction LR
    DRAFT --> SCHEDULED: Admin schedules
    SCHEDULED --> LIVE: Opening time reached
    SCHEDULED --> UNSOLD: Window missed during downtime
    LIVE --> EXTENDED: Accepted bid in the final two minutes
    LIVE --> PAYMENT_PENDING: Winning bid meets reserve
    LIVE --> UNSOLD: No qualifying bid
    EXTENDED --> PAYMENT_PENDING: Winning bid meets reserve
    EXTENDED --> UNSOLD: No qualifying bid
    PAYMENT_PENDING --> COMPLETED: Payment confirmed
```

The admin dashboard converts local dates to UTC. The opening must be in the future and closing must follow opening. The minimum increment is USD 1 with up to two decimal places. A saved draft stays private until published. The schedule endpoint accepts updated times and increments with the current auction version. Stale edits and edits after opening are rejected. Seller-approved prices remain fixed.

New auctions default to a rolling two-minute window. Admins may disable it before opening. An accepted bid inside the window commits the revised deadline, extension count and price together. Replays and rejected bids leave the clock alone.

The worker checks at startup and once per second. A conditional database update claims each transition. A pending sync flag allows recovery after an interruption. Invoice creation uses the auction ID and winner alerts use a unique event key to avoid duplicates on retries.

### State Reference

| State | Description | Biddable |
|-------|-------------|:--------:|
| `DRAFT` | Created by admin, not yet scheduled | ✗ |
| `SCHEDULED` | Visible, waiting for startTime | ✗ |
| `LIVE` | Accepting bids | ✓ |
| `EXTENDED` | Rolling two-minute extension | ✓ |
| `UNSOLD` | Terminal — reserve not met or no bids | ✗ |
| `PAYMENT_PENDING` | Order created, awaiting payment | ✗ |
| `COMPLETED` | Payment confirmed | ✗ |

Older state names remain readable for historical records. New auctions finish at UNSOLD or COMPLETED.

---

## 11. Frontend Pages and Navigation

Routes defined in `client/src/App.jsx`.

| Path | Page Component | Auth | Roles |
|------|----------------|:----:|-------|
| `/` | `HomePage.jsx` | Public | — |
| `/browse` | `BrowsePage.jsx` | Public | — |
| `/listings/:id` | `ListingDetailPage.jsx` | Public | — |
| `/auctions` | `AuctionsPage.jsx` | Public | — |
| `/auctions/:id` | `AuctionRoomPage.jsx` | Public (bid requires auth) | — |
| `/login` | `LoginPage.jsx` | Public | — |
| `/register` | `RegisterPage.jsx` | Public | — |
| `/profile` | `ProfilePage.jsx` | ✓ | All |
| `/watchlist` | `WatchlistPage.jsx` | ✓ | buyer, admin |
| `/seller/dashboard` | `SellerDashboardPage.jsx` | ✓ | seller, admin |
| `/seller/submit` | `SellerSubmitPage.jsx` | ✓ | seller, admin |
| `/expert/assignments` | `ExpertAssignmentsPage.jsx` | ✓ | expert, admin |
| `/orders` | `OrdersPage.jsx` | ✓ | All |
| `/notifications` | `NotificationsPage.jsx` | ✓ | All |
| `/admin` | `AdminDashboardPage.jsx` | ✓ | admin |

**Layout:** `MainLayout.jsx` wraps all routes with `Navbar.jsx` + `Footer.jsx`.

**Navigation guard:** `ProtectedRoute.jsx` redirects unauthenticated users to `/login` and wrong-role users to `/`.

---

## 12. Frontend Architecture

```
client/src/
├── main.jsx              # React root, CSS import
├── App.jsx               # Router + providers
├── api/client.js         # Fetch wrapper, token refresh, API modules
├── context/
│   ├── AuthContext.jsx   # User session, login/logout
│   └── SocketContext.jsx # Socket.IO connection, joinAuction, placeBid
├── routes/
│   └── ProtectedRoute.jsx
├── layouts/
│   └── MainLayout.jsx
├── pages/                # Route-level components
├── components/           # Reusable UI (ListingCard, BidHistory, etc.)
└── utils/formatters.js   # Currency, labels, image helpers
```

### Key Patterns

| Pattern | Implementation | Why |
|---------|----------------|-----|
| **Context for global state** | Auth + Socket contexts | Avoids prop drilling; socket tied to auth lifecycle |
| **API module layer** | `client.js` exports `authApi`, `auctionApi`, etc. | Single place for paths, auth headers, 401 refresh |
| **Optimistic socket + REST fallback** | `AuctionRoomPage` uses socket when connected, REST otherwise | Resilience during reconnect |
| **Role-based route guards** | `ProtectedRoute roles={[...]}` | UI-level authorization mirror of backend RBAC |
| **Tailwind utility styling** | `index.css` + Tailwind 4 | Fast iteration, consistent design tokens (`gold`, `ink`) |

### Data Flow (Auction Room)

```
AuctionRoomPage
  ├── loadAuction() → auctionApi.getOne(id)     [initial HTTP]
  ├── joinAuction(id, handlers)               [Socket.IO subscribe]
  │     ├── auction:state    → set state
  │     ├── bid:placed       → update bid history
  │     ├── bid:accepted     → confirm own bid
  │     ├── bid:rejected     → show error
  │     ├── auction:countdown → sync server time
  │     └── auction:ended    → show sold/unsold
  └── placeBid(id, amount) → bid:place          [Socket emit]
```

---

## 13. Backend Architecture

```
server/src/
├── server.js           # HTTP server, Socket.IO, cron bootstrap
├── app.js              # Express app, middleware, routes
├── config/             # env, db, stripe, cloudinary
├── models/             # Mongoose schemas (16 collections)
├── controllers/        # Request handlers (thin)
├── services/           # Business logic (auctionEngine, auth, order, etc.)
├── routes/             # Express routers
├── middleware/         # auth, rbac, validate, auditLog, upload, errorHandler
├── sockets/            # Socket.IO event handlers
├── jobs/               # node-cron scheduled tasks
└── utils/              # constants, auctionStates, AppError, asyncHandler
```

### Layer Responsibilities

| Layer | Responsibility | Example |
|-------|----------------|---------|
| **Routes** | HTTP method + path + middleware chain | `auction.routes.js` |
| **Controllers** | Parse request, call service, format response | `auction.controller.js` |
| **Services** | Business logic, transactions, side effects | `auctionEngine.service.js` |
| **Models** | Schema, indexes, instance methods | `Auction.js` → `getMinNextBid()` |
| **Middleware** | Cross-cutting concerns | `authenticate`, `authorize`, `auditLog` |
| **Sockets** | Real-time event bridge to services | `auction.socket.js` |
| **Jobs** | Time-based automation | Open/close auctions, ending-soon alerts |

**Why service layer for auction engine:** Bid placement coordinates a conditional auction update, history, Socket.IO broadcasts and notifications. Keeping this in `auctionEngine.service.js` lets both REST (`POST /bids`) and Socket (`bid:place`) share identical logic — single source of truth prevents race conditions between channels.

---

## 14. Complete Folder Structure

```
Relique/
├── package.json
├── docker-compose.yml
├── PROJECT_PROGRESS.md
├── PROJECT_DOCUMENTATION.md
│
├── client/
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── package.json
│   ├── vite.config.js
│   ├── .env.example
│   ├── index.html
│   └── src/
│       ├── main.jsx
│       ├── App.jsx
│       ├── index.css
│       ├── api/client.js
│       ├── context/AuthContext.jsx
│       ├── context/SocketContext.jsx
│       ├── routes/ProtectedRoute.jsx
│       ├── layouts/MainLayout.jsx
│       ├── pages/          (14 page components)
│       ├── components/     (7 shared components)
│       └── utils/formatters.js
│
└── server/
    ├── Dockerfile
    ├── package.json
    ├── jest.config.js
    ├── .env.example
    ├── seeds/seed.js
    ├── tests/
    │   ├── setup.js
    │   ├── auth.test.js
    │   └── auctionEngine.test.js
    └── src/
        ├── server.js
        ├── app.js
        ├── config/
        │   ├── env.js
        │   ├── db.js
        │   ├── stripe.js
        │   └── cloudinary.js
        ├── models/         (16 Mongoose models)
        ├── controllers/    (12 controllers)
        ├── services/       (6 services)
        ├── routes/         (12 route files)
        ├── middleware/       (7 middleware files)
        ├── sockets/auction.socket.js
        ├── jobs/auctionJobs.js
        └── utils/
            ├── constants.js
            ├── auctionStates.js
            ├── AppError.js
            └── asyncHandler.js
```

---

## 15. MongoDB Collections

| Collection | Model File | Purpose |
|------------|------------|---------|
| `users` | `User.js` | Accounts, roles, profiles, seller verification |
| `listings` | `Listing.js` | Art/antique item catalog |
| `auctions` | `Auction.js` | Timed auction lots with pricing state |
| `bids` | `Bid.js` | Immutable bid history |
| `valuations` | `Valuation.js` | Expert appraisal reports |
| `provenancerecords` | `ProvenanceRecord.js` | Ownership timeline per listing |
| `documents` | `Document.js` | Certificates, appraisals, receipts |
| `watchlists` | `Watchlist.js` | User saved listings/auctions |
| `notifications` | `Notification.js` | In-app notification inbox |
| `orders` | `Order.js` | Post-auction purchase records |
| `payments` | `Payment.js` | Stripe session tracking |
| `shippingrecords` | `ShippingRecord.js` | Carrier + tracking per order |
| `auditlogs` | `AuditLog.js` | Admin action audit trail |
| `artistprofiles` | `ArtistProfile.js` | **Stub** — artist metadata |
| `reviews` | `Review.js` | **Stub** — post-sale ratings |
| `disputes` | `Dispute.js` | **Stub** — order disputes |

---

## 16. Database Relationships

```mermaid
erDiagram
    User ||--o{ Listing : "sellerId"
    User ||--o{ Listing : "assignedExpertId"
    User ||--o{ Auction : "sellerId"
    User ||--o{ Auction : "currentBidderId / winnerId"
    User ||--o{ Bid : "bidderId"
    User ||--o| Watchlist : "userId"
    User ||--o{ Notification : "userId"
    User ||--o{ Order : "buyerId / sellerId"
    User ||--o{ Valuation : "expertId"
    User ||--o{ AuditLog : "actorId"

    Listing ||--o| Auction : "listingId (1:1)"
    Listing ||--o{ Document : "documents[]"
    Listing ||--o| ProvenanceRecord : "listingId (1:1)"
    Listing ||--o{ Valuation : "listingId"
    Listing }o--o| ArtistProfile : "artistProfileId (stub)"

    Auction ||--o{ Bid : "auctionId"
    Auction ||--o| Order : "auctionId (1:1)"

    Order ||--o| Payment : "orderId"
    Order ||--o| ShippingRecord : "orderId (1:1)"
    Order ||--o{ Review : "orderId (stub)"
    Order ||--o{ Dispute : "orderId (stub)"
```

### Cardinality Notes

- **Listing ↔ Auction:** 1:1 enforced by unique index on `Auction.listingId`
- **Auction ↔ Order:** 1:1 enforced by unique index on `Order.auctionId`
- **Order ↔ ShippingRecord:** 1:1 enforced by unique index on `ShippingRecord.orderId`
- **User ↔ Watchlist:** 1:1 enforced by unique index on `Watchlist.userId`

---

## 17. Database Indexes

| Collection | Index | Purpose |
|------------|-------|---------|
| **users** | `{ email: 1 }` unique | Login lookup |
| **users** | `{ role: 1 }` | Admin user queries |
| **listings** | `{ status: 1, category: 1, createdAt: -1 }` | Browse/filter |
| **listings** | `{ sellerId: 1 }` | Seller dashboard |
| **listings** | `{ title: 'text', description: 'text', tags: 'text' }` | Full-text search |
| **auctions** | `{ state: 1, endTime: 1 }` | Cron close + live queries |
| **auctions** | `{ startTime: 1 }` | Cron open + upcoming sort |
| **auctions** | `{ listingId: 1 }` unique | One auction per listing |
| **bids** | `{ auctionId: 1, placedAt: -1 }` | Bid history timeline |
| **bids** | `{ auctionId: 1, amount: -1 }` | Highest bid lookup |
| **bids** | `{ bidderId: 1 }` | User bid history |
| **valuations** | `{ listingId: 1 }` | Listing valuation lookup |
| **valuations** | `{ expertId: 1, status: 1 }` | Expert assignments |
| **provenancerecords** | `{ listingId: 1 }` unique | One record per listing |
| **provenancerecords** | `{ 'events.date': 1 }` | Timeline sort |
| **documents** | `{ listingId: 1 }` | Listing documents |
| **watchlists** | `{ userId: 1 }` unique | One watchlist per user |
| **notifications** | `{ userId: 1, read: 1, createdAt: -1 }` | Inbox queries |
| **orders** | `{ buyerId: 1, createdAt: -1 }` | Buyer order history |
| **orders** | `{ sellerId: 1, createdAt: -1 }` | Seller order history |
| **orders** | `{ status: 1 }` | Admin pending payments |
| **orders** | `{ invoiceNumber: 1 }` unique sparse | Invoice lookup |
| **payments** | `{ orderId: 1 }` | Order payments |
| **payments** | `{ stripeSessionId: 1 }` unique sparse | Webhook idempotency |
| **shippingrecords** | `{ orderId: 1 }` unique | One shipment per order |
| **shippingrecords** | `{ trackingNumber: 1 }` | Tracking lookup |
| **auditlogs** | `{ entityType: 1, entityId: 1, createdAt: -1 }` | Entity audit trail |
| **auditlogs** | `{ actorId: 1, createdAt: -1 }` | User action history |
| **auditlogs** | `{ createdAt: -1 }` | Recent logs |
| **artistprofiles** | `{ name: 'text' }` | **Stub** — artist search |
| **reviews** | `{ revieweeId: 1 }` | **Stub** — seller ratings |
| **disputes** | `{ orderId: 1 }`, `{ status: 1 }` | **Stub** — dispute queue |

---

## 18. REST API Documentation

**Base URL:** `http://localhost:5000/api/v1`  
**Auth header:** `Authorization: Bearer <accessToken>`  
**Response shape:** `{ success: true, ...data }` or `{ success: false, message, code }`

### 18.1 Auth — `/auth`

| Method | Path | Auth | Description |
|--------|------|:----:|-------------|
| POST | `/register` | ✗ | Register buyer or seller |
| POST | `/login` | ✗ | Login, returns accessToken + refresh cookie |
| POST | `/refresh` | Cookie | Refresh access token |
| POST | `/logout` | ✓ | Invalidate refresh token |
| GET | `/me` | ✓ | Current user profile |

**Register body:**
```json
{
  "email": "user@example.com",
  "password": "password123",
  "role": "buyer",
  "profile": { "firstName": "Jane", "lastName": "Doe" }
}
```

### 18.2 Users — `/users`

| Method | Path | Auth | Description |
|--------|------|:----:|-------------|
| GET | `/me` | ✓ | Get own profile |
| PATCH | `/me` | ✓ | Update profile |
| GET | `/:id` | ✗ | Public profile |
| POST | `/seller/verify-request` | ✓ | Request seller verification |

### 18.3 Listings — `/listings`

| Method | Path | Auth | Roles | Description |
|--------|------|:----:|-------|-------------|
| GET | `/` | ✗ | — | List with filters (`q`, `category`, `era`, `status`, `page`, `limit`) |
| GET | `/mine` | ✓ | seller, admin | Seller's listings |
| GET | `/:id` | ✗ | — | Listing detail |
| POST | `/` | ✓ | seller*, admin | Create listing |
| PATCH | `/:id` | ✓ | seller, admin | Update listing |
| POST | `/:id/submit` | ✓ | seller, admin | Submit for review |

### 18.4 Auctions — `/auctions`

| Method | Path | Auth | Roles | Description |
|--------|------|:----:|-------|-------------|
| GET | `/` | ✗ | — | List auctions (`state=live\|upcoming\|ended`) |
| GET | `/:id` | ✗ | — | Auction snapshot + bid history |
| GET | `/:id/bids` | ✗ | — | Full bid history |
| POST | `/:id/bids` | ✓ | buyer, seller | Place bid (REST fallback) |

### 18.5 Admin — `/admin` (all require admin role)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/dashboard` | Stats + recent audit logs |
| GET | `/audit-logs` | Last 100 audit entries |
| PATCH | `/listings/:id/approve` | Approve listing |
| PATCH | `/listings/:id/reject` | Reject with reason |
| PATCH | `/listings/:id/assign-expert` | Assign expert (`body.expertId`) |
| POST | `/auctions` | Create draft auction |
| PATCH | `/auctions/:id/schedule` | Publish a draft or revise a future schedule |
| PATCH | `/users/:id/verify-seller` | Verify seller account |

### 18.6 Valuations — `/valuations`

| Method | Path | Auth | Roles | Description |
|--------|------|:----:|-------|-------------|
| GET | `/assignments` | ✓ | expert, admin | Assigned listings |
| POST | `/` | ✓ | expert, admin | Submit valuation |
| GET | `/listing/:listingId` | ✗ | — | Valuation for listing |

### 18.7 Provenance — `/provenance`

| Method | Path | Auth | Roles | Description |
|--------|------|:----:|-------|-------------|
| GET | `/:listingId` | ✗ | — | Provenance timeline |
| PUT | `/:listingId` | ✓ | seller, expert, admin | Upsert full record |
| POST | `/:listingId/events` | ✓ | seller, expert, admin | Add single event |

### 18.8 Watchlist — `/watchlist` (buyer, seller, admin)

Saving either a listing or an auction tracks the underlying listing. The watchlist returns published auction summaries. Removing a listing also clears legacy auction subscriptions. Opening and ending alerts are deduplicated per auction and recipient.

| Method | Path | Description |
|--------|------|-------------|
| GET | `/` | Get watchlist with populated listings |
| GET | `/check/:listingId` | Check if listing is watched |
| POST | `/add` | Add listing and/or auction (`body.listingId`, `body.auctionId`) |
| POST | `/remove` | Remove from watchlist |

### 18.9 Notifications — `/notifications`

| Method | Path | Description |
|--------|------|-------------|
| GET | `/` | List notifications (`?unread=true`) |
| PATCH | `/:id/read` | Mark one read |
| PATCH | `/read-all` | Mark all read |

### 18.10 Orders — `/orders`

| Method | Path | Auth | Roles | Description |
|--------|------|:----:|-------|-------------|
| POST | `/webhooks/stripe` | ✗ | — | Stripe webhook (raw body) |
| GET | `/` | ✓ | — | User's orders |
| GET | `/:id` | ✓ | — | Order detail |
| POST | `/:id/checkout` | ✓ | buyer, admin | Create Stripe session |
| POST | `/:id/mock-pay` | ✓ | buyer, admin | Dev-only mock payment |
| POST | `/:id/shipping` | ✓ | seller, admin | Add tracking info |
| POST | `/:id/confirm-delivery` | ✓ | buyer, admin | Confirm receipt |

### 18.11 Uploads — `/uploads`

| Method | Path | Auth | Description |
|--------|------|:----:|-------------|
| POST | `/images` | ✓ | Upload images (multipart) |
| POST | `/documents` | ✓ | Upload documents (multipart) |
| PATCH | `/listings/:id/images` | ✓ | Attach image URLs to listing |

### 18.12 Health

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | API health check |

---

## 19. Socket.IO Events

Authentication: JWT passed via `socket.handshake.auth.token`.

### Client → Server

| Event | Payload | Handler | Description |
|-------|---------|---------|-------------|
| `auction:join` | `{ auctionId }` | Join room + emit snapshot | Enter auction room |
| `auction:leave` | `{ auctionId }` | Leave room | Exit auction room |
| `bid:place` | `{ auctionId, amount, requestId }` | `auctionEngine.placeBid()` | Place live bid |
| `auction:subscribe_countdown` | `{ auctionId }` | Join room | Subscribe to countdown ticks |

### Server → Client

| Event | Payload | When |
|-------|---------|------|
| `auction:state` | `{ auction, minNextBid, bidHistory, serverNow }` | On join / state change |
| `bid:placed` | `{ bid, auction, bidHistory, minNextBid, serverNow }` | Any successful bid (room broadcast) |
| `bid:accepted` | `{ bid, auction, minNextBid }` | Legacy confirmation for clients without acknowledgements |
| `bid:rejected` | `{ reason, code }` | Invalid bid |
| `auction:countdown` | `{ auctionId, endsAt, serverNow }` | Every 1s for live auctions |
| `auction:ended` | `{ sold, winnerId?, finalPrice, orderId? }` | Auction closed |
| `notification:new` | `{ type, auctionId?, orderId? }` | New notification for user |

### Socket Rooms

| Room Pattern | Members | Purpose |
|--------------|---------|---------|
| `user:{userId}` | Authenticated user | Personal notifications |
| `auction:{auctionId}` | Auction room viewers | Bid broadcasts, countdown |

---

## 20. Real-Time Auction Architecture

```mermaid
flowchart TB
    subgraph Client
        AR[AuctionRoomPage]
        SC[SocketContext]
        AR --> SC
    end

    subgraph Server
        SIO[Socket.IO Server]
        AE[auctionEngine.service]
        SIO -->|bid:place| AE
        AE -->|emit bid:placed| SIO
        CRON[node-cron jobs]
        CRON -->|open/close| AE
        CB[startCountdownBroadcast]
        CB -->|every 1s| SIO
    end

    subgraph Database
        MONGO[(MongoDB)]
        AE -->|conditional write| MONGO
    end

    SC <-->|WebSocket| SIO
    AR -->|REST fallback| API[Express REST]
    API --> AE
```

### Why This Architecture

1. **Single bid engine** — Both Socket and REST call `placeBid()` in `auctionEngine.service.js`. Eliminates dual validation paths.
2. **MongoDB optimistic concurrency** — One conditional write commits the new auction price and a recoverable bid event. The history and notification collections are updated separately.
3. **Room-based broadcast** — Only clients in `auction:{id}` receive bid updates. Scales better than global emit.
4. **Server-authoritative countdown** — 1-second broadcast with `serverNow` prevents client clock drift from showing wrong time.
5. **Cron for lifecycle** — Opening/closing auctions doesn't depend on clients being connected. Reliable even at 3 AM.

### Bid placement and recovery

1. Both transports call `placeBid`. A submission carries a unique `requestId` scoped to the auction and bidder. Retrying the same amount returns the original receipt. Reusing the reference with another amount returns a conflict.
2. The engine verifies the bidding window, role restrictions, leading bidder, amount precision and minimum increment. It retries version conflicts up to 16 attempts. The write checks MongoDB time against the opening and closing timestamps.
3. The auction update stores the price, leader, count, revision, reserve status and a private pending bid together. Only one request can commit against a given version.
4. A pending bid must be recorded in history before another bid can commit. Its ID also deduplicates outbid alerts. If processing stops, the next reader, bidder, closer or scheduler pass can finish it. This works with standalone MongoDB. History and notifications may briefly lag the auction during recovery.
5. The room receives a versioned snapshot with up to 20 recent bids. Older snapshots cannot roll back the displayed auction. Reconnecting requests a fresh snapshot. The client retries over HTTP after five seconds without a socket acknowledgement, using the same reference.

### Automatic bids

When enabled by the admin, `proxy: true` treats the submitted amount as a private ceiling. The opening public price is the minimum needed to lead and meet the reserve if the ceiling covers it. A competing maximum pays at most one increment above the displaced limit, capped by the new maximum. A manual challenger pays their entered amount if they win. Equal limits favour the earlier bidder.

Every accepted challenge produces one public bid result and at most one clock extension. The public result belongs to the bidder who leads after the challenge. The submission reference stays scoped to the challenger for retries. For example, a $250 maximum can defend a $105 bid at $110 with a $5 increment. A later $400 maximum then leads at $255.

Only the current leader can retrieve their active maximum with `GET /auctions/:id/my-limit`. A higher limit set via `PUT /auctions/:id/my-limit` applies to future competition. It does not immediately raise the price, meet a reserve or extend the auction. Private limits are excluded from room messages, public history and audit request bodies.

The highest bidder cannot increase their own manual bid. Once another bidder takes the lead, the previous bidder may bid again. Bid amounts use USD with at most two decimal places.

---

## 21. Authentication and Authorization

### JWT Dual-Token Strategy

| Token | Storage | Expiry | Purpose |
|-------|---------|--------|---------|
| **Access token** | `localStorage` (client) | 15m (configurable) | API + Socket auth |
| **Refresh token** | HttpOnly cookie | 7d (configurable) | Silent token renewal |

**Why dual tokens:** Short-lived access tokens limit exposure if stolen from localStorage. Refresh tokens in HttpOnly cookies are not accessible to JavaScript (XSS mitigation). Refresh token hash stored in DB enables server-side revocation on logout.

### Auth Flow

```mermaid
sequenceDiagram
    participant C as Client
    participant A as API
    participant DB as MongoDB

    C->>A: POST /auth/login
    A->>DB: Verify password (bcrypt)
    A->>DB: Store refreshTokenHash
    A-->>C: accessToken + Set-Cookie refreshToken

    C->>A: GET /auctions (Bearer accessToken)
    A-->>C: 200 OK

    Note over C,A: Access token expires
    C->>A: GET /auctions → 401
    C->>A: POST /auth/refresh (cookie)
    A->>DB: Verify refreshTokenHash
    A-->>C: New accessToken + rotated refreshToken
```

### Authorization Layers

1. **`authenticate`** — Validates JWT, attaches `req.user`
2. **`authorize(...roles)`** — Checks `req.user.role`
3. **`requireVerifiedSeller`** — Checks seller verification status
4. **Controller-level checks** — Ownership (e.g., listing.sellerId === req.user._id)
5. **Socket middleware** — JWT verify on connection; role check on `bid:place`

---

## 22. Security Architecture

| Measure | Implementation | File |
|---------|----------------|------|
| Password hashing | bcrypt, cost 12 | `auth.service.js` |
| JWT secrets | Env vars, min 32 chars recommended | `.env.example` |
| Refresh token rotation | New refresh on each refresh call | `auth.service.js` |
| HttpOnly cookies | `httpOnly: true, sameSite: 'lax'` | `auth.controller.js` |
| Helmet | Security headers | `app.js` |
| CORS | Restricted to `CLIENT_URL` | `app.js` |
| Input validation | express-validator | Controllers |
| RBAC | Role middleware on routes | `rbac.js` |
| Audit logging | Sensitive actions logged | `auditLog.js` |
| Stripe webhook verification | Signature check with raw body | `order.controller.js` |
| Self-bid prevention | Server-side check | `auctionEngine.service.js` |
| Seller verification gate | Before listing creation | `rbac.js` |
| Production mock-pay block | `NODE_ENV === 'production'` check | `order.controller.js` |
| File upload limits | Multer middleware | `middleware/upload.js` |
| Error sanitization | AppError without stack in prod | `errorHandler.js` |

### Threat Model Notes

- **XSS:** React escapes by default; refresh token in HttpOnly cookie
- **CSRF:** SameSite cookie + CORS origin check
- **Bid manipulation:** All validation server-side; client amount is advisory only
- **Replay bids:** Bidder-scoped request reference and conditional auction version update
- **Unauthorized admin:** All `/admin/*` routes require `authorize('admin')`

---

## 23. Valuation Algorithm

Relique uses a **structured expert valuation workflow**, not automated ML pricing.

### Workflow (Not an Algorithm — Human Expert)

| Step | Actor | Input | Output |
|------|-------|-------|--------|
| 1 | Admin | Assigns expert to listing | Listing → `expert_review` |
| 2 | Expert | Reviews item, provenance, documents | — |
| 3 | Expert | Submits valuation form | `Valuation` record |
| 4 | System | Updates listing | `estimatedValue: { low, high }`, status → `seller_review` |
| 5 | Seller and admin | Agree on prices, then approve listing | Ready for auction scheduling |

### Valuation Schema Fields

| Field | Type | Purpose |
|-------|------|---------|
| `estimatedLow` | Number | Conservative estimate |
| `estimatedHigh` | Number | Optimistic estimate |
| `conditionReport` | String | Physical condition narrative |
| `authenticityOpinion` | Enum | `authentic` → `reproduction` scale |
| `notes` | String | Expert free-form notes |
| `status` | Enum | `draft`, `submitted`, `approved`, `rejected` |

### Reserve Price Guidance (Business Logic)

While not enforced automatically, the typical workflow is:

```
suggested_reserve = estimatedLow
suggested_start   = estimatedLow × 0.5 to 0.7
```

Admin/seller sets actual `startPrice` and `reservePrice` when creating the auction via `POST /admin/auctions`.

**Why human valuation:** Art/antique pricing depends on provenance, condition nuances, and market context that rule-based or simple ML models cannot reliably capture in MVP. The expert workflow builds trust; AI-assisted valuation is a future enhancement.

---

## 24. Provenance Architecture

### Data Model

`ProvenanceRecord` — one document per listing containing an ordered array of `events`.

| Event Field | Description |
|-------------|-------------|
| `date` | When ownership transferred |
| `owner` | Owner name or institution |
| `source` | How acquired (gallery, estate sale, etc.) |
| `location` | Geographic location |
| `description` | Narrative details |
| `documentRefs` | Links to supporting `Document` records |
| `verified` | Admin/expert verification flag |

### API Surface

| Operation | Method | Path |
|-----------|--------|------|
| Read timeline | GET | `/provenance/:listingId` |
| Replace entire record | PUT | `/provenance/:listingId` |
| Append event | POST | `/provenance/:listingId/events` |

### Frontend

`ProvenanceTimeline.jsx` renders events chronologically on `ListingDetailPage.jsx`.

### Feature → Flow → Stack

| Layer | Implementation |
|-------|----------------|
| **Feature** | Documented ownership history for trust |
| **User flow** | Seller adds events during submission → visible on listing detail |
| **Frontend** | `ProvenanceTimeline.jsx`, seller submit form |
| **API** | `provenance.routes.js` → `provenance.controller.js` |
| **Business logic** | Upsert with `$push` for events; unique index one record per listing |
| **Database** | `provenancerecords` collection |
| **Real-time** | None (static data, refreshed on page load) |

**Why embedded events array:** Provenance events are always read in listing context, bounded in count, and displayed as a timeline. Embedding avoids joins; `$push` enables incremental updates.

---

## 25. Payment Workflow

```mermaid
sequenceDiagram
    participant B as Buyer
    participant FE as Client
    participant API as Server
    participant S as Stripe
    participant DB as MongoDB

    Note over API,DB: Auction closes → Order created (pending_payment)

    B->>FE: Click Pay
    FE->>API: POST /orders/:id/checkout
    API->>S: Create Checkout Session
    API->>DB: Payment record (pending)
    API-->>FE: { url: stripe checkout URL }
    FE->>S: Redirect to Stripe
    S->>B: Payment form
    B->>S: Complete payment
    S->>API: Webhook checkout.session.completed
    API->>DB: Order → paid, Payment → completed, Auction → PAID
    API->>DB: Notifications (buyer + seller)
    S-->>FE: Redirect to /orders?session_id=...
```

### Dev Fallback

`POST /orders/:id/mock-pay` — marks order paid without Stripe. **Blocked in production.**

### Order Status vs Auction State

| Order Status | Auction State | Trigger |
|--------------|---------------|---------|
| `pending_payment` | `PAYMENT_PENDING` | Auction won |
| `paid` | `PAID` | Stripe webhook / mock-pay |
| `shipped` | `FULFILLMENT` | Seller adds tracking |
| `completed` | `COMPLETED` | Buyer confirms delivery |

### Feature → Flow → Stack

| Layer | Implementation |
|-------|----------------|
| **Feature** | Secure post-auction payment |
| **User flow** | Winner → Orders page → Pay → Stripe → Await shipment |
| **Frontend** | `OrdersPage.jsx` |
| **API** | `POST /orders/:id/checkout`, webhook at `/orders/webhooks/stripe` |
| **Business logic** | `order.service.js` → `createCheckoutSession`, `handleStripeWebhook` |
| **Database** | `orders`, `payments` collections |
| **Real-time** | None (polling/redirect after Stripe) |

**Why Stripe Checkout (not Elements):** Faster MVP integration, PCI scope reduced (Stripe hosts payment form), webhook-driven confirmation is reliable.

---

## 26. Notification Workflow

### Notification Types

Defined in `server/src/utils/constants.js`:

| Type | Trigger | Recipient |
|------|---------|-----------|
| `outbid` | Higher bid placed | Previous high bidder |
| `auction_open` | Scheduled auction opens | Watchlist users |
| `auction_ending` | 15 minutes or less remaining | Watchlist users |
| `auction_won` | Auction closed, reserve met | Winner |
| `auction_lost` | — | *(not individually sent in MVP)* |
| `payment_due` | Payment confirmed | Buyer |
| `payment_received` | Payment confirmed | Seller |
| `shipped` | Tracking added | Buyer |
| `delivered` | Delivery confirmed | Seller |
| `listing_approved` | Admin approves | Seller |
| `listing_rejected` | Admin rejects | Seller |
| `expert_assigned` | Admin assigns expert | Expert |
| `valuation_submitted` | Expert submits | Seller |
| `system` | Manual / future | Any |

### Delivery Channels

| Channel | Status |
|---------|--------|
| In-app (MongoDB + REST) | ✓ MVP |
| Socket push (`notification:new`) | Refresh the recipient’s inbox after a new notification is saved |
| Email / SMS | ✗ Future |

### Feature → Flow → Stack

| Layer | Implementation |
|-------|----------------|
| **Feature** | Keep users informed of auction activity |
| **User flow** | Bell icon → `/notifications` → mark read |
| **Frontend** | `NotificationsPage.jsx` |
| **API** | `GET /notifications`, `PATCH /notifications/:id/read` |
| **Business logic** | `notification.service.js` → `createNotification()` called from auction engine, order service, admin controller, cron job |
| **Database** | `notifications` collection, indexed by `userId + read + createdAt` |
| **Real-time** | `notification:new` via Socket to `user:{userId}` room |

---

## 27. Admin Workflow

### Dashboard Metrics (`GET /admin/dashboard`)

| Stat | Query |
|------|-------|
| Pending listings | `status ∈ [submitted, pending_approval, expert_review, seller_review, negotiating]` |
| Live auctions | `state ∈ [LIVE, EXTENDED]` |
| Pending payments | `Order.status = pending_payment` |
| Total users | `User.countDocuments()` |
| Recent audit | Last 10 `AuditLog` entries |

### Typical Admin Session

```mermaid
flowchart TD
    A[Login as admin] --> B[Review pending listings]
    B --> C{Needs expert?}
    C -->|Yes| D[Assign expert]
    D --> E[Wait for valuation]
    E --> F[Approve valuation]
    C -->|No| G[Approve listing]
    F --> G
    G --> H[Create auction draft]
    H --> I[Schedule auction]
    I --> J[Monitor live auctions via dashboard]
    J --> K[Review audit logs]
```

### Audited Actions

| Action | Entity | Route |
|--------|--------|-------|
| `listing.submit` | Listing | `POST /listings/:id/submit` |
| `listing.approve` | Listing | `PATCH /admin/listings/:id/approve` |
| `listing.reject` | Listing | `PATCH /admin/listings/:id/reject` |
| `listing.assignExpert` | Listing | `PATCH /admin/listings/:id/assign-expert` |
| `bid.place` | Auction | `POST /auctions/:id/bids` |
| `auction.schedule` | Auction | `PATCH /admin/auctions/:id/schedule` |
| `user.verifySeller` | User | `PATCH /admin/users/:id/verify-seller` |

**Why audit on response finish:** Logging after `res.on('finish')` ensures only successful operations (2xx/3xx) are recorded, avoiding noise from validation failures.

---

## 28. External Services

| Service | Purpose | Config | Fallback |
|---------|---------|--------|----------|
| **MongoDB** | Primary database | `MONGODB_URI` | Required |
| **Cloudinary** | Image/document CDN | `CLOUDINARY_*` | Demo images in MongoDB |
| **Stripe** | Payment processing | `STRIPE_*` | Mock-pay in dev |
| **Socket.IO** | Real-time (self-hosted) | N/A | REST bid fallback |

### Cloudinary Integration

- Upload via `multer` (memory storage) → `upload.service.js` → Cloudinary stream
- Folder prefix: `relique/{folder}`
- Without Cloudinary, development uses a separate MongoDB collection for public listing images. Unattached uploads expire in 24 hours. Production uploads and supporting documents require Cloudinary.

### Stripe Integration

- Checkout Sessions (one-time payment)
- Webhook: `checkout.session.completed` → mark order paid
- Raw body required for signature verification (`app.js` special-case middleware)

---

## 29. Environment Variables

### Server (`server/.env`)

| Variable | Required | Default | Description |
|----------|:--------:|---------|-------------|
| `NODE_ENV` | ✗ | `development` | Environment |
| `PORT` | ✗ | `5000` | Server port |
| `MONGODB_URI` | ✓ | `mongodb://localhost:27017/relique` | MongoDB connection |
| `CLIENT_URL` | ✗ | `http://localhost:5173` | CORS + Socket origin |
| `JWT_ACCESS_SECRET` | ✓ | — | Access token signing key |
| `JWT_REFRESH_SECRET` | ✓ | — | Refresh token signing key |
| `JWT_ACCESS_EXPIRES` | ✗ | `15m` | Access token TTL |
| `JWT_REFRESH_EXPIRES` | ✗ | `7d` | Refresh token TTL |
| `CLOUDINARY_CLOUD_NAME` | ✗ | — | Cloudinary cloud |
| `CLOUDINARY_API_KEY` | ✗ | — | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | ✗ | — | Cloudinary secret |
| `STRIPE_SECRET_KEY` | ✗ | — | Stripe secret key |
| `STRIPE_WEBHOOK_SECRET` | ✗ | — | Webhook signing secret |
| `STRIPE_SUCCESS_URL` | ✗ | `http://localhost:5173/orders` | Post-payment redirect |
| `STRIPE_CANCEL_URL` | ✗ | `http://localhost:5173/orders` | Cancel redirect |

### Client (`client/.env`)

| Variable | Required | Default | Description |
|----------|:--------:|---------|-------------|
| `VITE_API_URL` | ✗ | `/api/v1` | REST API base URL |
| `VITE_SOCKET_URL` | ✗ | `http://localhost:5000` | Socket.IO server URL |

> **Never commit real secrets.** Use `.env.example` as template. Production secrets via hosting platform env vars.

---

## 30. Local Installation

### Prerequisites

- Node.js 20+
- MongoDB 7+ (local or Docker)
- npm

### Steps

```bash
# Clone repository
git clone <repo-url> relique
cd relique

# Install all dependencies (root + server + client)
npm run install:all

# Configure environment
cp server/.env.example server/.env
cp client/.env.example client/.env
# Edit server/.env with your MongoDB URI and JWT secrets

# Seed demo data
npm run seed
```

---

## 31. How to Run the Project

### Development (recommended)

```bash
# From project root — starts both client and server
npm run dev
```

| Service | URL |
|---------|-----|
| Client (Vite) | http://localhost:5173 |
| Server (Express) | http://localhost:5000 |
| API | http://localhost:5000/api/v1 |
| Health check | http://localhost:5000/api/v1/health |

### Individual Services

```bash
# Server only
npm run dev --prefix server

# Client only
npm run dev --prefix client
```

### Docker Compose

```bash
docker-compose up --build
```

| Service | Port |
|---------|------|
| MongoDB | 27017 |
| Server | 5000 |
| Client (nginx) | 5173 |

### Run Tests

```bash
npm test
# or
npm run test --prefix server
```

---

## 32. Seed Data

Script: `server/seeds/seed.js`

**Warning:** Seed **deletes all data** in core collections before inserting demo data.

### Seeded Entities

| Entity | Count | Notes |
|--------|------:|-------|
| Users | 5 | admin, seller, expert, 2 buyers |
| Listings | 5 | 4 approved, 1 pending approval |
| Provenance records | 2 | For first two listings |
| Valuations | 1 | Approved, for impressionist painting |
| Auctions | 3 | 2 live (one ending soon), 1 scheduled |
| Bids | 5 | Across live auctions |
| Watchlist | 1 | Buyer's watchlist |

### Live Auction Timing (relative to seed run)

| Auction | Listing | End Time |
|---------|---------|----------|
| Live #1 | Impressionist Landscape | +2 hours |
| Live #2 (ending soon) | Art Deco Brooch | +10 minutes |
| Upcoming | Ming Dynasty Vase | Starts +24 hours |

---

## 33. Demo Accounts/Roles

**Password for all accounts:** `Demo123!`

| Role | Email | Use For |
|------|-------|---------|
| Admin | `admin@relique.demo` | Dashboard, approvals, scheduling |
| Seller | `seller@relique.demo` | Listing management, shipping |
| Expert | `expert@relique.demo` | Valuation assignments |
| Buyer | `buyer@relique.demo` | Bidding (currently winning live auction #1) |
| Buyer 2 | `buyer2@relique.demo` | Bidding (currently winning ending-soon auction) |

---

## 34. Testing Strategy

| Layer | Tool | Location | Scope |
|-------|------|----------|-------|
| Unit / Integration | Jest + Supertest | `server/tests/` | Auth API, auction engine |
| Browser journey | Playwright with Chrome | `scripts/auction-journey.mjs` | Four isolated accounts from registration to simulated payment |
| Socket | Jest + Socket.IO client | Auction room | Bid broadcast, acknowledgement and HTTP retry |
| Payment | Stripe test mode + mock-pay | Orders page | Checkout flow |

### Test Setup

- `server/tests/setup.js` — connects to test MongoDB, clears collections between tests
- `jest.config.js` — ESM support via `--experimental-vm-modules`
- Run: `npm test` (from root or server)

### What's Not Tested (Gaps)

- Stripe webhook integration tests
- Frontend component tests
- Live provider checkout and external storage

**Why focus on auction engine tests:** Bidding is the highest-risk, highest-concurrency code path. Auth tests cover the security gate. The browser journey checks the core workflow against the built client.

---

## 35. Important Test Cases

### Auth (`server/tests/auth.test.js`)

| Test | Assertion |
|------|-----------|
| Register new buyer | 201, email matches, accessToken returned |
| Login existing user | 200, accessToken returned |
| Invalid credentials | 401 |

### Auction Engine (`server/tests/auctionEngine.test.js`)

| Test | Assertion |
|------|-----------|
| Reject bid below minimum | Throws "Minimum bid" |
| Accept valid bid | `currentBid` updated, bidder set |
| Reject self-bidding | Throws "Sellers cannot bid" |
| Simultaneous equal bids | One accepted bid and one leader |
| Twelve simultaneous bids | Every accepted price has a matching history record |
| Interrupted history update | Recovery completes before closing |
| Socket and HTTP retries | One receipt and one recorded bid |
| Close — reserve not met | State → `UNSOLD` |
| Close — reserve met | State → `PAYMENT_PENDING`, winner set |

### Manual Test Scenarios

| # | Scenario | Steps | Expected |
|---|----------|-------|----------|
| 1 | Live bidding | Login as buyer → auction room → bid | Bid appears in history, countdown updates |
| 2 | Outbid notification | Two buyers bid on same lot | First buyer gets outbid notification |
| 3 | Seller submission | Login as seller → submit listing | Status → submitted, appears in admin queue |
| 4 | Expert valuation | Admin assigns expert → expert submits | Listing → seller_review |
| 5 | Auction win + pay | Win auction → orders → mock-pay | Order → paid |
| 6 | Shipping flow | Seller adds tracking → buyer confirms | Order → completed |
| 7 | Watchlist alert | Add to watchlist → wait for ending-soon cron | Notification received |
| 8 | Role guard | Seller tries /watchlist | Redirect to home |

---

## 36. Deployment

### Docker Production Stack

```
docker-compose.yml
├── mongo:7          (persistent volume: mongo_data)
├── server           (Node 20 Alpine, port 5000)
└── client           (Vite build → nginx, port 5173→80)
```

### Server Dockerfile

- Base: `node:20-alpine`
- `npm ci --omit=dev`
- CMD: `node src/server.js`

### Client Dockerfile

- Multi-stage: Node build → nginx serve
- `nginx.conf` proxies API requests (if configured)

### Production Checklist

- [ ] Set strong `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` (32+ chars)
- [ ] Configure production `MONGODB_URI` (Atlas or managed)
- [ ] Set `CLIENT_URL` to production domain
- [ ] Configure Stripe live keys + webhook endpoint
- [ ] Configure Cloudinary production account
- [ ] Set `NODE_ENV=production`
- [ ] Enable HTTPS (required for secure cookies)
- [ ] Set up Stripe webhook URL: `https://api.example.com/api/v1/orders/webhooks/stripe`
- [ ] Remove or disable `mock-pay` endpoint (already blocked in prod)
- [ ] MongoDB backups enabled
- [ ] Process manager (PM2) or container orchestration for server restarts

---

## 37. Known Limitations

| Limitation | Impact | Workaround |
|------------|--------|------------|
| In-app notifications only | No email/SMS alerts | Poll `/notifications` |
| Single currency (USD) | No multi-currency | Hardcoded in models |
| Cloudinary fallback | Local images are only served outside production | Set Cloudinary env vars |
| Stripe required for prod payments | mock-pay dev only | Configure Stripe test/live keys |
| Scheduler interval | State changes may lag during load | Bid validation independently enforces both timestamps |
| Ending-soon job (30 seconds) | Very short auctions may close between checks | Opening alerts run during the transition to live |
| No rate limiting | API vulnerable to abuse | Add express-rate-limit |
| No bid retraction | Bids are final | By design (auction integrity) |
| Expert/admin roles not self-registerable | Must be seeded | Admin creates via DB/seed |
| No pagination on notifications | Max 50 returned | Sufficient for MVP |
| Dispute model unused | No dispute resolution UI | Future feature |

---

## 38. Future Enhancements

### Near-Term (Advanced Stubs → Implementation)

3. **Reviews** — Post-delivery rating flow using `Review` model
4. **Email notifications** — SendGrid/SES on key notification types
5. **Rate limiting** — Protect auth and bid endpoints

### Medium-Term

6. Artist profile pages linked from listings
7. Price history charts from closed auction data
8. Saved searches with notification triggers
9. Admin dispute resolution workflow
10. Comprehensive E2E test suite

### Long-Term (Future Features)

11. Blockchain provenance anchoring
12. Mobile app with push notifications
13. Live video streaming for auction rooms
14. ML-based valuation assist for experts
15. Multi-language / multi-currency marketplace

---

## 39. Important Architecture Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| **Monorepo with separate client/server** | `client/` + `server/` | Independent deploy, clear boundaries, shared nothing |
| **MongoDB over SQL** | Document store | Flexible listing metadata, embedded provenance events, text search |
| **Service layer for auction engine** | `auctionEngine.service.js` | Shared validation and recovery for REST and Socket.IO |
| **Socket.IO over raw WebSockets** | Socket.IO 4 | Rooms, reconnection, fallback transport, auth middleware |
| **JWT + HttpOnly refresh cookie** | Dual token | Balance SPA convenience with XSS mitigation |
| **Cron over setTimeout** | node-cron | Survives server restarts; no in-memory timers lost |
| **State machine for auctions** | Explicit states + transitions | Clear lifecycle, cron targeting, UI labels |
| **Cloudinary for media** | CDN + transformations | Offload storage/bandwidth; local demo storage |
| **Stripe Checkout over Elements** | Hosted payment page | Faster MVP, reduced PCI scope |
| **Audit log on response finish** | Async after 2xx | Only log successful mutations |
| **Schema stubs for advanced features** | Fields exist but unused | Forward-compatible DB design without MVP complexity |
| **Express 5** | Latest stable | Native async error handling, modern middleware |
| **Vite over CRA** | Build tool | Faster HMR, smaller config, ESM native |

---

## 40. Technical Trade-offs

| Trade-off | Chosen | Alternative | Rationale |
|-----------|--------|-------------|-----------|
| **localStorage for access token** | Yes | Memory-only | Survives page refresh; mitigated by short TTL + refresh rotation |
| **Polling-free countdown via 1s socket broadcast** | Yes | Client-side timer only | Prevents clock drift; slight server load |
| **1-minute cron for auction lifecycle** | Yes | Sub-second precision | Simpler, sufficient for art auctions (not HFT) |
| **Single watchlist doc per user** | Yes | Separate watchlist items collection | Fewer queries for "my watchlist" page |
| **Embedded provenance events** | Yes | Separate events collection | Always read together; bounded array size |
| **No Redis for pub/sub** | Yes | Redis adapter for Socket.IO | MVP scale doesn't require multi-instance yet |
| **No message queue for notifications** | Yes | Bull/BullMQ | Synchronous create is fast enough for MVP volume |
| **Local demo images without Cloudinary** | Yes | Fail hard | Developer experience — works out of the box |
| **Manual expert valuation** | Yes | ML pricing | Trust and accuracy over automation in art market |
| **Monolithic server** | Yes | Microservices | Single-process Socket.IO rooms |

---

## 41. Major Challenges

| Challenge | Solution |
|-----------|----------|
| **Concurrent bidding race conditions** | Version-checked auction updates and retryable history writes |
| **Socket + REST bid parity** | Single `auctionEngine.placeBid()` called from both paths |
| **Client clock drift in countdown** | Server broadcasts `serverNow` + `endsAt` every second |
| **Stripe webhook raw body** | Special-case middleware before `express.json()` in `app.js` |
| **Token refresh without page reload** | Interceptor in `client.js` retries on 401 with refresh cookie |
| **Seller verification before listing** | `requireVerifiedSeller` middleware prevents unverified submissions |
| **Reserve price logic** | Checked at close time, not during bidding — standard auction behavior |
| **Auction close idempotency** | State check prevents double-close; order creation checks existing |
| **Dev without external services** | MongoDB demo images, mock-pay, optional Stripe |

---

## 42. Interview Explanation

### 30-Second Elevator Pitch

> "Relique is a MERN-stack online auction house for art and antiques. Sellers submit items with provenance documentation; experts provide valuations; admins approve and schedule timed auctions. Buyers bid in real-time via Socket.IO with server-validated increments and reserve prices. Buyers can set private maximums, and late bids can extend the deadline. Confirmed payment completes the sale."

### 2-Minute Technical Walkthrough

1. **Frontend:** React SPA with Vite and Tailwind. Context providers manage auth and Socket.IO. The auction room subscribes to bid events and falls back to REST if disconnected.

2. **Backend:** Express 5 REST API with a dedicated auction engine service. A conditional MongoDB write commits the price and pending bid together. History and alerts can be safely retried.

3. **Real-time:** Socket.IO rooms per auction. Server-authoritative countdown prevents clock cheating. Cron jobs open/close auctions independently of client connections.

4. **Trust layer:** Expert valuations and provenance timelines are first-class data models, not afterthoughts. Admin approval gates protect marketplace quality.

5. **Payments:** Stripe Checkout with webhook confirmation. Order state machine mirrors auction post-sale states through fulfillment.

6. **Security:** JWT with refresh rotation, RBAC on every sensitive route, audit logging on admin mutations, self-bid prevention.

### Architecture Diagram (Interview Whiteboard)

```
[React Client] ←→ [Express REST + Socket.IO] ←→ [MongoDB]
                        ↕                ↕
                  [Cloudinary]      [Stripe]
                        ↕
                  [node-cron jobs]
```

---

## 43. Likely Interview Questions and Answers

### General

**Q: What problem does Relique solve?**  
A: It unifies art/antique consignment, expert authentication, live timed auctions, and post-sale fulfillment into one trusted platform — replacing fragmented offline auction house workflows.

**Q: Why MERN?**  
A: MongoDB handles heterogeneous listing documents and embedded provenance naturally. Express is lightweight for REST + webhook endpoints. React delivers the interactive auction room. Node.js shares language with frontend and handles Socket.IO natively.

### Authentication

**Q: How does authentication work?**  
A: Dual JWT strategy — 15-minute access token in localStorage for API/Socket calls, 7-day refresh token in HttpOnly cookie. On 401, the client silently refreshes. Refresh tokens are hashed (SHA-256) in the database and rotated on each refresh. Logout clears the hash.

**Q: Why not store everything in cookies?**  
A: Access tokens in localStorage enable Socket.IO auth via handshake. Refresh in HttpOnly cookie protects the long-lived token from XSS. Short access TTL limits exposure.

### Real-Time Bidding

**Q: How do you prevent race conditions in bidding?**  
A version check lets one bid commit at a time. Competing bidders reload the auction and must still meet the new minimum. Pending bid details are stored with the price for recovery.

**Q: What happens if Socket.IO disconnects?**  
A: The auction room falls back to REST (`POST /auctions/:id/bids`). On reconnect, `auction:join` sends a fresh snapshot. Bids placed via REST go through the same engine, so state stays consistent.

**Q: Why server-side countdown instead of client timer?**  
A: Client clocks can drift or be manipulated. Broadcasting `serverNow` and `endsAt` every second keeps all viewers synchronized to authoritative server time.

### Auction Logic

**Q: Explain the auction state machine.**  
Admins publish drafts as scheduled auctions. The worker opens bidding, then closes each auction as unsold or awaiting payment. Payment completes the order.

**Q: How does reserve price work?**  
A: Bidding proceeds regardless of reserve. At close, if `currentBid >= reservePrice` (or no reserve set), the item sells. Otherwise it goes UNSOLD. `reserveMet` flag updates live as bids come in for UI display.

**Q: How is the minimum next bid calculated?**  
A: If no bids yet, minimum is `startPrice`. Otherwise, `currentBid + minIncrement`. Implemented as instance method `getMinNextBid()` on the Auction model.

### Database

**Q: Why embed provenance events instead of a separate collection?**  
A: Events are always displayed as a listing's timeline, bounded in count, and updated incrementally with `$push`. Embedding avoids joins and matches access patterns.

**Q: What indexes are most critical?**  
A: `{ state: 1, endTime: 1 }` on auctions for cron jobs. `{ auctionId: 1, placedAt: -1 }` on bids for history. Text index on listings for search. Unique indexes preventing duplicate auctions/orders per listing/auction.

### Payments

**Q: How does Stripe integration work?**  
A: Winner gets an order with `pending_payment`. Checkout creates a Stripe Session with order metadata. On webhook `checkout.session.completed`, order status → paid, payment record updated, auction → PAID, notifications sent. Dev mode has mock-pay bypass.

**Q: Why Stripe Checkout instead of Payment Intents/Elements?**  
A: Faster integration, Stripe handles PCI compliance for the payment form, and webhook confirmation is reliable for async fulfillment triggers.

### Security

**Q: How do you prevent a seller from bidding on their own item?**  
A: Server-side check: `auction.sellerId === bidderId` throws `SELF_BID` error. Enforced in the auction engine regardless of client.

**Q: What audit trail exists?**  
A: `auditLog` middleware logs actor, action, entity, metadata, IP, and user agent on successful mutations — listing approvals, bid placement, auction scheduling, seller verification.

### Scalability

**Q: How would you scale this for 10,000 concurrent bidders?**  
A: Short-term: Redis adapter for Socket.IO horizontal scaling, connection pooling for MongoDB, rate limiting on bid endpoints. Medium-term: dedicated bid processing queue, read replicas for auction snapshots, CDN for static assets. Measure contention and retry rates before increasing capacity.

**Q: Why no Redis currently?**  
A: MVP targets single-server deployment. The server uses local Socket.IO rooms and conditional MongoDB updates. Schema and engine design don't preclude adding Redis later.

### Testing

**Q: What's your testing strategy?**  
A: Jest tests for auth API and auction engine (the highest-risk logic). Socket.IO uses a real test client. Stripe checkout requires separate sandbox verification. Auction engine tests cover bid validation, self-bid rejection, concurrent bids, and reserve-based close outcomes.

### Design Decisions

**Q: Why schema stubs for advanced features?**  
A: Forward-compatible database design. Auction settings control automatic bids and anti-sniping. Keeps MVP scope focused while documenting intent.

**Q: What would you implement next?**  
A: Email notifications (engagement), and rate limiting (security). All have clear extension points in the existing codebase.

---

## Appendix A: Major Feature Deep-Dives

### A.1 Real-Time Bidding

| Layer | File(s) |
|-------|---------|
| Feature | Live timed bidding with instant updates |
| User flow | Login → `/auctions/:id` → enter amount → Bid → see history update |
| Frontend | `AuctionRoomPage.jsx`, `SocketContext.jsx`, `BidHistory.jsx`, `CountdownTimer.jsx` |
| API | `POST /auctions/:id/bids` (REST fallback) |
| Business logic | `auctionEngine.service.js` → `placeBid()`, `getAuctionSnapshot()` |
| Database | `auctions`, `bids` collections |
| Real-time | `bid:place`, `bid:placed`, `bid:accepted`, `bid:rejected`, `auction:countdown`, `auction:ended` |

### A.2 Listing Submission & Approval

| Layer | File(s) |
|-------|---------|
| Feature | Seller consignment with admin quality gate |
| User flow | Create draft → upload images → add provenance → submit → admin review → approve |
| Frontend | `SellerSubmitPage.jsx`, `SellerDashboardPage.jsx`, `AdminDashboardPage.jsx` |
| API | `POST /listings`, `POST /listings/:id/submit`, `PATCH /admin/listings/:id/approve` |
| Business logic | Status transitions in `listing.controller.js`, `admin.controller.js` |
| Database | `listings`, `documents`, `provenancerecords` |
| Real-time | None |

### A.3 Expert Valuation

| Layer | File(s) |
|-------|---------|
| Feature | Professional appraisal before auction |
| User flow | Admin assigns expert → expert reviews → submits valuation → admin approves |
| Frontend | `ExpertAssignmentsPage.jsx`, `ListingDetailPage.jsx` |
| API | `GET /valuations/assignments`, `POST /valuations`, `POST /valuations/listing/:id/terms` |
| Business logic | `valuation.controller.js`, `admin.controller.js` |
| Database | `valuations`, `listings` (estimatedValue, status) |
| Real-time | None |

### A.4 Watchlist & Ending-Soon Alerts

| Layer | File(s) |
|-------|---------|
| Feature | Save items and get ending-soon notifications |
| User flow | Browse → add to watchlist → receive alert when auction ending |
| Frontend | `WatchlistPage.jsx`, `ListingDetailPage.jsx` |
| API | `POST /watchlist/add`, `GET /watchlist` |
| Business logic | `watchlist.controller.js`, cron in `auctionJobs.js` (5-min ending-soon check) |
| Database | `watchlists`, `notifications` |
| Real-time | None (notification created server-side, visible on next fetch or `notification:new` if connected) |

### A.5 Orders & Stripe Payment

| Layer | File(s) |
|-------|---------|
| Feature | Post-auction payment and fulfillment |
| User flow | Win → Orders → Pay (Stripe) → Seller ships → Buyer confirms |
| Frontend | `OrdersPage.jsx` |
| API | `POST /orders/:id/checkout`, webhook, `POST /orders/:id/shipping`, `POST /orders/:id/confirm-delivery` |
| Business logic | `order.service.js` |
| Database | `orders`, `payments`, `shippingrecords` |
| Real-time | None |

---

## Appendix B: Listing Status Flow

```mermaid
stateDiagram-v2
    draft --> submitted: Seller submits
    submitted --> expert_review: Admin assigns expert
    expert_review --> seller_review: Expert submits valuation
    seller_review --> negotiating: Seller requests changes
    negotiating --> seller_review: Admin responds
    seller_review --> withdrawn: Seller withdraws
    negotiating --> withdrawn: Seller withdraws
    seller_review --> pending_approval: Seller accepts
    pending_approval --> approved: Admin approves
    pending_approval --> rejected: Admin rejects
    submitted --> approved: Admin approves (skip expert)
    submitted --> rejected: Admin rejects
    approved --> in_auction: Auction scheduled
    in_auction --> sold: Auction won
    in_auction --> unsold: Reserve not met
```

---

## Appendix C: Quick Reference Commands

```bash
npm run install:all   # Install root + server + client dependencies
npm run dev           # Start client (5173) + server (5000)
npm run seed          # Reset and seed demo data
npm test              # Run server Jest tests
docker-compose up     # Start full stack in containers
```

---

*This document reflects the codebase as of 2026-08-29. For development progress tracking, see `PROJECT_PROGRESS.md`.*
