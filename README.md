# Sneaker Store

A full-stack online sneaker store built with Next.js and Supabase. Customers can browse products, choose a color and size, pay with a simulated payment method, and download a GST-style invoice.

> **Payments are simulated.** No real money is charged. The invoice shows a "SAMPLE INVOICE" banner until a valid GSTIN is entered in the `store_settings` table.

## Key Features

- **Accounts:** registration with password rules (minimum 8 characters with an uppercase letter, a lowercase letter, a number and a symbol), login, forgot and reset password, profile editing, account deletion. Logout is available from the profile page.
- **Shop:** category filter and sorting (price low to high, price high to low, highest discount, bestseller).
- **Product pages:** color and size selection, stock warnings, and a photo gallery for each color.
- **Cart:** quantity controls (maximum 10 per item), stock checks and a live item count in the navigation bar.
- **Checkout:**
  - Saved delivery addresses, with the option to add a different one.
  - PIN code lookup that fills in city, state and district (data from the India Post service).
  - 10% first-order discount, applied automatically (coupon `FIRST10`).
- **Simulated payments:** card, UPI, QR code (scanned with a phone), net banking, wallet and cash on delivery.
- **Orders:** order history, order confirmation page, and a printable GST-style tax invoice (CGST and SGST, or IGST) with consecutive invoice numbers per financial year.
- **Security:** row level security on every table, least-privilege database permissions, server-side validation inside database functions, rate limits on orders, payment attempts, addresses and cart size, and HTTP security headers.
- **Other:** privacy policy and terms pages, custom 404 and error pages, page-view analytics (`@vercel/analytics`), responsive layout with a retro visual theme.

## Technology Stack

| Area | Technology |
|---|---|
| Framework | Next.js 16 (App Router, Turbopack) |
| UI library | React 19 |
| Language | TypeScript |
| Styling | Tailwind CSS 4 |
| Fonts | `next/font` (Alfa Slab One, Courier Prime) |
| Backend, database and authentication | Supabase (PostgreSQL, Auth, Storage) |
| Client libraries | `@supabase/supabase-js`, `@supabase/ssr` |
| Other libraries | `qrcode.react`, `@vercel/analytics` |
| Tooling | ESLint, npm |

## Project Structure

```text
sneaker-store/
├── app/
│   ├── api/pincode/[pin]/route.ts   # PIN code lookup endpoint
│   ├── cart/page.tsx
│   ├── checkout/page.tsx            # address, PIN lookup, payment popup
│   ├── forgot-password/page.tsx
│   ├── invoice/[id]/page.tsx        # GST-style tax invoice
│   ├── login/page.tsx
│   ├── order-success/[id]/page.tsx
│   ├── orders/page.tsx
│   ├── pay/[id]/page.tsx            # opened by the phone that scans the payment QR code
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
│   ├── Footer.tsx
│   ├── LegalPage.tsx
│   ├── Navbar.tsx
│   ├── PasswordRules.tsx
│   ├── ProductCard.tsx
│   ├── ProductDetail.tsx
│   ├── ProductOptions.tsx
│   └── ShopGrid.tsx
├── lib/
│   ├── gst.ts                       # GST calculation, state codes, GSTIN check
│   ├── password.ts                  # password rules
│   ├── pincode.ts                   # PIN code parsing, cache and retry logic
│   ├── usePincodeLookup.ts          # React hook used by the checkout page
│   └── supabase/
│       ├── client.ts                # browser client
│       └── server.ts                # server client
├── supabase/
│   ├── schema.sql                   # tables, security, functions, storage bucket
│   └── seed.sql                     # sample products and sizes
├── .env.local                       # your local settings (not committed)
├── next.config.ts
├── package.json
└── tsconfig.json
```

### Server endpoint

| Method | Path | Description |
|---|---|---|
| GET | `/api/pincode/{pin}` | Looks up a 6-digit PIN code through `api.postalpincode.in` and returns the district, state and post offices. Results are cached, failed calls are retried once, and invalid codes return status 400. Unknown codes return 404 and an unavailable service returns 503. |

## Prerequisites

- Node.js 20.9 or later (Next.js 16 requirement). The project was developed with Node.js 24.19.0 and npm 12.0.2.
- Git
- A free [Supabase](https://supabase.com) account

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

| Variable | Description | Where to find it |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Your Supabase project URL | Supabase dashboard: **Project Settings** → **Data API** → **Project URL** |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | The publishable (anon) key. It is designed to be used in the browser | Supabase dashboard: **Project Settings** → **API Keys** |

Notes:

- Use no quotes and no spaces around `=`.
- Never put a secret or service-role key in this project. The application does not use one.
- Do not commit `.env.local`.
- Restart the development server after changing this file.

## How to Run the Project

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Other scripts from `package.json`:

| Command | Purpose |
|---|---|
| `npm run build` | Creates a production build |
| `npm run start` | Runs the production build |
| `npm run lint` | Runs ESLint |

The project does not include an automated test suite.

### Testing on a phone

The payment QR code opens a page on your computer, so the phone and the computer must be on the same Wi-Fi network.

1. Run `npm run dev` and note the **Network** address printed in the terminal (for example `http://192.168.1.33:3000`).
2. In `next.config.ts`, put your computer's IP address (without `http://` and the port) in `allowedDevOrigins`.
3. Restart the server and open the network address on both your computer and your phone. Log in again on that address.

## Database Setup

### 1. Create the tables and functions

1. In the Supabase dashboard, open **SQL Editor** → **New query**.
2. Paste the contents of `supabase/schema.sql` and run it once.
3. Optional: run `supabase/seed.sql` to add 14 sample sneakers with sizes UK 6 to 11 in Black and White.

The schema file creates:

| Table | Purpose |
|---|---|
| `products` | Catalogue, prices, discount price, HSN code, GST rate, sales counter, photos per color |
| `product_variants` | Size, color and stock for each product |
| `cart_items` | A customer's cart |
| `orders` | Orders, invoice number, discount, and a copy of the seller details |
| `order_items` | Items of each order, with a copy of the HSN code and GST rate |
| `payment_sessions` | Short-lived sessions for the QR code payment |
| `addresses` | Saved delivery addresses |
| `store_settings` | The seller's business details (one row) |
| `invoice_counters` | Invoice number counter for each financial year |

Functions called by the website (`supabase.rpc`):

| Function | Purpose |
|---|---|
| `place_order` | Validates the address, checks stock, applies the first-order discount, numbers the invoice, reduces stock and empties the cart |
| `create_payment_session`, `get_payment_session`, `confirm_payment_session` | QR code payment flow |
| `delete_my_account` | Deletes the logged-in customer's account; orders are kept without name and address |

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

   `images` holds the main photo used on shop cards and in the cart. `color_images` holds the gallery shown on the product page for each color. A photo that fails to load is skipped automatically.

## Screenshots

Add your own images to `docs/screenshots/` and keep the links below.

| Page | Screenshot |
|---|---|
| Home | `![Home](docs/screenshots/home.png)` |
| Shop with sorting | `![Shop](docs/screenshots/shop.png)` |
| Product page | `![Product](docs/screenshots/product.png)` |
| Checkout | `![Checkout](docs/screenshots/checkout.png)` |
| Tax invoice | `![Invoice](docs/screenshots/invoice.png)` |

## Usage Guide

### As a customer

1. Open the shop, filter by category and sort the list.
2. Open a product, choose a color and a size, and add it to the cart.
3. Register or log in. A new account gets 10% off the first order automatically.
4. In the cart, change quantities, then continue to checkout.
5. Enter a delivery address. Typing a valid PIN code fills in the city, state and district. Saved addresses can be reused later.
6. Choose a payment method. Use the test values below.
7. Download the invoice from the order confirmation page or from **Orders** (use the browser's print dialog and choose **Save as PDF**).
8. Use the profile page to change your name or password, log out, or delete your account.

### Test payment values

| Method | Success | Failure |
|---|---|---|
| Card | `4111 1111 1111 1111`, any future expiry, any 3-digit CVV | `4000 0000 0000 0002` |
| UPI | Any valid-looking ID, for example `test@upi` | `failure@upi` |
| QR code | Scan with a phone, or use **Simulate scan** | None |
| Net banking | Any bank except the last one | **Test Bank (always fails)** |
| Wallet | Any wallet | None |
| Cash on delivery | The order is saved as "placed" | None |

### As the store owner

- Edit products, prices, stock, HSN codes and GST rates in the Supabase **Table Editor**.
- Edit your business details in `store_settings`.
- Export your data regularly from the Table Editor (each table has an export option), since the free Supabase plan may not include automatic backups.

## Future Enhancements

- Replace the simulated payments with a real payment provider, with payment confirmation checked on the server.
- Admin panel for managing products, stock and orders inside the application.
- Product search and more filters (brand, size, price range).
- Order status updates and email notifications.
- Return and refund policy pages and workflow.
- Error tracking service and automated tests.

## Author

- **Name:** _Your name_
- **Contact:** _Your email or profile link_
