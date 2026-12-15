# Relique — Development Progress

**Portfolio revision in progress** — The original checklist below records the initial prototype.

### December 16, 2026

- Reviewed 17 public and signed-in views in Chrome at 375px and 1280px. Fixed mobile navigation, auction results, countdown contrast, gallery controls and unavailable pages. The browser journey now checks mobile bidding and the invoice link after closing. Seeded placeholder URLs use local illustrations. No existing database reset is needed.

- Sellers can resume drafts, revise rejected submissions and relist unsold lots. All 35 server tests passed, including concurrent relisting and access checks. The four-role Chrome journey verified draft recovery with a photo through simulated payment.

- Optional provider settings now default to blank. The four-role browser test uploads a PNG in demo mode and checks that the expert can decode the saved image. Only verified sellers or admins can upload, and listing attachments are locked during review.

- Added `npm run test:journey` for the complete four-role workflow in Chrome, including negotiation, timed opening and closing, proxy bidding, a single invoice and simulated checkout. Fixed the first-visit session check to return 401 when no refresh token exists.

- Watchlists now follow items into scheduled auctions and link directly to their rooms. In-app alerts cover opening and the last 15 minutes, with a live unread count. Two Chrome sessions verified recipient isolation, duplicate prevention, navigation and removal.

- Proxy bidding lets bidders set private ceilings. Equal ceilings favour earlier bids. Verified automatic defense, private limit increases, reload and takeover in two Chrome sessions.

- Anti-sniping is enabled by default for new auctions. Admins can disable it before opening. Each accepted late bid restores two minutes and preserves the original closing time.

- Concurrent bids use version-checked writes, cent-based minimum increments and a recoverable bid record. The current leader cannot raise their own manual bid.
- Socket and HTTP requests share a bid reference. A lost acknowledgement can be retried without duplicating a bid or alert.
- Tests cover equal-price races, 12 simultaneous bidders, retry conflicts, interrupted writes and a live Socket.IO client. Two isolated Chrome sessions verified the leading bidder, outbid feedback, reload and a deliberately dropped acknowledgement.

- Admins can save a private draft, recover it after a reload, publish it, and revise its schedule before bidding opens. The seller’s accepted prices stay fixed.
- The scheduler checks for due auctions at startup and every second. It retries interrupted listing, invoice and winner notification updates.
- Chrome verification covered draft recovery, publication, rescheduling in Asia/Kolkata, UTC storage and the upcoming auction room using an isolated database.

### December 15, 2026

- Buyers can request selling access from their profile. Admins can approve or reject with a reason. Rejected applicants can reapply.
- Sellers retain buying access, including watchlists and purchases. Admin bidding is disabled.
- The dashboard lists submitted items, expert assignments and pending approvals. An expert valuation must precede approval.
- API integration coverage follows a buyer through rejection, reapplication, verification, submission, expert review and approval.
- Sellers can accept, negotiate or withdraw after valuation. Admins can return revised terms. Approval and scheduling require accepted prices.
- API tests cover direct acceptance, withdrawal, counteroffers, authorization, stale responses and scheduling.
- The portfolio scope excludes shipping, delivery, disputes, returns and refunds. Payment confirmation completes the order and auction. Buyers and sellers keep their invoice history.

### Original prototype

**Last Updated:** 2026-08-29

---

## Phase Status

| Phase | Name | Status | % |
|-------|------|--------|---|
| 1 | Foundation | Complete | 100 |
| 2 | Authentication & Roles | Complete | 100 |
| 3 | Marketplace & Listings | Complete | 100 |
| 4 | Auction Engine | Complete | 100 |
| 5 | Real-Time Bidding | Complete | 100 |
| 6 | Valuation & Provenance | Complete | 100 |
| 7 | Orders & Payments | Complete | 100 |
| 8 | Notifications | Complete | 100 |
| 9 | Admin & Audit | Complete | 100 |
| 10 | Testing | Complete | 100 |
| 11 | Deployment | Complete | 100 |
| 12 | Advanced Stubs | Complete | 100 |

---

## MVP Feature Checklist

- [x] 1. Authentication and JWT
- [x] 2. Role-based authorization
- [x] 3. Buyer / Seller / Expert / Admin roles
- [x] 4. User profiles
- [x] 5. Artwork and antique listings
- [x] 6. Multiple image/document uploads
- [x] 7. Search and filtering
- [x] 8. Seller item submission
- [x] 9. Admin listing approval
- [x] 10. Expert valuation
- [x] 11. Provenance timeline
- [x] 12. Timed auctions
- [x] 13. Starting price
- [x] 14. Reserve price
- [x] 15. Minimum bid increment
- [x] 16. Secure server-side bid validation
- [x] 17. Bid history
- [x] 18. Real-time bidding using Socket.IO
- [x] 19. Auction countdown
- [x] 20. Auction closing
- [x] 21. Winner selection
- [x] 22. Watchlist
- [x] 23. Outbid and auction notifications
- [x] 24. Orders and invoices
- [x] 25. Stripe payment integration
- [x] 26. Shipping/order tracking
- [x] 27. Admin dashboard
- [x] 28. Audit logs

---

## ADVANCED Features (Designed, Not Implemented)

- [x] Automatic bidding with private limits
- [x] Anti-sniping auction extensions
- [ ] Live auction rooms — schema stub `liveRoomEnabled`
- [ ] Auctioneer controls
- [ ] Artist profiles — `ArtistProfile` model stub
- [ ] Price-history analytics
- [ ] Personalized recommendations
- [ ] Collection management
- [ ] Reviews and ratings — `Review` model stub
- [ ] Saved searches
- [ ] Email/SMS notifications
- [ ] Fraud/anomaly detection
- [ ] AI-assisted valuation
- [ ] Similar artwork recommendations

---

## FUTURE Features (Not Started)

- [ ] Blockchain-backed provenance
- [ ] Mobile application
- [ ] Video/audio auction streaming
- [ ] Sophisticated ML valuation
- [ ] Computer-vision authenticity
- [ ] Multi-language
- [ ] Multi-currency
- [ ] Virtual exhibitions

---

## Session Log

| Date | Phase | Completed | Notes |
|------|-------|-----------|-------|
| 2026-08-29 | 1–12 | Full MVP | Initial implementation from empty repo |

---

## How to Continue Development

1. Check unchecked items above for next work
2. Read `PROJECT_DOCUMENTATION.md` for architecture context
3. Run `npm run dev` from root to start client + server
4. Run `npm run seed` to reset demo data
5. Run `npm test` for server tests

---

## Quick Commands

```bash
npm run install:all   # Install all dependencies
npm run dev           # Start client + server
npm run seed          # Seed demo data
npm test              # Run server tests
```
