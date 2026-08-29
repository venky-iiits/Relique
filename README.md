# Relique

**Online Auction House for Art & Antiques** — a production-quality MERN full-stack application with real-time bidding, expert valuations, provenance tracking, and Stripe payments.

## Quick Start

```bash
# Install dependencies
npm run install:all

# Copy environment files
cp server/.env.example server/.env
cp client/.env.example client/.env

# Start MongoDB (or use Docker)
docker compose up mongo -d

# Seed demo data
npm run seed

# Start development servers
npm run dev
```

- **Client:** http://localhost:5173
- **API:** http://localhost:5000/api/v1/health

## Demo Accounts

| Role | Email | Password |
|------|-------|----------|
| Admin | admin@relique.demo | Demo123! |
| Seller | seller@relique.demo | Demo123! |
| Expert | expert@relique.demo | Demo123! |
| Buyer | buyer@relique.demo | Demo123! |

## Documentation

- **[PROJECT_DOCUMENTATION.md](./PROJECT_DOCUMENTATION.md)** — Complete architecture, API, workflows, and interview guide
- **[PROJECT_PROGRESS.md](./PROJECT_PROGRESS.md)** — Development progress tracker and continuation checklist

## Tech Stack

- **Frontend:** React, Vite, Tailwind CSS, Socket.IO Client
- **Backend:** Node.js, Express, Mongoose, Socket.IO
- **Database:** MongoDB
- **Storage:** Cloudinary
- **Payments:** Stripe

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start client + server |
| `npm run seed` | Seed demo data |
| `npm test` | Run server tests |
| `docker compose up` | Full stack with Docker |

## License

MIT
