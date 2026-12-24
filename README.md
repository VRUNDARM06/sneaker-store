# Sneaker Store

A full-stack online sneaker store built with Next.js and Supabase. Customers can browse products, choose a color and size, pay with UPI, Cash on Delivery or (in test mode) fake card, net banking, wallet, QR and Pay Later payments, and download a GST-style invoice.

> **Use test mode only.** Card, net banking, wallet, QR and Pay Later are **fake**: they mark an order paid without any money moving. UPI goes through the self-hosted [YouPI-PG](https://github.com/youpi-pg/YouPI-PG) gateway, which describes itself as an experimental research project, so run it locally or use the included mock gateway. One database switch turns the fake payments off (see [Payments](#payments)). The invoice shows a "SAMPLE INVOICE" banner until a valid GSTIN is entered in the `store_settings` table.

## Key Features

- **Accounts:** registration with password rules (minimum 8 characters with an uppercase letter, a lowercase letter, a number and a symbol), login, forgot and reset password, profile editing, account deletion. Logout is available from the profile page.
- **Shop:** search box (by name, brand or type), category filter and sorting (price low to high, price high to low, highest discount, bestseller).
- **Product pages:** color and size selection, stock warnings, and a photo gallery for each color.
- **Cart:** quantity controls (maximum 10 per item), stock checks and a live item count in the navigation bar.
- **Checkout:**
  - Saved delivery addresses, with the option to add a different one.
  - PIN code lookup that fills in city, state and district (data from the India Post service).
  - 10% first-order discount, applied automatically (coupon `FIRST10`).
  - Repeat-order protection: a double click, a repeated request or a second tab can never create two orders for one payment attempt.
- **Payments:** UPI through the YouPI-PG gateway, Cash on Delivery, and test-only fake payments (card, net banking, wallet, QR code that is paid by scanning, and Pay Later). A UPI order waits for payment (held for 15 minutes), is marked paid only when the gateway confirms the money against the bank statement, and gets its invoice number only then. The fake payments are guarded by one switch in the database.
- **Orders:** order history, order confirmation page, and a printable GST-style tax invoice (CGST and SGST, or IGST) with consecutive invoice numbers per financial year.
- **Security:** row level security on every table, least-privilege database permissions, server-side validation inside database functions, rate limits on orders, payment attempts, addresses and cart size, and HTTP security headers.
- **Shoe finder chat:** an AI assistant (Claude) that searches the real product list and answers questions such as "white running shoes under 5,000 in size 8". Only logged-in customers can use it, and usage is limited per person.
- **Other:** privacy policy and terms pages, custom 404 and error pages, page-view analytics (`@vercel/analytics`), responsive layout with a retro visual theme.

## Technology Stack

| Area                                 | Technology                                                                  |
| ------------------------------------ | --------------------------------------------------------------------------- |
| Framework                            | Next.js 16 (App Router, Turbopack)                                          |
| UI library                           | React 19                                                                    |
| Language                             | TypeScript                                                                  |
| Styling                              | Tailwind CSS 4                                                              |
| Fonts                                | `next/font` (Alfa Slab One, Courier Prime)                                  |
| Backend, database and authentication | Supabase (PostgreSQL, Auth, Storage)                                        |
| Client libraries                     | `@supabase/supabase-js`, `@supabase/ssr`                                    |
| AI                                   | Anthropic API (`@anthropic-ai/sdk`), model `claude-haiku-5-5` by default    |
| Payments                             | YouPI-PG gateway (self-hosted, UPI), signed webhooks verified on the server |
| Other libraries                      | `qrcode.react`, `@vercel/analytics`                                         |
| Tooling                              | ESLint, npm                                                                 |

## Project Structure

```text
sneaker-store/
├── app/
│   ├── api/chat/route.ts            # shoe finder chat endpoint
│   ├── api/pincode/[pin]/route.ts   # PIN code lookup endpoint
│   ├── api/youpi/webhook/route.ts   # receives signed payment messages from the gateway
│   ├── cart/page.tsx
│   ├── checkout/page.tsx            # address, PIN lookup, payment popup
│   ├── forgot-password/page.tsx
│   ├── invoice/[id]/page.tsx        # GST-style tax invoice
│   ├── login/page.tsx
│   ├── order-success/[id]/page.tsx
│   ├── orders/page.tsx
│   ├── pay/[id]/page.tsx            # opened by the phone that scans the test QR code
│   ├── privacy/page.tsx
│   ├── product/[id]/page.tsx
│   ├── profile/page.tsx
│   ├── register/page.tsx
│   ├── reset-password/page.tsx
│   ├── shop/page.tsx
│   ├── terms/page.tsx
│   ├── welcome/page.tsx
│   ├── error.tsx
│   ├── global-error.tsx
│   ├── not-found.tsx
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx                     # home page
├── components/
│   ├── DeleteAccount.tsx
│   ├── ChatWidget.tsx               # floating shoe finder chat
│   ├── Footer.tsx
│   ├── LegalPage.tsx
│   ├── PaymentPopup.tsx             # payment methods, card checks, test QR code
│   ├── Navbar.tsx
│   ├── PasswordRules.tsx
│   ├── ProductCard.tsx
│   ├── ProductDetail.tsx
│   ├── ProductOptions.tsx
│   ├── ShopGrid.tsx
│   └── YoupiPay.tsx                 # opens the gateway's payment window
├── lib/
│   ├── chat.ts                      # chat instructions, input checks, tool-use loop
│   ├── chatTools.ts                 # product search the assistant can use
│   ├── gst.ts                       # GST calculation, state codes, GSTIN check
│   ├── password.ts                  # password rules
│   ├── pincode.ts                   # PIN code parsing, cache, retries with backoff, circuit breaker
│   ├── usePincodeLookup.ts          # React hook used by the checkout page
│   ├── uuid.ts                      # random id for each checkout attempt
│   ├── orderStatus.ts               # labels and rules for each order status
│   ├── youpiClient.ts               # opens the gateway's payment window
│   ├── youpiWebhook.ts              # checks and reads the gateway's signed messages
│   └── supabase/
│       ├── client.ts                # browser client
│       └── server.ts                # server client
├── scripts/
│   ├── fit-photos.mjs               # resizes, centres and whitens product photos before upload
│   ├── whiten-backdrop.mjs          # turns a plain light photo backdrop white (used by fit-photos)
│   ├── remove-background-ai.mjs     # optional AI cutout for dark or busy backdrops (used by fit-photos)
│   └── mock-youpi-gateway.mjs       # local stand-in for the payment gateway (testing only)
├── supabase/
│   ├── migrations/                  # changes for a database that already exists
│   ├── schema.sql                   # tables, security, functions, storage bucket
│   └── seed.sql                     # sample products and sizes
├── .env.local                       # your local settings (not committed)
├── next.config.ts
├── package.json
└── tsconfig.json
```

### Server endpoints

| Method | Path                 | Description                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------ | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/api/chat`          | Shoe finder chat. Needs a logged-in customer. Takes `{ "messages": [{ "role": "user", "content": "..." }] }` (up to 12 messages of 500 characters) and returns `{ "reply": "...", "products": [...] }`. Returns 401 when logged out, 429 over the usage limit and 503 when no API key is set.                                                                                                                                                            |
| POST   | `/api/youpi/webhook` | Receives payment messages from the YouPI-PG gateway. The signature is checked on the exact bytes received (and the signed timestamp when present), then a database function ignores repeats, checks the order and the amount, and only marks an order paid for a `RECONCILED` message. Returns 401 for a bad signature, 400 for an unreadable message, 413 when too large, 503 when not set up and 500 when the database fails (so the gateway retries). |
| GET    | `/api/pincode/{pin}` | Looks up a 6-digit PIN code through `api.postalpincode.in` and returns the district, state and post offices. Results are cached. Failed calls are retried up to twice with exponential backoff, and after three failed lookups in a row the service is left alone for 30 seconds (circuit breaker). Invalid codes return status 400 and unknown codes 404. An unavailable service returns 503, with a `Retry-After` header while it is paused.           |

## Prerequisites

- Node.js 20.9 or later (Next.js 16 requirement). The project was developed with Node.js 24.19.0 and npm 12.0.2.
- Git
- A free [Supabase](https://supabase.com) account
- An Anthropic API key, only if you want the shoe finder chat (usage is billed by Anthropic)

## Installation and Setup

1. Get the code:

   ```bash
   git clone <repository-url>
   cd sneaker-store
   ```

2. Install the dependencies:

   ```bash
   npm install
   ```

3. Create a Supabase project and set up the database (see [Database Setup](#database-setup)).

4. Create the `.env.local` file (see [Environment Configuration](#environment-configuration)).

## Environment Configuration

Create a file named `.env.local` in the project root (next to `package.json`) with these two lines:

```env
NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<your-supabase-publishable-key>
```

| Variable                        | Description                                                          | Where to find it                                                          |
| ------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | Your Supabase project URL                                            | Supabase dashboard: **Project Settings** → **Data API** → **Project URL** |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | The publishable (anon) key. It is designed to be used in the browser | Supabase dashboard: **Project Settings** → **API Keys**                   |

Optional, for the shoe finder chat:

```env
ANTHROPIC_API_KEY=<your-anthropic-api-key>
ANTHROPIC_MODEL=claude-haiku-5-5
```

| Variable                   | Description                                                                                                                                                                                                |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_CHAT_ENABLED` | Set to `true` to show the shoe finder button. Without it the chat is hidden (it uses the paid Anthropic service)                                                                                           |
| `ANTHROPIC_API_KEY`        | Your Anthropic API key. It is a secret: it is only used on the server, so never add `NEXT_PUBLIC_` to its name. Without it the chat answers that it is not set up and the rest of the store works normally |
| `ANTHROPIC_MODEL`          | Optional. The model used by the chat. Defaults to `claude-haiku-5-5`                                                                                                                                       |

Optional, for UPI payments through the YouPI-PG gateway (see [Payments](#payments)):

```env
NEXT_PUBLIC_YOUPI_URL=http://localhost:7000
NEXT_PUBLIC_YOUPI_KEY=<your-merchant-public-key>
YOUPI_WEBHOOK_SECRET=<the-webhook-secret-from-the-gateway>
YOUPI_DB_TOKEN=<a-long-random-token-you-make-up>
```

| Variable                | Description                                                                                                                                                        |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `NEXT_PUBLIC_YOUPI_URL` | Where the gateway's checkout is served. The store loads `<url>/youpi.js` from there. **Without this and the key below, UPI is not offered at checkout**            |
| `NEXT_PUBLIC_YOUPI_KEY` | The merchant public key. It is meant to be visible in the browser                                                                                                  |
| `YOUPI_WEBHOOK_SECRET`  | The secret used to sign the gateway's messages. Server only. The store rejects any message that does not match it                                                  |
| `YOUPI_DB_TOKEN`        | A second secret, made up by you. Server only. Its hash is stored in the database (see [Database Setup](#database-setup)), so only your server can report a payment |

Notes:

- Use no quotes and no spaces around `=`.
- Never put a secret key in a variable that starts with `NEXT_PUBLIC_`. The Supabase service-role key is not used by this project.
- Do not commit `.env.local`.
- Restart the development server after changing this file.

## How to Run the Project

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Other scripts from `package.json`:

| Command         | Purpose                    |
| --------------- | -------------------------- |
| `npm run build` | Creates a production build |
| `npm run start` | Runs the production build  |
| `npm run lint`  | Runs ESLint                |

The project does not include an automated test suite.

### Testing on a phone

The phone and the computer must be on the same Wi-Fi network. If the payment gateway runs on the computer, set `NEXT_PUBLIC_YOUPI_URL` to the computer's address (for example `http://192.168.1.33:7000`) instead of `localhost`, so the phone can reach it too.

1. Run `npm run dev` and note the **Network** address printed in the terminal (for example `http://192.168.1.33:3000`).
2. In `next.config.ts`, put your computer's IP address (without `http://` and the port) in `allowedDevOrigins`.
3. Restart the server and open the network address on both your computer and your phone. Log in again on that address.

## Database Setup

### 1. Create the tables and functions

1. In the Supabase dashboard, open **SQL Editor** → **New query**.
2. Paste the contents of `supabase/schema.sql` and run it once.
3. Optional: run `supabase/seed.sql` to add 14 sample sneakers with sizes UK 6 to 11 in Black and White.

If you already have a database from an earlier version, do not run `schema.sql` again. Run the files in `supabase/migrations/` instead, oldest first. They are safe to run twice.

The schema file creates:

| Table              | Purpose                                                                                             |
| ------------------ | --------------------------------------------------------------------------------------------------- |
| `products`         | Catalogue, prices, discount price, HSN code, GST rate, sales counter, photos per color              |
| `product_variants` | Size, color and stock for each product                                                              |
| `cart_items`       | A customer's cart                                                                                   |
| `orders`           | Orders, invoice number, discount, and a copy of the seller details                                  |
| `order_items`      | Items of each order, with a copy of the HSN code and GST rate                                       |
| `payment_sessions` | Short-lived sessions for the test QR payment                                                        |
| `payment_events`   | Every message the payment gateway sent, handled once (a repeated delivery is ignored)               |
| `gateway_secrets`  | The hash of the token that lets the webhook report payments. Nobody can read it through the website |
| `addresses`        | Saved delivery addresses                                                                            |
| `store_settings`   | The seller's business details (one row)                                                             |
| `invoice_counters` | Invoice number counter for each financial year                                                      |
| `chat_usage`       | One row per shoe finder question, used for the usage limits                                         |

Functions called by the website (`supabase.rpc`):

| Function                                                                   | Purpose                                                                                                                                                                                                                                              |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `place_order`                                                              | Validates the address, checks stock, applies the first-order discount, numbers the invoice, reduces stock and empties the cart. Takes an optional idempotency key: sending the same key again returns the existing order instead of creating another |
| `fake_payments_enabled`                                                    | Tells the website whether the test payments are switched on                                                                                                                                                                                          |
| `create_payment_session`, `get_payment_session`, `confirm_payment_session` | The test QR payment: make a code, read it, and confirm it (what the phone does when it scans). Only work while test payments are on                                                                                                                  |
| `apply_payment_event`                                                      | Called by the webhook with a secret token. Ignores repeats, checks the order and the amount to the paisa, and moves the order through observed and paid. A wrong amount or a reused bank reference sends the order to review                         |
| `expire_pending_orders`, `cancel_pending_order`                            | Unpaid UPI orders expire after 15 minutes and give their stock back. A customer can cancel a waiting order                                                                                                                                           |
| `use_chat_quota`                                                           | Limits the shoe finder to 15 questions per 10 minutes and 100 per day for each customer                                                                                                                                                              |
| `delete_my_account`                                                        | Deletes the logged-in customer's account; orders are kept without name and address                                                                                                                                                                   |

The schema also creates the public `sneakers` storage bucket and enables row level security on every table.

### 2. Configure authentication

In the Supabase dashboard, open **Authentication**:

1. **Sign In / Providers** → **Email**: keep the email provider enabled.
2. Set the minimum password length to 8 and require lowercase letters, uppercase letters, digits and symbols, so the database enforces the same rule as the registration form.
3. **Confirm email**: turn it off only for local testing with made-up email addresses. Turn it on before going live.
4. **URL Configuration** → **Redirect URLs**: add `http://localhost:3000/**` (and your production address when you deploy). Password reset links need this.

Supabase's built-in email service is limited. When testing password reset, use an email address that Supabase allows, such as your own.

### 3. Enter the seller details

In **Table Editor** → `store_settings`, edit the single row: legal name, address, state, state code, PIN code, and your GSTIN. Until a valid GSTIN is saved, invoices show a "SAMPLE INVOICE" banner. Changes apply to new orders; existing orders keep the details they were placed with.

Tax values are set per product in the `products` table: `hsn_code` (default `6404`) and `gst_rate`. The sample data uses 5% for pairs up to 2,500 rupees and 18% above. Confirm HSN codes and rates with your accountant.

### 4. Product photos

1. Upload images to the `sneakers` bucket (**Storage** → **sneakers**).
2. Point a product at its photos:

   ```sql
   update products
   set color_images = jsonb_build_object(
         'Black', jsonb_build_array(
           'https://<your-project-ref>.supabase.co/storage/v1/object/public/sneakers/aero-runner-1-black.jpg',
           'https://<your-project-ref>.supabase.co/storage/v1/object/public/sneakers/aero-runner-1-black-2.jpg'
         ),
         'White', jsonb_build_array(
           'https://<your-project-ref>.supabase.co/storage/v1/object/public/sneakers/aero-runner-1-white.jpg'
         )
       ),
       images = array['https://<your-project-ref>.supabase.co/storage/v1/object/public/sneakers/aero-runner-1-black.jpg']
   where name = 'Aero Runner 1';
   ```

   Before uploading, you can prepare photos with `node scripts/fit-photos.mjs "<folder with photos>"`. It turns a plain light backdrop (white, off-white or light grey) into pure white, cuts the empty border around the shoe, centres it in a 1200 x 900 picture and makes the file much lighter. A photo whose backdrop is coloured, dark, noisy or textured is not whitened, and the script says so on its line so you can check it. The plain method also refuses a photo when it would wash out parts of a white shoe on a near-white backdrop, and says so. For those photos, add `--ai`: an AI model cuts the shoe out and puts it on white (use `--ai-all` for every photo, which is the safest choice for white shoes, and `--model=small` for a faster, rougher cut). The AI needs one extra package on your own computer, installed once with `npm install --no-save --onnxruntime-node-install-cuda=skip @imgly/background-removal-node`. That package is licensed under the AGPL-3.0: using it as a local tool to prepare photos is the simple case, but read its license before putting it inside a website or service. Add `--keep-background` to skip all background changes. The new files are written to a `fixed` folder, and your originals are not changed. Upload them with the same names to replace the old ones, then add a new version number to the photo links so browsers load the new files:

   ```sql
   update products
   set images = coalesce((select array_agg(regexp_replace(u, '(\.(?:jpe?g|png|webp))(\?v=[0-9]+)?$', '\1?v=7', 'i')) from unnest(images) as u), '{}'),
       color_images = regexp_replace(color_images::text, '(\.(?:jpe?g|png|webp))(\?v=[0-9]+)?"', '\1?v=7"', 'gi')::jsonb;
   ```

   Use a higher number than before each time (`?v=8`, `?v=9`). Add `where name = 'Court Flash'` to change only one product.

   `images` holds the main photo used on shop cards and in the cart. `color_images` holds the gallery shown on the product page for each color. A photo that fails to load is skipped automatically.

### 5. Set the payment gateway token

Make up a long random token (at least 32 characters) and put it in `.env.local` as `YOUPI_DB_TOKEN`. Then store its hash in the database. In the SQL Editor run this, with your token in place of the placeholder:

```sql
insert into gateway_secrets (name, token_hash)
values ('youpi_webhook', encode(sha256(convert_to('PASTE-YOUR-LONG-RANDOM-TOKEN', 'utf8')), 'hex'))
on conflict (name) do update set token_hash = excluded.token_hash;
```

The token itself is never stored in the database, only its hash.

## Payments

| Order status                             | Meaning                                                                                                      |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `pending_payment`                        | A UPI order waiting for the customer to pay. The stock is held for 15 minutes                                |
| `payment_observed`                       | The gateway matched a bank alert to the order. This is **not** trusted as proof of payment                   |
| `paid`                                   | The gateway confirmed the payment against the bank statement (`RECONCILED`). The invoice number is given now |
| `placed`                                 | A Cash on Delivery order, or a Pay Later order (due 15 days after the order)                                 |
| `expired`, `cancelled`, `payment_failed` | The order was given up and its stock released                                                                |
| `needs_review`                           | Something did not add up, such as a different amount or a reused bank reference. The store decides           |

**How it is protected**

- The browser never decides that an order is paid. Only a signed message from the gateway can.
- The amount is always taken from the database, never from the browser. A payment for a different amount goes to review.
- Only `RECONCILED` marks an order paid. A bank alert (`OBSERVED_SUCCESS`) only shows "Payment received".
- A delivery that arrives twice is handled once. Two orders can never be created by one payment attempt.
- A payment that arrives after an order expired takes the stock again if it is still there, and otherwise goes to review for a refund.
- Invoice numbers are given only to paid and Cash on Delivery orders, so they have no gaps.

**What to know about YouPI-PG**

- Its README calls it an experimental research project and not production-ready. It suggests at most 20 payment attempts a day per receiving account and handles one payer at a time.
- It reads bank SMS and Gmail alerts through a spare Android phone. A payment becomes `RECONCILED` only after the operator imports a bank statement in its admin panel, so every UPI order is confirmed by a person.
- Check its current documentation and open issues before relying on it.

### Test payments (fake)

Card, net banking, wallet, QR code and Pay Later are **fake**. They create a paid (or placed) order without any money moving, so they sit behind one switch in the database:

```sql
-- test payments on (what you want while building)
update public.store_settings set fake_payments = true;

-- test payments off (run this before real customers use the store)
update public.store_settings set fake_payments = false;
```

While the switch is off, the database refuses every fake method, whatever the website sends, and the checkout shows only UPI and Cash on Delivery. UPI and Cash on Delivery are not affected by the switch.

| Method      | What it does                                                                                                     | Test values                                                                                           |
| ----------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Card        | Paid after a moment                                                                                              | `4111 1111 1111 1111` works. `4000 0000 0000 0002` is declined. Any future expiry (MM/YY) and any CVV |
| Net Banking | Paid after a moment                                                                                              | Any bank works except **Test Bank (always fails)**                                                    |
| Wallet      | Paid after a moment                                                                                              | Any wallet works                                                                                      |
| QR Code     | A QR code appears. Scanning it with a phone and confirming pays. **Simulate scan** does the same without a phone | The phone must open the store through your computer's network address (same Wi-Fi)                    |
| Pay Later   | The order is placed with nothing charged. The invoice says it is due 15 days later                               | None                                                                                                  |

Card details are checked in the browser only and are never sent to the database.

### Testing without the real gateway

The mock gateway sends messages signed exactly as YouPI-PG's README describes. It is for testing only and moves no money.

1. Put the same secret in `.env.local` as `YOUPI_WEBHOOK_SECRET` and in the terminal where you start the mock.
2. Start the store (`npm run dev`) and, in another terminal, the mock:

   ```bash
   node scripts/mock-youpi-gateway.mjs
   ```

3. Place a UPI order. The payment window that opens is the mock's. Press **1. I paid** (the order shows "Payment received"), then **2. The bank statement was checked** (the order becomes paid and gets its invoice).
4. The other buttons send forged, repeated, too old and wrong-amount messages, and the store must refuse or hold each one.

### Using the real gateway

1. Run YouPI-PG as its README describes, and set `NEXT_PUBLIC_YOUPI_URL` and `NEXT_PUBLIC_YOUPI_KEY`.
2. In the gateway's admin panel, set the webhook address to `https://<your-store>/api/youpi/webhook` and copy its webhook secret into `YOUPI_WEBHOOK_SECRET`.
3. Test with small amounts and a bank account you control before anything else.

## Screenshots

Add your own images to `docs/screenshots/` and keep the links below.

| Page              | Screenshot                                   |
| ----------------- | -------------------------------------------- |
| Home              | `![Home](docs/screenshots/home.png)`         |
| Shop with sorting | `![Shop](docs/screenshots/shop.png)`         |
| Product page      | `![Product](docs/screenshots/product.png)`   |
| Checkout          | `![Checkout](docs/screenshots/checkout.png)` |
| Tax invoice       | `![Invoice](docs/screenshots/invoice.png)`   |

## Usage Guide

### As a customer

1. Open the shop, filter by category and sort the list.
2. Use the search box to find a shoe by name, brand or type. Open a product, choose a color and a size, and add it to the cart.
3. Register or log in. A new account gets 10% off the first order automatically.
4. In the cart, change quantities, then continue to checkout.
5. Optional: click **Shoe finder** (bottom right) and describe what you want, for example "black sneakers under 4,000". Tap a result to open the product.
6. Enter a delivery address. Typing a valid PIN code fills in the city, state and district. Saved addresses can be reused later.
7. Choose how to pay. **UPI** opens the payment window on the order page: the order shows "Waiting for payment", then "Payment received", and becomes paid once the store has confirmed the money. **Cash on Delivery** places the order at once. While test payments are on, **Card**, **Net Banking**, **Wallet**, **QR Code** and **Pay Later** are offered too (see [Test payments](#test-payments-fake)).
8. Download the invoice from the order confirmation page or from **Orders** (use the browser's print dialog and choose **Save as PDF**).
9. Use the profile page to change your name or password, log out, or delete your account.

### As the store owner

- Edit products, prices, stock, HSN codes and GST rates in the Supabase **Table Editor**.
- Edit your business details in `store_settings`.
- Export your data regularly from the Table Editor (each table has an export option), since the free Supabase plan may not include automatic backups.

## Future Enhancements

- Move to a regulated payment provider before taking real money, keeping the same signed-webhook design.
- Show the store owner the orders under review and the payment events in an admin page.
- Admin panel for managing products, stock and orders inside the application.
- More shop filters (brand, size, price range).
- Shoe finder improvements: streamed answers, answering order questions for the logged-in customer, and saving chats.
- Order status updates and email notifications.
- Return and refund policy pages and workflow.
- Error tracking service and automated tests.
