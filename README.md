# Relique

**Online Auction House for Art & Antiques** — a MERN portfolio project with seller-approved valuations, timed auctions, automatic bids, rolling extensions and payment confirmation.

## Quick Start

```bash
# Install dependencies
npm run install:all

# Copy environment files
cp server/.env.example server/.env
cp client/.env.example client/.env

# Start MongoDB (or use Docker)
docker compose up mongo -d

# Reset example data only in a disposable demo database
npm run seed

# Start development servers
npm run dev
```

- **Client:** http://localhost:5173
- **API:** http://localhost:5000/api/v1/health

## Restart an existing installation

From the repository root, make sure MongoDB is running, then run `npm run dev`. Keep your existing environment files and database. Running `npm run seed` resets demo data.

On macOS with Homebrew MongoDB, if MongoDB is stopped, run `mongod --config "$(brew --prefix)/etc/mongod.conf" --fork`. If macOS is using port 5000, set `PORT=5001` in `server/.env` and use these values in `client/.env` before starting the app.

```dotenv
VITE_API_URL=http://localhost:5001/api/v1
VITE_SOCKET_URL=http://localhost:5001
```

Check http://localhost:5173/api/v1/health for a successful API response through the development proxy. If only the frontend is running, start the API with `npm run dev --prefix server` from the repository root.

## Local demo mode

Leave the optional Stripe and Cloudinary variables blank. In development, attached listing images are stored in MongoDB and available by their image URL. Use public artwork photos only. Unattached images expire after one day. Supporting documents require Cloudinary. The winner can select **Simulate payment** in Orders when Stripe is unconfigured. Production disables demo images and simulated payment.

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

## Browser verification

Run `npm run test:journey` after installing project dependencies. This uses installed Google Chrome or a Chromium executable specified by `CHROME_PATH`. The first run may download a MongoDB test binary.

The check builds the client in a temporary directory, starts a local API with a disposable database and opens separate seller, admin, expert and buyer sessions. It covers registration, review, price negotiation, publication, timed opening and closing, a private maximum bid and simulated payment. It checks the invoice amount and both order views. The test uses a fixed deadline to keep the run short. It does not seed your development database or contact Stripe.

## License

MIT
