
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { hashInvitationToken } from "@/lib/client-onboarding/tokens";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{
    token: string;
  }>;
};

function getServiceClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Missing Supabase server environment variables.");
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

function jsonResponse(
  body: Record<string, unknown>,
  status = 200
) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}

export async function GET(
  _request: Request,
  context: RouteContext
) {
  try {
    const { token } = await context.params;

    // Invitation tokens are 32 random bytes encoded as base64url.
    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
      return jsonResponse(
        { success: false, error: "Invalid invitation link." },
        400
      );
    }

    const supabase = getServiceClient();
    const tokenHash = hashInvitationToken(token);

    // Find the invitation using its hashed token.
    const { data: invitation, error: invitationError } =
      await supabase
        .from("client_onboarding_invitations")
        .select("id, form_id, email, status, expires_at")
        .eq("token_hash", tokenHash)
        .maybeSingle();

    if (invitationError) {
      console.error("Invitation lookup failed:", invitationError);

      return jsonResponse(
        { success: false, error: "Unable to verify this invitation." },
        500
      );
    }

    if (!invitation) {
      return jsonResponse(
        { success: false, error: "This invitation link is invalid." },
        404
      );
    }

    if (invitation.status === "submitted") {
      return jsonResponse(
        {
          success: false,
          error: "This onboarding form has already been submitted.",
        },
        409
      );
    }

    if (invitation.status === "revoked") {
      return jsonResponse(
        { success: false, error: "This invitation has been revoked." },
        410
      );
    }

    if (invitation.status === "expired") {
      return jsonResponse(
        { success: false, error: "This invitation has expired." },
        410
      );
    }

    if (invitation.status !== "sent") {
      return jsonResponse(
        {
          success: false,
          error: "This invitation is not available yet.",
        },
        403
      );
    }

    // Check invitation expiry.
    const expiryTime = new Date(invitation.expires_at).getTime();

    if (!Number.isFinite(expiryTime) || expiryTime <= Date.now()) {
      await supabase
        .from("client_onboarding_invitations")
        .update({
          status: "expired",
          updated_at: new Date().toISOString(),
        })
        .eq("id", invitation.id);

      return jsonResponse(
        { success: false, error: "This invitation has expired." },
        410
      );
    }

    // Retrieve the published onboarding form.
    const { data: form, error: formError } = await supabase
      .from("client_onboarding_forms")
      .select("id, form_name, details, steps, status")
      .eq("id", invitation.form_id)
      .maybeSingle();

    if (formError) {
      console.error("Onboarding form lookup failed:", formError);

      return jsonResponse(
        { success: false, error: "Unable to load the onboarding form." },
        500
      );
    }

    if (!form || form.status !== "published") {
      return jsonResponse(
        {
          success: false,
          error: "This onboarding form is no longer available.",
        },
        404
      );
    }

    return jsonResponse({
      success: true,
      invitation: {
        email: invitation.email,
        expiresAt: invitation.expires_at,
      },
      form: {
        id: form.id,
        formName: form.form_name,
        details: form.details ?? {},
        steps: form.steps ?? [],
      },
    });
  } catch (error) {
    console.error("Public onboarding GET error:", error);

    return jsonResponse(
      {
        success: false,
        error: "Something went wrong while loading the invitation.",
      },
      500
    );
  }
}
