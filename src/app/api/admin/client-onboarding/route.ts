
import { NextResponse } from "next/server";
import { authorizeOnboardingAdmin } from "@/lib/client-onboarding/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_STATUSES = ["draft", "published", "archived"] as const;

type FormStatus = (typeof ALLOWED_STATUSES)[number];

export async function GET(request: Request) {
  const auth = await authorizeOnboardingAdmin(request);

  if (!auth.success) {
    return auth.response;
  }

  try {
    const { searchParams } = new URL(request.url);
    const requestedStatus = searchParams.get("status");

    if (
      requestedStatus &&
      !ALLOWED_STATUSES.includes(requestedStatus as FormStatus)
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid form status filter.",
        },
        { status: 400 }
      );
    }

    let query = auth.adminClient
      .from("client_onboarding_forms")
      .select(
        "id, form_name, details, steps, status, published_at, created_by, updated_by, created_at, updated_at"
      )
      .order("updated_at", { ascending: false });

    if (requestedStatus) {
      query = query.eq("status", requestedStatus as FormStatus);
    }

    const { data: forms, error } = await query;

    if (error) {
      console.error("Admin onboarding forms lookup failed:", error);

      return NextResponse.json(
        {
          success: false,
          error: "Unable to retrieve onboarding forms.",
        },
        { status: 500 }
      );
    }

    const allForms = forms ?? [];

    // The most recently updated published form is the shared live form.
    const latestPublishedForm =
      requestedStatus && requestedStatus !== "published"
        ? null
        : allForms.find((form) => form.status === "published") ?? null;

    return NextResponse.json({
      success: true,
      forms: allForms,
      latestPublishedForm,
    });
  } catch (error) {
    console.error("Admin onboarding forms GET error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "An unexpected error occurred while retrieving forms.",
      },
      { status: 500 }
    );
  }
}
