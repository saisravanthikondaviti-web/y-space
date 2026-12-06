
import { NextResponse } from "next/server";

import { authorizeOnboardingAdmin } from "@/lib/client-onboarding/auth";

import {
  generateInvitationToken,
  hashInvitationToken,
  getInvitationExpiry,
} from "@/lib/client-onboarding/tokens";

import { sendClientOnboardingInvitation } from "@/lib/client-onboarding/email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SendInvitationBody = {
  formId?: string;
  emails?: string[];
};

type InvitationResult = {
  email: string;
  success: boolean;
  message: string;
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getSafeErrorMessage(error: unknown): string {
  let message = "An unexpected error occurred.";
  let code = "";

  if (error instanceof Error) {
    message = error.message;
    code = (error as Error & { code?: string }).code || "";
  } else if (typeof error === "object" && error !== null) {
    const err = error as {
      message?: string;
      code?: string;
    };

    message = err.message || message;
    code = err.code || "";
  } else if (typeof error === "string") {
    message = error;
  }

  // Never expose SMTP credentials.
  const secrets = [
    process.env.SMTP_PASS,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
  ].filter((value): value is string => Boolean(value));

  for (const secret of secrets) {
    message = message.split(secret).join("[REDACTED]");
  }

  // Remove common credential patterns from error messages.
  message = message
    .replace(/password\s*[=:]\s*\S+/gi, "password=[REDACTED]")
    .replace(/authorization\s*[=:]\s*\S+/gi, "authorization=[REDACTED]");

  return code ? `${code}: ${message}` : message;
}

function jsonError(message: string, status: number) {
  return NextResponse.json(
    {
      success: false,
      error: message,
    },
    { status }
  );
}

export async function POST(request: Request) {
  try {
    // --------------------------------------------------
    // 1. ADMIN AUTHORIZATION
    // --------------------------------------------------

    const auth = await authorizeOnboardingAdmin(request);

    if (!auth.success) {
      return auth.response;
    }

    // --------------------------------------------------
    // 2. REQUEST BODY VALIDATION
    // --------------------------------------------------

    let body: SendInvitationBody;

    try {
      body = (await request.json()) as SendInvitationBody;
    } catch {
      return jsonError("Invalid request body.", 400);
    }

    if (
      typeof body.formId !== "string" ||
      !UUID_REGEX.test(body.formId)
    ) {
      return jsonError("A valid form ID is required.", 400);
    }

    if (!Array.isArray(body.emails) || body.emails.length === 0) {
      return jsonError(
        "At least one email address is required.",
        400
      );
    }

    if (body.emails.length > 50) {
      return jsonError(
        "You can send invitations to a maximum of 50 email addresses at once.",
        400
      );
    }

    // Normalize and remove duplicates.
    const emails = [
      ...new Set(
        body.emails
          .filter(
            (email): email is string =>
              typeof email === "string"
          )
          .map((email) => email.trim().toLowerCase())
          .filter(Boolean)
      ),
    ];

    if (emails.length === 0) {
      return jsonError(
        "No valid email addresses were provided.",
        400
      );
    }

    const invalidEmails = emails.filter(
      (email) =>
        email.length > 254 ||
        !EMAIL_REGEX.test(email)
    );

    if (invalidEmails.length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: "One or more email addresses are invalid.",
          invalidEmails,
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------
    // 3. VERIFY FORM
    // --------------------------------------------------

    const { data: form, error: formError } =
      await auth.adminClient
        .from("client_onboarding_forms")
        .select("id, form_name, status")
        .eq("id", body.formId)
        .maybeSingle();

    if (formError) {
      console.error("Fetch onboarding form error:", {
        message: formError.message,
        code: formError.code,
      });

      return jsonError(
        "Unable to retrieve the onboarding form.",
        500
      );
    }

    if (!form) {
      return jsonError(
        "The onboarding form could not be found.",
        404
      );
    }

    if (form.status !== "published") {
      return jsonError(
        "Only published forms can be sent to clients.",
        400
      );
    }

    // --------------------------------------------------
    // 4. SEND INDIVIDUAL INVITATIONS
    // --------------------------------------------------

    const results: InvitationResult[] = [];

    for (const email of emails) {
      let invitationId: string | null = null;

      try {
        // Check existing invitation.
        const { data: existingInvitation, error: existingError } =
          await auth.adminClient
            .from("client_onboarding_invitations")
            .select("id, status")
            .eq("form_id", form.id)
            .eq("email", email)
            .maybeSingle();

        if (existingError) {
          throw new Error(
            `Database lookup failed: ${existingError.message}`
          );
        }

        // Do not resend to clients who already submitted.
        if (existingInvitation?.status === "submitted") {
          results.push({
            email,
            success: false,
            message: "This client has already submitted the form.",
          });

          continue;
        }

        // Generate a secure invitation token.
        const token = generateInvitationToken();
        const tokenHash = hashInvitationToken(token);
        const expiresAt = getInvitationExpiry(7);

        // Save the hashed token before sending the email.
        const { data: invitation, error: invitationError } =
          await auth.adminClient
            .from("client_onboarding_invitations")
            .upsert(
              {
                form_id: form.id,
                email,
                token_hash: tokenHash,
                status: "pending",
                sent_at: null,
                expires_at: expiresAt,
                submitted_at: null,
                created_by: auth.user.id,
                updated_at: new Date().toISOString(),
              },
              {
                onConflict: "form_id,email",
              }
            )
            .select("id")
            .single();

        if (invitationError || !invitation) {
          throw new Error(
            `Unable to save invitation: ${
              invitationError?.message || "No invitation record returned."
            }`
          );
        }

        invitationId = invitation.id;

        // Send invitation through Nodemailer.
        const emailResult =
          await sendClientOnboardingInvitation({
            email,
            formName: form.form_name,
            token,
            expiresAt,
          });

        if (!emailResult.success) {
          throw new Error("The email service did not confirm delivery.");
        }

        // Update status after successful SMTP acceptance.
        const { error: updateError } =
          await auth.adminClient
            .from("client_onboarding_invitations")
            .update({
              status: "sent",
              sent_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            })
            .eq("id", invitationId);

        if (updateError) {
          console.error(
            "Invitation sent but database status update failed:",
            {
              email,
              invitationId,
              error: updateError.message,
            }
          );

          results.push({
            email,
            success: true,
            message:
              "The email was accepted by the mail server, but the invitation status could not be updated. Please check the admin records.",
          });

          continue;
        }

        results.push({
          email,
          success: true,
          message: "Invitation email sent successfully.",
        });
      } catch (error) {
        const errorMessage = getSafeErrorMessage(error);

        console.error("Client onboarding invitation failed:", {
          email,
          invitationId,
          error: errorMessage,
          timestamp: new Date().toISOString(),
        });

        results.push({
          email,
          success: false,
          message: `Invitation failed: ${errorMessage}`,
        });
      }
    }

    // --------------------------------------------------
    // 5. FINAL RESPONSE
    // --------------------------------------------------

    const sentCount = results.filter(
      (item) => item.success
    ).length;

    const failedCount = results.length - sentCount;

    return NextResponse.json(
      {
        success: sentCount > 0,
        message:
          sentCount > 0
            ? `${sentCount} invitation(s) sent successfully.`
            : "No invitations could be sent. Check the individual error messages.",
        sentCount,
        failedCount,
        totalCount: results.length,
        results,
      },
      {
        status: 200,
      }
    );
  } catch (error) {
    const errorMessage = getSafeErrorMessage(error);

    console.error("Send onboarding invitations API error:", {
      error: errorMessage,
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json(
      {
        success: false,
        error: `Server error: ${errorMessage}`,
      },
      { status: 500 }
    );
  }
}
