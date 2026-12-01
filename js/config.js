/**
 * CitizenConnect — Application Configuration
 * Central configuration for Supabase, APIs, and feature toggles.
 */

const CONFIG = {
  // Supabase Project Credentials
  SUPABASE_URL: "https://ccxlkazzyprlyamwwcof.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_HDrckEnna6c7eQxP9y9qnQ_gvflBINl",
  
  // Storage Bucket
  STORAGE_BUCKET_ATTACHMENTS: "issue-evidence",
  
  // Geocoding Service (OpenStreetMap Nominatim)
  NOMINATIM_REVERSE_URL: "https://nominatim.openstreetmap.org/reverse",
  NOMINATIM_SEARCH_URL: "https://nominatim.openstreetmap.org/search",
  
  // Edge Function endpoints (Supabase Functions)
  EMAIL_DISPATCH_ENDPOINT: "https://aulhxgfmfmglokzctcjb.supabase.co/functions/v1/send-complaint-email",
  
  // Application details
  APP_NAME: "CitizenConnect",
  SUPPORT_EMAIL: "support@citizenconnect.org.in",
  HELPLINE_NUMBER: "1800-11-2024"
};

// Initialize Supabase Client
let supabaseClient = null;

function getSupabase() {
  if (!supabaseClient && window.supabase) {
    supabaseClient = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    });
  }
  return supabaseClient;
}

// Global export
window.CONFIG = CONFIG;
window.getSupabase = getSupabase;
