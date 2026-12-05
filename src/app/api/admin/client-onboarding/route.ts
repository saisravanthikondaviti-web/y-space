
import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{
    token: string;
  }>;
};

function getAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Missing Supabase environment variables.");
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function invalidInvitation() {
  return NextResponse.json(
    {
      success: false,
      error: "This invitation link is invalid or no longer available.",
    },
    { status: 404 }
  );
}

export async function GET(
  _request: Request,
  context: RouteContext
) {
  try {
    const { token } = await context.params;

    // Validate token format before querying the database.
    if (
      typeof token !== "string" ||
      !/^[A-Za-z0-9_-]{43}$/.test(token)
    ) {
      return invalidInvitation();
    }

    const tokenHash = hashToken(token);
    const supabase = getAdminClient();

    // Find invitation using the hashed token.
    const { data: invitation, error: invitationError } =
      await supabase
        .from("client_onboarding_invitations")
        .select(
          "id, form_id, email, status, expires_at, submitted_at"
        )
        .eq("token_hash", tokenHash)
        .maybeSingle();

    if (invitationError) {
      console.error("Fetch onboarding invitation error:", invitationError);

      return NextResponse.json(
        {
          success: false,
          error: "Unable to verify your invitation.",
        },
        { status: 500 }
      );
    }

    if (!invitation) {
      return invalidInvitation();
    }

    // Only successfully sent invitations can be opened.
    if (invitation.status !== "sent") {
      if (invitation.status === "submitted") {
        return NextResponse.json(
          {
            success: false,
            error: "This onboarding form has already been submitted.",
            submitted: true,
          },
          { status: 409 }
        );
      }

      return invalidInvitation();
    }

    // Check invitation expiry.
    if (
      invitation.expires_at &&
      new Date(invitation.expires_at).getTime() <= Date.now()
    ) {
      const { error: expiryError } = await supabase
        .from("client_onboarding_invitations")
        .update({
          status: "expired",
          updated_at: new Date().toISOString(),
        })
        .eq("id", invitation.id)
        .eq("status", "sent");

      if (expiryError) {
        console.error("Update expired invitation error:", expiryError);
      }

      return NextResponse.json(
        {
          success: false,
          error: "This invitation has expired. Please contact the VAISPACE team for a new link.",
          expired: true,
        },
        { status: 410 }
      );
    }

    // Retrieve the published form.
    const { data: form, error: formError } = await supabase
      .from("client_onboarding_forms")
      .select("id, form_name, details, steps, status")
      .eq("id", invitation.form_id)
      .maybeSingle();

    if (formError) {
      console.error("Fetch onboarding form error:", formError);

      return NextResponse.json(
        {
          success: false,
          error: "Unable to load the onboarding form.",
        },
        { status: 500 }
      );
    }

    if (!form || form.status !== "published") {
      return invalidInvitation();
    }

    return NextResponse.json({
      success: true,
      invitation: {
        email: invitation.email,
        expiresAt: invitation.expires_at,
      },
      form: {
        id: form.id,
        formName: form.form_name,
        details: form.details,
        steps: form.steps,
      },
    });
  } catch (error) {
    console.error("Public onboarding form API error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to load the onboarding form.",
      },
      { status: 500 }
    );
  }
}
