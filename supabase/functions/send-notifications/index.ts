import { createClient } from "https://esm.sh/@supabase/supabase-js@2.121.0";

const resendKey = Deno.env.get("RESEND_API_KEY");
const supabaseUrl = Deno.env.get("SUPABASE_URL");
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

if (!resendKey || !supabaseUrl || !serviceRoleKey) {
  throw new Error("Missing notification environment variables");
}

const supabase = createClient(supabaseUrl, serviceRoleKey);
const from = Deno.env.get("NOTIFICATION_FROM");
if (!from) throw new Error("NOTIFICATION_FROM is required");

Deno.serve(async () => {
  const { data: weeklyPrefs } = await supabase
    .from("notification_preferences")
    .select("user_id")
    .eq("weekly_summary", true);

  for (const preference of weeklyPrefs || []) {
    const { data: existing } = await supabase
      .from("notification_outbox")
      .select("id")
      .eq("recipient", preference.user_id)
      .eq("category", "weekly_summary")
      .gte("created_at", new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString())
      .limit(1);
    if (existing?.length) continue;

    const { data: user } = await supabase.auth.admin.getUserById(preference.user_id);
    if (!user?.user?.email) continue;
    await supabase.from("notification_outbox").insert({
      recipient: preference.user_id,
      recipient_email: user.user.email,
      category: "weekly_summary",
      subject: "Your Bear With Me community summary",
      body: "Here is your weekly Bear With Me update. Sign in to review new matches, profile status, and safety notices."
    });
  }

  const { data: pending, error } = await supabase
    .from("notification_outbox")
    .select("id,recipient_email,subject,body,attempts")
    .is("sent_at", null)
    .lt("attempts", 5)
    .order("created_at", { ascending: true })
    .limit(25);

  if (error) return new Response(error.message, { status: 500 });

  let sent = 0;
  for (const item of pending || []) {
    if (!item.recipient_email) continue;
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from,
        to: [item.recipient_email],
        subject: item.subject,
        text: item.body
      })
    });

    if (response.ok) {
      await supabase
        .from("notification_outbox")
        .update(        { sent_at: new Date().toISOString(), attempts: item.attempts + 1 })
        .eq("id", item.id);
      sent++;
    } else {
      const message = await response.text();
      await supabase
        .from("notification_outbox")
        .update({ attempts: item.attempts + 1, last_error: message.slice(0, 500) })
        .eq("id", item.id);
    }
  }

  return new Response(JSON.stringify({ sent }), {
    headers: { "Content-Type": "application/json" }
  });
});
