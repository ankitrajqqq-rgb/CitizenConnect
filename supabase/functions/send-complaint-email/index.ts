// =============================================================================
// Supabase Edge Function: send-complaint-email
// Dispatches structured civic complaints strictly to database-verified authorities
// Prevents open relay, verifies caller ownership, and enforces anti-spam policies
// =============================================================================

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const resendApiKey = Deno.env.get("RESEND_API_KEY");

    // Service role client bypasses RLS for trusted database operations
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // 1. Authenticate caller session via Bearer Token
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing Authorization header" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized user session or invalid token" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    // 2. Parse request payload — only report_id is trusted from the client
    const body = await req.json();
    const reportId = body.report_id;

    if (!reportId) {
      return new Response(JSON.stringify({ error: "Missing required parameter: report_id" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    // 3. Load complaint record directly from database
    const { data: report, error: reportErr } = await supabase
      .from("reports")
      .select("*")
      .eq("id", reportId)
      .single();

    if (reportErr || !report) {
      return new Response(JSON.stringify({ error: "Complaint record not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    // 4. Verify Authorization: User must be report owner OR have jurisdiction staff role
    const { data: profile } = await supabase
      .from("profiles")
      .select("role, authority_id, jurisdiction_state, jurisdiction_city")
      .eq("id", user.id)
      .single();

    const isOwner = report.user_id === user.id;
    const isAdmin = profile?.role === "admin";
    const isAuthorityInJurisdiction = profile?.role === "authority" && (
      (profile.authority_id && profile.authority_id === report.authority_id) ||
      (profile.jurisdiction_city && profile.jurisdiction_city.toLowerCase() === (report.city || "").toLowerCase()) ||
      (profile.jurisdiction_state && profile.jurisdiction_state.toLowerCase() === (report.state || "").toLowerCase())
    );

    if (!isOwner && !isAdmin && !isAuthorityInJurisdiction) {
      return new Response(JSON.stringify({
        error: "Access Denied: You do not have permission to dispatch emails for this complaint."
      }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    // 5. Anti-spam & duplicate prevention check
    if (report.email_status === "sent") {
      return new Response(JSON.stringify({
        status: "already_sent",
        message: "Notice has already been dispatched for this complaint reference."
      }), {
        status: 409,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    // 6. Validate authority and fetch recipient strictly from verified database records
    if (!report.authority_id) {
      return new Response(JSON.stringify({ error: "No authority assigned to this complaint." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const { data: authority, error: authErr } = await supabase
      .from("authorities")
      .select("*")
      .eq("id", report.authority_id)
      .single();

    if (authErr || !authority) {
      return new Response(JSON.stringify({ error: "Assigned authority not found in official directory." }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    if (!authority.accepts_email || !authority.official_email) {
      return new Response(JSON.stringify({
        status: "not_supported",
        message: "Assigned authority does not accept complaints via email. Official portal: " + (authority.official_portal || "N/A")
      }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    // Recipient email is strictly obtained from database record
    const verifiedRecipientEmail = authority.official_email.trim();

    // 7. Check if provider credentials exist
    if (!resendApiKey) {
      console.warn("RESEND_API_KEY environment secret is not configured in Supabase.");
      return new Response(
        JSON.stringify({
          status: "unconfigured",
          message: "Email provider credentials not configured. Please use official portal or mailto fallback."
        }),
        {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        }
      );
    }

    // 8. Prepare structured complaint email with database values
    const safeRef = report.reference_number;
    const safeCategory = (report.category || "civic").toUpperCase();
    const safeUrgency = (report.urgency || "medium").toUpperCase();
    const emailSubject = `[Civic Redressal] Ref: ${safeRef} | [${safeCategory}] - ${report.locality || report.city}`;

    const locationText = `${report.address ? report.address + ', ' : ''}${report.locality ? report.locality + ', ' : ''}${report.city}, ${report.state} - ${report.pin_code}`;

    const emailHtml = `
      <div style="font-family: Arial, sans-serif; max-width: 620px; margin: 0 auto; border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden; color: #1e293b;">
        <div style="background: #1e3a8a; color: #ffffff; padding: 22px 24px;">
          <h2 style="margin: 0; font-size: 20px;">CitizenConnect — Grievance Redressal Notice</h2>
          <p style="margin: 6px 0 0; opacity: 0.85; font-size: 13px;">Official Civic Redressal Communication (India)</p>
        </div>
        <div style="padding: 24px;">
          <p><strong>To:</strong> ${authority.name} (${authority.department || 'Civic Services'})</p>
          <p><strong>Complaint Reference ID:</strong> <span style="font-family: monospace; font-size: 1.15em; color: #1e40af; font-weight: bold;">${safeRef}</span></p>
          <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 16px 0;" />
          
          <table style="width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 16px;">
            <tr>
              <td style="padding: 6px 0; color: #64748b; width: 140px;"><strong>Category:</strong></td>
              <td style="padding: 6px 0;"><strong>${safeCategory}</strong> (Urgency: <span style="color: #b91c1c;">${safeUrgency}</span>)</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; color: #64748b;"><strong>Subject / Title:</strong></td>
              <td style="padding: 6px 0;">${report.title}</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; color: #64748b;"><strong>Incident Location:</strong></td>
              <td style="padding: 6px 0;">${locationText}</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; color: #64748b;"><strong>Submission Date:</strong></td>
              <td style="padding: 6px 0;">${new Date(report.created_at).toLocaleDateString('en-IN', { dateStyle: 'long' })}</td>
            </tr>
          </table>

          <div style="background: #f8fafc; border-left: 4px solid #1e40af; padding: 14px 16px; margin: 16px 0; border-radius: 4px;">
            <h4 style="margin: 0 0 8px; font-size: 14px; color: #0f172a;">Problem Description:</h4>
            <p style="margin: 0; white-space: pre-wrap; font-size: 13.5px; line-height: 1.5;">${report.description}</p>
          </div>

          <p style="font-size: 13px; color: #475569;">
            <strong>Filing Citizen:</strong> ${report.reporter_name || 'Resident'} (${report.user_email || 'Verified User'})
            ${report.reporter_phone ? `<br/><strong>Contact Number:</strong> ${report.reporter_phone}` : ''}
          </p>

          <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
          <p style="font-size: 11.5px; color: #64748b; line-height: 1.4;">
            This formal complaint has been dispatched on behalf of a verified resident via <strong>CitizenConnect</strong>. Please inspect and process in accordance with municipal service timelines.
          </p>
        </div>
      </div>
    `;

    // 9. Dispatch through Resend
    const resendResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${resendApiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: Deno.env.get("RESEND_FROM_EMAIL") || "CitizenConnect Grievance Desk <onboarding@resend.dev>",
        to: [verifiedRecipientEmail],
        subject: emailSubject,
        html: emailHtml
      })
    });

    const resendResult = await resendResponse.json();

    // 10. Audit log delivery attempt
    await supabase.from("email_delivery_logs").insert([{
      report_id: report.id,
      recipient_email: verifiedRecipientEmail,
      subject: emailSubject,
      status: resendResponse.ok ? "sent" : "failed",
      provider_response: resendResult,
      error_message: resendResponse.ok ? null : JSON.stringify(resendResult),
      attempt_timestamp: new Date().toISOString()
    }]);

    if (!resendResponse.ok) {
      await supabase.from("reports").update({ email_status: "failed" }).eq("id", report.id);
      return new Response(JSON.stringify({ error: "Email delivery failed", details: resendResult }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    // 11. Mark report email status as sent
    await supabase.from("reports").update({ email_status: "sent" }).eq("id", report.id);

    return new Response(JSON.stringify({ success: true, messageId: resendResult.id }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });

  } catch (error) {
    console.error("Function exception:", error);
    return new Response(JSON.stringify({ error: (error as Error).message || "Internal server error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
});
