"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "./database.types";

let browserClient: import("@supabase/supabase-js").SupabaseClient<Database> | undefined;

export function createClient() {
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error("Supabase URL and publishable (or legacy anon) key must be configured.");
  }

  browserClient ??= createBrowserClient<Database>(supabaseUrl, supabaseKey);
  return browserClient;
}
