import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { hashInvitationToken } from "@/lib/client-onboarding/tokens";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ token: string }> };

const BUCKET = "client-onboarding-files";
const MAX_FILE_SIZE = 10 * 1024 * 1024;

const ALLOWED_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/zip",
]);

function json(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}

function getServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Missing Supabase server environment variables.");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function safeFileName(name: string) {
  const cleaned = name
    .normalize("NFKD")
    .replace(/[^\w.\-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^[_\.]+|[_\.]+$/g, "")
    .slice(-100);
  return cleaned || "upload";
}

function invitationUnavailable(status = 404) {
  return json({ success: false, error: "This invitation link is invalid or unavailable." }, status);
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { token } = await context.params;
    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return invitationUnavailable();

    const formData = await request.formData();
    const file = formData.get("file");
    const questionId = formData.get("questionId");

    if (!(file instanceof File)) return json({ success: false, error: "Choose a file to upload." }, 400);
    if (typeof questionId !== "string" || !questionId.trim() || questionId.length > 128) {
      return json({ success: false, error: "Invalid file question." }, 400);
    }
    if (file.size <= 0) return json({ success: false, error: "The selected file is empty." }, 400);
    if (file.size > MAX_FILE_SIZE) return json({ success: false, error: "Each file must be 10 MB or smaller." }, 413);
    if (!ALLOWED_TYPES.has(file.type)) {
      return json({ success: false, error: "This file type is not supported. Upload a PDF, image, Office document, or ZIP file." }, 415);
    }

    const supabase = getServiceClient();
    const { data: invitation, error: invitationError } = await supabase
      .from("client_onboarding_invitations")
      .select("id, form_id, status, expires_at")
      .eq("token_hash", hashInvitationToken(token))
      .maybeSingle();

    if (invitationError) {
      console.error("Upload invitation lookup failed:", invitationError);
      return json({ success: false, error: "Unable to verify this invitation." }, 500);
    }
    if (!invitation) return invitationUnavailable();
    if (invitation.status === "submitted") return invitationUnavailable(409);
    if (invitation.status !== "sent") return invitationUnavailable(410);

    const expiry = invitation.expires_at ? new Date(invitation.expires_at).getTime() : NaN;
    if (!Number.isFinite(expiry) || expiry <= Date.now()) {
      await supabase.from("client_onboarding_invitations")
        .update({ status: "expired", updated_at: new Date().toISOString() })
        .eq("id", invitation.id)
        .eq("status", "sent");
      return json({ success: false, error: "This invitation has expired. Please contact the VAI SPACE team." }, 410);
    }

    const { data: form, error: formError } = await supabase
      .from("client_onboarding_forms")
      .select("id, status, steps")
      .eq("id", invitation.form_id)
      .maybeSingle();

    if (formError) {
      console.error("Upload form lookup failed:", formError);
      return json({ success: false, error: "Unable to verify the onboarding form." }, 500);
    }
    if (!form || form.status !== "published" || !Array.isArray(form.steps)) return invitationUnavailable();

    const questionExists = form.steps.some((step: any) =>
      Array.isArray(step?.questions) &&
      step.questions.some((question: any) =>
        question?.id === questionId && String(question?.type).toLowerCase() === "file"
      )
    );
    if (!questionExists) return json({ success: false, error: "This file question does not belong to the invitation." }, 400);

    const extension = safeFileName(file.name).split(".").pop()?.toLowerCase() || "bin";
    const storedName = `${randomUUID()}.${extension}`;
    const path = `${invitation.id}/${questionId}/${storedName}`;
    const bytes = Buffer.from(await file.arrayBuffer());

    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(path, bytes, {
        contentType: file.type,
        cacheControl: "0",
        upsert: false,
      });

    if (uploadError) {
      console.error("Private onboarding upload failed:", uploadError);
      return json({ success: false, error: "The file could not be uploaded. Please try again." }, 500);
    }

    return json({
      success: true,
      file: {
        bucket: BUCKET,
        path,
        name: safeFileName(file.name),
        type: file.type,
        size: file.size,
      },
    });
  } catch (error) {
    console.error("Onboarding file upload error:", error);
    return json({ success: false, error: "Unable to upload this file." }, 500);
  }
}
