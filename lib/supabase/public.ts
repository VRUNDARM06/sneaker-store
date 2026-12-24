import { createClient } from "@supabase/supabase-js";

// A client for public data only (the product list). It does not read cookies
// or a login, so what it fetches can be remembered and shared by every visitor.
export function createPublicClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
