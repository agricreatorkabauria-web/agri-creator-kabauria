import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.8";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const authClient = createClient(SUPABASE_URL, ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
function normalizePhone(value: unknown): string {
  const digits = String(value ?? "").replace(/\D/g, "");
  let normalized = digits;
  if (normalized.startsWith("0")) normalized = "62" + normalized.slice(1);
  else if (normalized.startsWith("8")) normalized = "62" + normalized;
  if (!normalized.startsWith("62") || normalized.length < 10 || normalized.length > 15) return "";
  return "+" + normalized;
}
function isCreatorCode(value: unknown): value is string {
  return typeof value === "string" && /^AGK-\d{5}$/.test(value.trim().toUpperCase());
}
function bearerToken(request: Request): string {
  const header = request.headers.get("Authorization") ?? "";
  return header.replace(/^Bearer\s+/i, "").trim();
}
async function getCaller(request: Request) {
  const token = bearerToken(request);
  if (!token) return { user: null, error: "Sesi admin tidak ditemukan." };
  const { data, error } = await authClient.auth.getUser(token);
  if (error || !data.user) return { user: null, error: "Sesi tidak valid atau sudah kedaluwarsa." };
  return { user: data.user, error: null };
}
async function ipHash(request: Request): Promise<string> {
  const forwarded = request.headers.get("cf-connecting-ip")
    ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    ?? "unknown";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(forwarded));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function recordLoginAttempt(values: {
  creator_id?: string | null;
  ip_hash: string;
  outcome: "rejected" | "requested" | "sent" | "failed" | "rate_limited";
}) {
  const { data, error } = await admin.from("creator_login_attempts")
    .insert(values).select("id").single();
  if (error) throw error;
  return data.id as number;
}

async function approveApplication(request: Request, body: Record<string, unknown>) {
  const { user, error: callerError } = await getCaller(request);
  if (callerError || !user || user.app_metadata?.role !== "admin") {
    return json(403, { ok: false, error: "Hanya admin yang dapat menyetujui pendaftaran." });
  }

  const applicationId = String(body.application_id ?? "");
  if (!applicationId) return json(400, { ok: false, error: "ID pendaftaran tidak valid." });

  const { data: application, error: appError } = await admin
    .from("creator_applications")
    .select("id,full_name,phone,status")
    .eq("id", applicationId)
    .maybeSingle();
  if (appError) return json(500, { ok: false, error: "Data pendaftaran gagal dibaca." });
  if (!application || application.status !== "pending") {
    return json(409, { ok: false, error: "Pendaftaran tidak ditemukan atau sudah diproses." });
  }

  const phone = normalizePhone(application.phone);
  if (!phone) return json(400, { ok: false, error: "Nomor HP creator tidak dalam format Indonesia yang valid." });

  const { data: authData, error: createError } = await admin.auth.admin.createUser({
    phone,
    phone_confirm: false,
    app_metadata: { account_type: "creator" },
    user_metadata: {},
  });
  if (createError || !authData.user) {
    return json(409, {
      ok: false,
      error: "Akun dengan nomor HP ini sudah ada atau belum dapat dibuat. Periksa pengguna Auth Supabase sebelum menyetujui.",
    });
  }

  const userClient = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: request.headers.get("Authorization") ?? "" } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: approvedRows, error: approveError } = await userClient.rpc(
    "approve_creator_application",
    { p_application_id: application.id, p_user_id: authData.user.id },
  );

  if (approveError || !Array.isArray(approvedRows) || !approvedRows[0]) {
    await admin.auth.admin.deleteUser(authData.user.id);
    return json(500, { ok: false, error: approveError?.message ?? "Persetujuan creator gagal diproses." });
  }

  const result = approvedRows[0];
  await admin.from("profiles").upsert({
    id: authData.user.id,
    full_name: application.full_name,
    phone: application.phone,
  }, { onConflict: "id" });

  return json(200, {
    ok: true,
    creator: {
      id: result.out_creator_id,
      creator_code: result.out_creator_code,
      display_name: application.full_name,
      contact_phone: application.phone,
    },
  });
}

async function requestOtp(request: Request, body: Record<string, unknown>) {
  const creatorCode = String(body.creator_code ?? "").trim().toUpperCase();
  const inputPhone = normalizePhone(body.phone);
  if (!isCreatorCode(creatorCode) || !inputPhone) {
    return json(400, { ok: false, error: "ID Creator atau nomor HP tidak cocok, atau akun belum aktif." });
  }

  const hash = await ipHash(request);
  const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();

  const { count: ipRecent, error: ipError } = await admin.from("creator_login_attempts")
    .select("id", { count: "exact", head: true })
    .eq("ip_hash", hash)
    .gte("created_at", fifteenMinutesAgo);
  if (ipError) return json(503, { ok: false, error: "Layanan login sedang tidak tersedia." });
  if ((ipRecent ?? 0) >= 15) {
    await recordLoginAttempt({ ip_hash: hash, outcome: "rate_limited" });
    return json(429, { ok: false, error: "Terlalu banyak permintaan dari jaringan ini. Coba lagi beberapa saat." });
  }

  const { data: creator, error: creatorError } = await admin.from("creators")
    .select("id,creator_code,contact_phone,status,user_id")
    .eq("creator_code", creatorCode)
    .eq("status", "active")
    .maybeSingle();

  if (creatorError || !creator || !creator.user_id || normalizePhone(creator.contact_phone) !== inputPhone) {
    await recordLoginAttempt({ ip_hash: hash, outcome: "rejected" });
    return json(400, { ok: false, error: "ID Creator atau nomor HP tidak cocok, atau akun belum aktif." });
  }

  const { count: creatorRecent, error: creatorCountError } = await admin.from("creator_login_attempts")
    .select("id", { count: "exact", head: true })
    .eq("creator_id", creator.id)
    .gte("created_at", hourAgo);
  if (creatorCountError) return json(503, { ok: false, error: "Layanan login sedang tidak tersedia." });
  if ((creatorRecent ?? 0) >= 5) {
    await recordLoginAttempt({ creator_id: creator.id, ip_hash: hash, outcome: "rate_limited" });
    return json(429, { ok: false, error: "Batas permintaan OTP akun ini tercapai. Coba lagi nanti." });
  }

  const attemptId = await recordLoginAttempt({ creator_id: creator.id, ip_hash: hash, outcome: "requested" });
  const { error: otpError } = await authClient.auth.signInWithOtp({
    phone: inputPhone,
    options: { channel: "whatsapp", shouldCreateUser: false },
  });
  if (otpError) {
    await admin.from("creator_login_attempts").update({ outcome: "failed" }).eq("id", attemptId);
    return json(503, {
      ok: false,
      error: "OTP WhatsApp belum dapat dikirim. Periksa konfigurasi Phone Auth dan Twilio di Supabase.",
    });
  }

  await admin.from("creator_login_attempts").update({ outcome: "sent" }).eq("id", attemptId);
  return json(200, { ok: true, message: "Kode OTP dikirim ke WhatsApp nomor terdaftar." });
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json(405, { ok: false, error: "Method tidak diizinkan." });

  try {
    const body = await request.json() as Record<string, unknown>;
    const action = String(body.action ?? "");
    if (action === "approve_application") return await approveApplication(request, body);
    if (action === "request_otp") return await requestOtp(request, body);
    return json(400, { ok: false, error: "Aksi tidak dikenal." });
  } catch (error) {
    console.error("creator-auth error:", error instanceof Error ? error.message : "unknown");
    return json(500, { ok: false, error: "Terjadi kesalahan pada layanan autentikasi creator." });
  }
});
