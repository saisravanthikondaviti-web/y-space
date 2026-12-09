import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { hashInvitationToken } from "@/lib/client-onboarding/tokens";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ token: string }> };
type SubmitBody = { clientName?: string; answers?: Record<string, unknown> };

type QuestionRule = {
  id: string;
  label: string;
  type: string;
  required: boolean;
  options: string[];
};

const SUPPORTED_TYPES = [
  "text", "textarea", "email", "phone", "number", "select",
  "radio", "checkbox", "date", "file", "url",
];
const BUCKET = "client-onboarding-files";
const MAX_ANSWER_LENGTH = 10000;

function getServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Missing Supabase server environment variables.");
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function json(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}

function invalidInvitation(status = 404) {
  return json({ success: false, error: "This invitation link is invalid or unavailable." }, status);
}

function badRequest(error: string) {
  return json({ success: false, error }, 400);
}

function getOptionValue(option: unknown): string | null {
  if (typeof option === "string") return option.trim();
  if (option && typeof option === "object" && !Array.isArray(option)) {
    const item = option as Record<string, unknown>;
    if (typeof item.value === "string") return item.value.trim();
    if (typeof item.label === "string") return item.label.trim();
  }
  return null;
}

function buildQuestionRules(steps: unknown): { rules: QuestionRule[]; error?: string } {
  if (!Array.isArray(steps) || steps.length === 0) return { rules: [], error: "The published form has no valid steps." };
  const rules: QuestionRule[] = [];
  const seen = new Set<string>();

  for (const step of steps) {
    if (!step || typeof step !== "object" || Array.isArray(step) || !Array.isArray((step as any).questions)) continue;
    for (const question of (step as any).questions) {
      if (!question || typeof question !== "object" || Array.isArray(question)) continue;
      if (typeof question.id !== "string" || !question.id.trim() || typeof question.type !== "string") {
        return { rules: [], error: "The published form contains an invalid question." };
      }
      const id = question.id.trim();
      const type = question.type.toLowerCase().trim();
      if (id.length > 128 || seen.has(id)) return { rules: [], error: "The published form contains duplicate or invalid question IDs." };
      if (!SUPPORTED_TYPES.includes(type)) return { rules: [], error: `The question "${question.label || id}" uses an unsupported field type.` };
      seen.add(id);
      const options = Array.isArray(question.options)
        ? question.options.map(getOptionValue).filter((v: string | null): v is string => v !== null)
        : [];
      if (["select", "radio", "checkbox"].includes(type) && options.length === 0) {
        return { rules: [], error: `The question "${question.label || id}" has no valid options.` };
      }
      rules.push({
        id,
        label: typeof question.label === "string" && question.label.trim() ? question.label.trim() : "This question",
        type,
        required: question.required === true || question.isRequired === true,
        options,
      });
    }
  }
  if (!rules.length) return { rules: [], error: "The published form does not contain any valid questions." };
  if (rules.length > 200) return { rules: [], error: "The published form contains too many questions." };
  return { rules };
}

function isEmpty(value: unknown) {
  if (value === null || value === undefined) return true;
  if (typeof value === "string") return value.trim().length === 0;
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

function isUploadedFile(value: unknown): value is {
  bucket: string; path: string; name: string; type: string; size: number;
} {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const file = value as Record<string, unknown>;
  return file.bucket === BUCKET &&
    typeof file.path === "string" &&
    typeof file.name === "string" &&
    typeof file.type === "string" &&
    typeof file.size === "number" &&
    Number.isInteger(file.size) &&
    file.size > 0 &&
    file.size <= 10 * 1024 * 1024;
}

async function validateAnswers(
  supabase: ReturnType<typeof getServiceClient>,
  answers: Record<string, unknown>,
  rules: QuestionRule[],
  invitationId: string
): Promise<string | null> {
  const map = new Map(rules.map((rule) => [rule.id, rule]));
  for (const id of Object.keys(answers)) {
    if (!map.has(id)) return "Your submission contains an invalid question. Please refresh the form and try again.";
  }

  for (const rule of rules) {
    const value = answers[rule.id];
    if (rule.required && isEmpty(value)) return `Please complete the required field: ${rule.label}.`;
    if (isEmpty(value)) continue;

    if (rule.type === "file") {
      if (!isUploadedFile(value)) return `Please upload a valid file for: ${rule.label}.`;
      const prefix = `${invitationId}/${rule.id}/`;
      if (!value.path.startsWith(prefix) || value.path.includes("..") || value.path.startsWith("/")) {
        return `The uploaded file for "${rule.label}" is not valid for this invitation. Please upload it again.`;
      }
      const fileName = value.path.slice(prefix.length);
      if (!fileName || fileName.includes("/")) return `The uploaded file for "${rule.label}" is invalid.`;
      const { data: listed, error } = await supabase.storage.from(BUCKET).list(`${invitationId}/${rule.id}`, {
        limit: 100,
        search: fileName,
      });
      if (error) {
        console.error("Uploaded file verification failed:", error);
        return "Unable to verify an uploaded file. Please try again.";
      }
      if (!listed?.some((item) => item.name === fileName)) {
        return `The uploaded file for "${rule.label}" could not be verified. Please upload it again.`;
      }
      continue;
    }

    if (rule.type === "checkbox") {
      if (!Array.isArray(value) || !value.every((item) => typeof item === "string")) return `Please select valid options for: ${rule.label}.`;
      if (new Set(value).size !== value.length || value.some((item) => !rule.options.includes(item))) return `One or more selected options are invalid for: ${rule.label}.`;
      continue;
    }

    if (typeof value !== "string") return `Please enter a valid answer for: ${rule.label}.`;
    const answer = value.trim();
    if (answer.length > MAX_ANSWER_LENGTH) return `The answer for "${rule.label}" is too long.`;
    if (["select", "radio"].includes(rule.type) && !rule.options.includes(answer)) return `Please choose a valid option for: ${rule.label}.`;
    if (rule.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(answer)) return `Please enter a valid email address for: ${rule.label}.`;
    if (rule.type === "number" && !Number.isFinite(Number(answer))) return `Please enter a valid number for: ${rule.label}.`;
    if (rule.type === "date") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(answer)) return `Please enter a valid date for: ${rule.label}.`;
      const date = new Date(`${answer}T00:00:00.000Z`);
      if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== answer) return `Please enter a valid date for: ${rule.label}.`;
    }
    if (rule.type === "url") {
      try {
        const parsed = new URL(answer);
        if (!["http:", "https:"].includes(parsed.protocol)) return `Please enter a valid website URL for: ${rule.label}.`;
      } catch {
        return `Please enter a valid website URL for: ${rule.label}.`;
      }
    }
  }
  return null;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { token } = await context.params;
    if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) return invalidInvitation();

    let body: SubmitBody;
    try { body = await request.json() as SubmitBody; }
    catch { return badRequest("Invalid submission data."); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return badRequest("Invalid submission data.");

    const clientName = typeof body.clientName === "string" ? body.clientName.trim() : "";
    if (clientName.length > 200) return badRequest("Client name must not exceed 200 characters.");
    if (!body.answers || typeof body.answers !== "object" || Array.isArray(body.answers)) return badRequest("Valid onboarding answers are required.");

    const answers = body.answers;
    if (Object.keys(answers).length === 0) return badRequest("Please complete the onboarding form before submitting.");
    if (JSON.stringify(answers).length > 1_000_000) return json({ success: false, error: "Your submission is too large. Please reduce the amount of data." }, 413);

    const supabase = getServiceClient();
    const { data: invitation, error: invitationError } = await supabase
      .from("client_onboarding_invitations")
      .select("id, form_id, email, status, expires_at")
      .eq("token_hash", hashInvitationToken(token))
      .maybeSingle();

    if (invitationError) {
      console.error("Fetch invitation error:", invitationError);
      return json({ success: false, error: "Unable to verify your invitation." }, 500);
    }
    if (!invitation) return invalidInvitation();
    if (invitation.status === "submitted") return json({ success: false, error: "This onboarding form has already been submitted.", submitted: true }, 409);
    if (invitation.status !== "sent") return invalidInvitation(410);

    const expiry = invitation.expires_at ? new Date(invitation.expires_at).getTime() : NaN;
    if (!Number.isFinite(expiry) || expiry <= Date.now()) {
      await supabase.from("client_onboarding_invitations")
        .update({ status: "expired", updated_at: new Date().toISOString() })
        .eq("id", invitation.id).eq("status", "sent");
      return json({ success: false, error: "Your invitation has expired. Please contact the VAI SPACE team for a new link.", expired: true }, 410);
    }

    const { data: form, error: formError } = await supabase
      .from("client_onboarding_forms")
      .select("id, status, steps")
      .eq("id", invitation.form_id)
      .maybeSingle();
    if (formError) {
      console.error("Fetch form error:", formError);
      return json({ success: false, error: "Unable to verify the onboarding form." }, 500);
    }
    if (!form || form.status !== "published") return invalidInvitation();

    const { rules, error: rulesError } = buildQuestionRules(form.steps);
    if (rulesError) {
      console.error("Invalid published onboarding form:", rulesError);
      return json({ success: false, error: "This onboarding form is not configured correctly. Please contact the VAI SPACE team." }, 500);
    }

    const validationError = await validateAnswers(supabase, answers, rules, invitation.id);
    if (validationError) return badRequest(validationError);

    const { data: transactionResult, error: transactionError } = await supabase.rpc(
      "submit_client_onboarding_response",
      {
        p_form_id: invitation.form_id,
        p_invitation_id: invitation.id,
        p_client_name: clientName || null,
        p_email: invitation.email,
        p_answers: answers,
      }
    );

    if (transactionError) {
      if (transactionError.message?.includes("INVITATION_UNAVAILABLE") ||
          transactionError.message?.includes("INVITATION_UPDATE_FAILED")) {
        return json({ success: false, error: "This invitation is no longer available or has already been submitted.", submitted: true }, 409);
      }
      if (transactionError.code === "23505") return json({ success: false, error: "This onboarding form has already been submitted.", submitted: true }, 409);
      console.error("Onboarding transaction error:", transactionError);
      return json({ success: false, error: "Unable to save your onboarding responses." }, 500);
    }

    const saved = Array.isArray(transactionResult) ? transactionResult[0] : null;
    if (!saved?.response_id || !saved?.submitted_at) {
      console.error("Unexpected onboarding transaction result:", transactionResult);
      return json({ success: false, error: "Your submission could not be confirmed." }, 500);
    }

    return json({
      success: true,
      message: "Your onboarding form has been submitted successfully.",
      responseId: saved.response_id,
      submittedAt: saved.submitted_at,
    });
  } catch (error) {
    console.error("Submit onboarding form error:", error);
    return json({ success: false, error: "Unable to submit your onboarding form." }, 500);
  }
}
