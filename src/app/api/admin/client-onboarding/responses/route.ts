
import { NextResponse } from "next/server";
import { authorizeOnboardingAdmin } from "@/lib/client-onboarding/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await authorizeOnboardingAdmin(request);

  if (!auth.success) {
    return auth.response;
  }

  try {
    const { searchParams } = new URL(request.url);

    const formId = searchParams.get("formId");
    const email = searchParams.get("email");
    const search = searchParams.get("search");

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
      query = query.ilike("email", `%${email}%`);
    }

    if (search) {
      query = query.or(
        `client_name.ilike.%${search}%,email.ilike.%${search}%`
      );
    }

    const { data: responses, error: responseError } = await query;

    if (responseError) {
      console.error("Client onboarding responses query failed:", responseError);

      return NextResponse.json(
        {
          success: false,
          error: "Unable to load onboarding responses.",
        },
        { status: 500 }
      );
    }

    const formIds = [
      ...new Set(
        (responses ?? [])
          .map((response) => response.form_id)
          .filter((id): id is string => Boolean(id))
      ),
    ];

    let forms: Array<{
      id: string;
      form_name: string;
      details: Record<string, unknown> | null;
      steps: unknown[] | null;
    }> = [];

    if (formIds.length > 0) {
      const { data: formData, error: formError } = await auth.adminClient
        .from("client_onboarding_forms")
        .select("id, form_name, details, steps")
        .in("id", formIds);

      if (formError) {
        console.error("Historical onboarding forms query failed:", formError);

        return NextResponse.json(
          {
            success: false,
            error: "Unable to load the original onboarding form versions.",
          },
          { status: 500 }
        );
      }

      forms = (formData ?? []) as typeof forms;
    }

    const formsById = new Map(forms.map((form) => [form.id, form]));

    const formattedResponses = (responses ?? []).map((response) => {
      const originalForm = response.form_id
        ? formsById.get(response.form_id)
        : undefined;

      return {
        id: response.id,
        formId: response.form_id,
        invitationId: response.invitation_id,
        clientName: response.client_name,
        email: response.email,
        answers: response.answers ?? {},
        submittedAt: response.submitted_at,
        createdAt: response.created_at,

        // Original form version associated with this submission.
        formName: originalForm?.form_name ?? "Onboarding form",
        formDetails: originalForm?.details ?? {},
        formSteps: originalForm?.steps ?? [],
      };
    });

    return NextResponse.json({
      success: true,
      total: formattedResponses.length,
      responses: formattedResponses,
    });
  } catch (error) {
    console.error("Client onboarding responses API error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "An unexpected error occurred while loading responses.",
      },
      { status: 500 }
    );
  }
}
