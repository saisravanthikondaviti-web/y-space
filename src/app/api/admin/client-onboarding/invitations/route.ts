
import { NextResponse } from "next/server";
import { authorizeOnboardingAdmin } from "@/lib/client-onboarding/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  const auth = await authorizeOnboardingAdmin(request);

  if (!auth.success) {
    return auth.response;
  }

  try {
    const { searchParams } = new URL(request.url);

    const formId = searchParams.get("formId");
    const email = searchParams.get("email")?.trim().toLowerCase();
    const search = searchParams.get("search")?.trim();
    const status = searchParams.get("status")?.trim();

    if (formId && !UUID_REGEX.test(formId)) {
      return NextResponse.json(
        { success: false, error: "Invalid form ID." },
        { status: 400 }
      );
    }

    const allowedStatuses = [
      "pending",
      "sent",
      "submitted",
      "expired",
      "failed",
    ];

    if (status && !allowedStatuses.includes(status)) {
      return NextResponse.json(
        { success: false, error: "Invalid invitation status." },
        { status: 400 }
      );
    }

    let query = auth.adminClient
      .from("client_onboarding_invitations")
      .select(
        "id, form_id, email, status, sent_at, expires_at, submitted_at, created_by, created_at, updated_at"
      )
      .order("created_at", { ascending: false })
      .limit(1000);

    if (formId) {
      query = query.eq("form_id", formId);
    }

    if (email) {
      query = query.ilike("email", email);
    }

    if (status) {
      query = query.eq("status", status);
    }

    if (search) {
      const safeSearch = search.replace(/[,%()]/g, "");

      if (safeSearch) {
        query = query.ilike("email", `%${safeSearch}%`);
      }
    }

    const { data: invitationData, error: invitationError } =
      await query;

    if (invitationError) {
      console.error("Fetch onboarding invitations error:", {
        message: invitationError.message,
        code: invitationError.code,
      });

      return NextResponse.json(
        {
          success: false,
          error: "Unable to retrieve invitation history.",
        },
        { status: 500 }
      );
    }

    const invitations = invitationData ?? [];

    const formIds = [
      ...new Set(invitations.map((item) => item.form_id)),
    ];

    const creatorIds = [
      ...new Set(
        invitations
          .map((item) => item.created_by)
          .filter((id): id is string => Boolean(id))
      ),
    ];

    let formMap: Record<string, string> = {};

    if (formIds.length > 0) {
      const { data: forms, error: formsError } =
        await auth.adminClient
          .from("client_onboarding_forms")
          .select("id, form_name")
          .in("id", formIds);

      if (formsError) {
        console.error("Invitation form lookup failed:", {
          message: formsError.message,
          code: formsError.code,
        });

        return NextResponse.json(
          {
            success: false,
            error: "Unable to retrieve invitation form details.",
          },
          { status: 500 }
        );
      }

      formMap = Object.fromEntries(
        (forms ?? []).map((form) => [
          form.id,
          form.form_name,
        ])
      );
    }

    // We intentionally return the creator's ID rather than querying
    // an assumed admin-profile table with unknown column names.
    const formattedInvitations = invitations.map((item) => ({
      id: item.id,
      formId: item.form_id,
      formName: formMap[item.form_id] ?? "Client Onboarding",
      email: item.email,
      status: item.status,
      sentAt: item.sent_at,
      expiresAt: item.expires_at,
      submittedAt: item.submitted_at,
      createdBy: item.created_by,
      createdAt: item.created_at,
      updatedAt: item.updated_at,
    }));

    return NextResponse.json({
      success: true,
      total: formattedInvitations.length,
      invitations: formattedInvitations,
    });
  } catch (error) {
    console.error("Onboarding invitations API error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to load invitation history.",
      },
      { status: 500 }
    );
  }
}
