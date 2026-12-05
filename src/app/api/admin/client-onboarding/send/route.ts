
import { NextResponse } from "next/server";
import { authorizeOnboardingAdmin } from "@/lib/client-onboarding/auth";
import {
  generateInvitationToken,
  hashInvitationToken,
  getInvitationExpiry,
} from "@/lib/client-onboarding/tokens";
import { sendClientOnboardingInvitation } from "@/lib/client-onboarding/email";

export const runtime = "nodejs";

type SendInvitationBody = {
  formId?: string;
  emails?: string[];
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request) {
  const auth = await authorizeOnboardingAdmin(request);

  if (!auth.success) {
    return auth.response;
  }

  try {
    const body = (await request.json()) as SendInvitationBody;

    // Validate form ID
    if (
      typeof body.formId !== "string" ||
      !UUID_REGEX.test(body.formId)
    ) {
      return NextResponse.json(
        { success: false, error: "A valid form ID is required." },
        { status: 400 }
      );
    }

    // Validate email list
    if (!Array.isArray(body.emails) || body.emails.length === 0) {
      return NextResponse.json(
        { success: false, error: "At least one email address is required." },
        { status: 400 }
      );
    }

    if (body.emails.length > 50) {
      return NextResponse.json(
        { success: false, error: "You can send invitations to a maximum of 50 email addresses at once." },
        { status: 400 }
      );
    }

    const emails = [
      ...new Set(
        body.emails
          .filter((email): email is string => typeof email === "string")
          .map((email) => email.trim().toLowerCase())
          .filter(Boolean)
      ),
    ];

    if (emails.length === 0) {
      return NextResponse.json(
        { success: false, error: "No valid email addresses were provided." },
        { status: 400 }
      );
    }

    const invalidEmails = emails.filter(
      (email) => email.length > 254 || !EMAIL_REGEX.test(email)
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

    // Confirm that the form exists and is published
    const { data: form, error: formError } = await auth.adminClient
      .from("client_onboarding_forms")
      .select("id, form_name, status")
      .eq("id", body.formId)
      .maybeSingle();

    if (formError) {
      console.error("Fetch onboarding form error:", formError);

      return NextResponse.json(
        { success: false, error: "Unable to retrieve the onboarding form." },
        { status: 500 }
      );
    }

    if (!form) {
      return NextResponse.json(
        { success: false, error: "The onboarding form could not be found." },
        { status: 404 }
      );
    }

    if (form.status !== "published") {
      return NextResponse.json(
        {
          success: false,
          error: "Only published forms can be sent to clients.",
        },
        { status: 400 }
      );
    }

    const results: {
      email: string;
      success: boolean;
      message: string;
    }[] = [];

    // Process each invitation separately so one failure
    // does not prevent other invitations from being sent.
    for (const email of emails) {
      try {
        const { data: existingInvitation, error: existingError } =
          await auth.adminClient
            .from("client_onboarding_invitations")
            .select("id, status")
            .eq("form_id", form.id)
            .eq("email", email)
            .maybeSingle();

        if (existingError) {
          throw existingError;
        }

        // Do not invite a client who has already submitted.
        if (existingInvitation?.status === "submitted") {
          results.push({
            email,
            success: false,
            message: "This client has already submitted the form.",
          });

          continue;
        }

        // Generate a new token for this invitation.
        const token = generateInvitationToken();
        const tokenHash = hashInvitationToken(token);
        const expiresAt = getInvitationExpiry(7);

        // Save only the token hash, never the raw token.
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
          throw invitationError || new Error("Unable to save invitation.");
        }

        // Send the actual invitation email.
        const emailResult = await sendClientOnboardingInvitation({
          email,
          formName: form.form_name,
          token,
          expiresAt,
        });

        if (!emailResult.success) {
          throw new Error("Email delivery failed.");
        }

        // Mark invitation as sent.
        const { error: updateError } = await auth.adminClient
          .from("client_onboarding_invitations")
          .update({
            status: "sent",
            sent_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq("id", invitation.id);

        if (updateError) {
          console.error("Invitation status update error:", updateError);

          results.push({
            email,
            success: false,
            message:
              "The email was sent, but its delivery status could not be updated.",
          });

          continue;
        }

        results.push({
          email,
          success: true,
          message: "Invitation email sent successfully.",
        });
      } catch (error) {
        console.error(`Invitation error for ${email}:`, error);

        results.push({
          email,
          success: false,
          message: "Unable to send the invitation email.",
        });
      }
    }

    const sentCount = results.filter((item) => item.success).length;
    const failedCount = results.length - sentCount;

    return NextResponse.json({
      success: sentCount > 0,
      message:
        sentCount > 0
          ? `${sentCount} invitation(s) sent successfully.`
          : "No invitations could be sent.",
      sentCount,
      failedCount,
      results,
    });
  } catch (error) {
    console.error("Send onboarding invitations error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Invalid request or server error.",
      },
      { status: 500 }
    );
  }
}
