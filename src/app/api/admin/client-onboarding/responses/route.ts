
import { NextResponse } from "next/server";
import { authorizeOnboardingAdmin } from "@/lib/client-onboarding/auth";

export const runtime = "nodejs";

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

    // Optional form ID filter
    if (formId && !UUID_REGEX.test(formId)) {
      return NextResponse.json(
        { success: false, error: "Invalid form ID." },
        { status: 400 }
      );
    }

    // Retrieve submitted responses
    let query = auth.adminClient
      .from("client_onboarding_responses")
      .select(
        "id, form_id, invitation_id, client_name, email, answers, submitted_at, created_at"
      )
      .order("submitted_at", { ascending: false })
      .limit(1000);

    if (formId) {
      query = query.eq("form_id", formId);
    }

    if (email) {
      query = query.ilike("email", email);
    }

    if (search) {
      const safeSearch = search.replace(/[,%()]/g, "");
      if (safeSearch) {
        query = query.or(
          `email.ilike.%${safeSearch}%,client_name.ilike.%${safeSearch}%`
        );
      }
    }

    const { data: responseData, error: responseError } = await query;

    if (responseError) {
      console.error("Fetch onboarding responses error:", responseError);

      return NextResponse.json(
        {
          success: false,
          error: "Unable to retrieve client responses.",
        },
        { status: 500 }
      );
    }

    const responses = responseData ?? [];

    // Retrieve associated form names
    const formIds = [
      ...new Set(responses.map((response) => response.form_id)),
    ];

    let formNameMap: Record<string, string> = {};

    if (formIds.length > 0) {
      const { data: forms, error: formsError } = await auth.adminClient
        .from("client_onboarding_forms")
        .select("id, form_name")
        .in("id", formIds);

      if (formsError) {
        console.error("Fetch onboarding form names error:", formsError);

        return NextResponse.json(
          {
            success: false,
            error: "Unable to retrieve associated form details.",
          },
          { status: 500 }
        );
      }

      formNameMap = Object.fromEntries(
        (forms ?? []).map((form) => [form.id, form.form_name])
      );
    }

    // Format responses for the admin frontend
    const formattedResponses = responses.map((response) => ({
      id: response.id,
      formId: response.form_id,
      formName: formNameMap[response.form_id] ?? "Client Onboarding",
      invitationId: response.invitation_id,
      clientName: response.client_name ?? "",
      email: response.email,
      answers: response.answers ?? {},
      submittedAt: response.submitted_at,
      createdAt: response.created_at,
    }));

    return NextResponse.json({
      success: true,
      total: formattedResponses.length,
      responses: formattedResponses,
    });
  } catch (error) {
    console.error("Onboarding responses API error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to load onboarding responses.",
      },
      { status: 500 }
    );
  }
}
