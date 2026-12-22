import { requireUser } from "../../../../lib/supabaseAdmin";
import { settleSuggestion } from "../../../../lib/suggestions";

// POST { id, suggestionId, text } — settles one suggested addition on the
// signed-in user's own application (lib/suggestions.js). `text` is the wording
// they confirmed as true; leave it null to dismiss the suggestion.
// Applications are read-only to the browser (RLS), so the update runs here.
export async function POST(req) {
  const authed = await requireUser(req);
  if (!authed) return Response.json({ error: "Please sign in.", code: "auth" }, { status: 401 });
  const { user, admin } = authed;

  const { id, suggestionId, text = null } = await req.json().catch(() => ({}));
  if (typeof id !== "string" || typeof suggestionId !== "string" || (text !== null && typeof text !== "string")) {
    return Response.json({ error: "Unknown suggestion." }, { status: 400 });
  }

  const { data: row, error } = await admin.from("generations").select("result").eq("id", id).eq("user_id", user.id).single();
  if (error || !row) return Response.json({ error: "Application not found." }, { status: 404 });

  const settled = settleSuggestion(row.result, suggestionId, text);
  if (settled.error) return Response.json({ error: settled.error }, { status: 400 });

  const { error: upErr } = await admin.from("generations").update({ result: settled.result }).eq("id", id).eq("user_id", user.id);
  if (upErr) {
    console.error("applications/suggestion: update failed:", upErr);
    return Response.json({ error: "Couldn't save that. Try again." }, { status: 500 });
  }
  const { cv, fit, suggestions } = settled.result;
  return Response.json({ cv, fit, suggestions });
}
