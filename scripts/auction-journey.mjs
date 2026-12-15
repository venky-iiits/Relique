// Exercise the production client against a disposable local API and database.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const requireServer = createRequire(new URL('../server/package.json', import.meta.url));
const { MongoMemoryServer } = requireServer('mongodb-memory-server');
const { Server } = requireServer('socket.io');
const express = requireServer('express');
const mongoose = requireServer('mongoose');
const bcrypt = requireServer('bcryptjs');
const dist = await mkdtemp(join(tmpdir(), 'relique-journey-'));
let db, server, browser, sockets, timer;
const failures = [];
const password = 'Test-' + randomUUID();
const title = 'Harbour at Dawn';
const email = role => role + '@example.org';
const click = (page, name) => page.getByRole('button', { name, exact: true }).click();
const visible = (page, text) => page.getByText(text, { exact: true }).first().waitFor();

try {
  db = await MongoMemoryServer.create();
  Object.assign(process.env, {
    NODE_ENV: 'test', MONGODB_URI: db.getUri(), JWT_ACCESS_SECRET: randomUUID(),
    JWT_REFRESH_SECRET: randomUUID(), STRIPE_SECRET_KEY: '', CLOUDINARY_CLOUD_NAME: '',
  });
  await mongoose.connect(db.getUri());
  const { default: app } = await import('../server/src/app.js');
  const { User } = await import('../server/src/models/User.js');
  const { Order } = await import('../server/src/models/Order.js');
  const { Auction } = await import('../server/src/models/Auction.js');
  const { registerAuctionSockets } = await import('../server/src/sockets/auction.socket.js');
  const { runAuctionCycle } = await import('../server/src/jobs/auctionJobs.js');
  const passwordHash = await bcrypt.hash(password, 4);
  await User.create(['admin', 'expert'].map(role => ({
    role, email: email(role), passwordHash, profile: { firstName: role },
  })));

  const host = express();
  host.use((req, res, next) => req.path.startsWith('/api/') ? app(req, res) : next());
  host.use(express.static(dist));
  host.use((_req, res) => res.sendFile(join(dist, 'index.html')));
  server = host.listen(0, '127.0.0.1');
  await once(server, 'listening');
  sockets = new Server(server);
  registerAuctionSockets(sockets);
  const origin = 'http://127.0.0.1:' + server.address().port;
  execFileSync(process.execPath, [process.env.npm_execpath, 'run', 'build', '--prefix', 'client', '--', '--outDir', dist], {
    env: { ...process.env, NODE_ENV: 'production', VITE_API_URL: '/api/v1', VITE_SOCKET_URL: origin },
  });
  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });

  async function account(role) {
    const page = await browser.newPage({ timezoneId: 'UTC' });
    page.setDefaultTimeout(8000);
    page.on('pageerror', error => failures.push(error.message));
    page.on('response', response => {
      if (response.status() >= 500) failures.push(response.status() + ' ' + response.url());
    });
    await page.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
    const register = ['buyer', 'seller'].includes(role);
    await page.goto(origin + (register ? '/register' : '/login'));
    if (register) {
      await page.locator('form input').nth(0).fill(role);
      await page.locator('form input').nth(1).fill('Demo');
      await page.locator('form select').selectOption(role);
    }
    await page.locator('input[type=email]').fill(email(role));
    await page.locator('input[type=password]').fill(password);
    await page.locator('form button[type=submit]').click();
    await page.waitForURL(origin + '/');
    return page;
  }

  const [seller, admin, expert, buyer] = await Promise.all(['seller', 'admin', 'expert', 'buyer'].map(account));
  await admin.goto(origin + '/admin');
  await click(admin, 'Verify seller');
  await visible(admin, 'Seller verified');
  await seller.goto(origin + '/seller/dashboard');
  await seller.getByText('Submit New Item').click();
  await seller.locator('form input').first().fill(title);
  await seller.locator('form textarea').fill('Oil on canvas, signed and dated.');
  const fixture = await seller.locator('h1').screenshot({ type: 'png' });
  await seller.locator('input[type=file]').setInputFiles({ name: 'lot.png', mimeType: 'image/png', buffer: fixture });
  await click(seller, 'Save draft');
  await seller.getByText('Resume draft', { exact: true }).click();
  await seller.locator('img[alt="Saved listing"]').first().evaluate(img => img.decode());
  assert.equal(await seller.locator('form input').first().inputValue(), title);
  await click(seller, 'Submit for Review');
  await visible(seller, title);
  await admin.reload();
  await admin.getByLabel('Expert for ' + title).selectOption({ index: 1 });
  await click(admin, 'Assign expert');
  await visible(admin, 'Expert assigned');
  console.log('PASS registration, verification, submission and assignment');

  await expert.goto(origin + '/expert/assignments');
  await expert.getByText(title, { exact: true }).click();
  await expert.locator('img[src*="/demo-images/"]').first().evaluate(img => img.decode());
  await expert.locator('input[type=number]').nth(0).fill('100');
  await expert.locator('input[type=number]').nth(1).fill('200');
  await expert.locator('textarea').first().fill('Stable surface, no repairs.');
  await click(expert, 'Submit Valuation');
  await visible(expert, 'Valuation submitted successfully');
  await seller.reload();
  await seller.getByText('Request different prices').click();
  await seller.locator('[name=reserve]').fill('120');
  await click(seller, 'Send request');
  await visible(seller, 'Waiting for the admin to respond to your request.');
  await admin.reload();
  await admin.locator('[name=reserve]').fill('110');
  await click(admin, 'Send offer for acceptance');
  await visible(admin, 'Offer sent to seller');
  await seller.reload();
  await click(seller, 'Accept these prices');
  await visible(seller, 'Terms accepted. Awaiting final approval.');
  await admin.reload();
  await click(admin, 'Approve');
  await visible(admin, 'Listing approved');
  console.log('PASS valuation, negotiation, seller consent and final approval');

  await admin.getByLabel('Approved listing').selectOption({ label: title });
  const now = Date.now();
  const local = delay => new Date(now + delay).toISOString().slice(0, 19).replace(/:00$/, '');
  await admin.getByLabel('Opening time').fill(local(5000));
  await admin.getByLabel('Closing time').fill(local(17000));
  // Use a fixed close so the smoke test does not wait for a two-minute extension.
  await admin.getByLabel(/Reset the clock/).uncheck();
  await click(admin, 'Create and schedule');
  await visible(admin, 'Schedule published.');
  timer = setInterval(() => runAuctionCycle().catch(err => failures.push(err.message)), 500);
  await buyer.setViewportSize({ width: 375, height: 812 });
  await click(buyer, 'Menu');
  await buyer.locator('nav a[href="/auctions"]').click();
  await buyer.waitForURL(origin + '/auctions');
  const fitsPhone = async () => assert.ok(await buyer.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await fitsPhone();
  await buyer.getByText('Upcoming', { exact: false }).first().click();
  await buyer.getByText(title, { exact: true }).click();
  await visible(buyer, 'Opening price');
  await buyer.getByLabel('Bid automatically').check();
  await fitsPhone();
  await buyer.getByLabel('Private maximum (USD)').fill('180');
  await click(buyer, 'Set maximum');
  await visible(buyer, 'You are the highest bidder.');
  await visible(buyer, 'Your private maximum · $180.00');
  console.log('PASS scheduling, automatic opening and proxy bid');

  await buyer.getByText('Complete checkout', { exact: true }).waitFor({ timeout: 22000 });
  await buyer.getByText('Complete checkout', { exact: true }).click();
  await click(buyer, 'Simulate payment');
  await visible(buyer, 'completed');
  await seller.goto(origin + '/orders');
  await visible(seller, 'completed');
  const orders = await Order.find();
  assert.equal(orders.length, 1);
  assert.equal(orders[0].amount, 110);
  assert.equal(orders[0].status, 'completed');
  assert.equal((await Auction.findById(orders[0].auctionId)).state, 'COMPLETED');
  await buyer.goto(origin + '/');
  await buyer.getByText('View Past Auctions', { exact: true }).click();
  await buyer.getByText(title, { exact: true }).click();
  await visible(buyer, 'Final price');
  await visible(buyer, 'View invoice');
  await fitsPhone();
  assert.equal(await buyer.getByText('Time remaining').count(), 0);
  assert.equal(await buyer.getByLabel('Bid automatically').count(), 0);
  console.log('PASS mobile menu, live bidding layout and completed auction results');
  assert.deepEqual(failures, []);
  console.log('PASS timed close, one invoice at the agreed reserve, demo payment and both order views');
} finally {
  clearInterval(timer);
  await browser?.close();
  server?.closeAllConnections();
  await sockets?.close();
  server?.close();
  await mongoose.disconnect();
  await db?.stop();
  await rm(dist, { recursive: true, force: true });
}
