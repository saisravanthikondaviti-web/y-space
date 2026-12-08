
import { NextResponse } from "next/server";
import { authorizeOnboardingAdmin } from "@/lib/client-onboarding/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PublishBody = {
  formId?: string;
  formName?: string;
  details?: Record<string, unknown>;
  steps?: unknown[];
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const auth = await authorizeOnboardingAdmin(request);

  if (!auth.success) {
    return auth.response;
  }

  try {
    const body = (await request.json()) as PublishBody;

    const formName =
      typeof body.formName === "string" ? body.formName.trim() : "";

    if (!formName) {
      return NextResponse.json(
        { success: false, error: "Form name is required." },
        { status: 400 }
      );
    }

    if (formName.length > 200) {
      return NextResponse.json(
        { success: false, error: "Form name is too long." },
        { status: 400 }
      );
    }

    if (
      !body.details ||
      typeof body.details !== "object" ||
      Array.isArray(body.details)
    ) {
      return NextResponse.json(
        { success: false, error: "Valid form details are required." },
        { status: 400 }
      );
    }

    if (!Array.isArray(body.steps) || body.steps.length === 0) {
      return NextResponse.json(
        { success: false, error: "At least one form step is required." },
        { status: 400 }
      );
    }

    if (body.steps.length > 20) {
      return NextResponse.json(
        { success: false, error: "Too many form steps." },
        { status: 400 }
      );
    }

    // Validate a supplied ID, but do not trust it to identify the
    // shared form. It may be stale in another admin's browser.
    if (body.formId && !UUID_REGEX.test(body.formId)) {
      return NextResponse.json(
        { success: false, error: "Invalid form ID." },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();

    const formData = {
      form_name: formName,
      details: body.details,
      steps: body.steps,
      status: "published",
      published_at: now,
      updated_by: auth.user.id,
      updated_at: now,
    };

    // Find the latest published form. Every admin publishing changes
    // the same shared form instead of creating a separate published form.
    const { data: latestPublishedForm, error: lookupError } =
      await auth.adminClient
        .from("client_onboarding_forms")
        .select("id")
        .eq("status", "published")
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();

    if (lookupError) {
      console.error(
        "Latest published onboarding form lookup failed:",
        lookupError
      );

      return NextResponse.json(
        {
          success: false,
          error: "Unable to locate the shared onboarding form.",
        },
        { status: 500 }
      );
    }

    let targetFormId = latestPublishedForm?.id ?? null;

    // If no published form exists, reuse the latest draft rather than
    // creating another form unnecessarily.
    if (!targetFormId) {
      const { data: latestDraft, error: draftError } =
        await auth.adminClient
          .from("client_onboarding_forms")
          .select("id")
          .eq("status", "draft")
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();

      if (draftError) {
        console.error("Draft onboarding form lookup failed:", draftError);

        return NextResponse.json(
          {
            success: false,
            error: "Unable to locate the onboarding draft.",
          },
          { status: 500 }
        );
      }

      targetFormId = latestDraft?.id ?? null;
    }

    let savedForm: {
      id: string;
      form_name: string;
      status: string;
      published_at: string | null;
      updated_at: string;
    } | null = null;

    let saveError: { message: string } | null = null;

    if (targetFormId) {
      const result = await auth.adminClient
        .from("client_onboarding_forms")
        .update(formData)
        .eq("id", targetFormId)
        .select("id, form_name, status, published_at, updated_at")
        .maybeSingle();

      savedForm = result.data;
      saveError = result.error;

      if (!saveError && !savedForm) {
        return NextResponse.json(
          {
            success: false,
            error: "The shared onboarding form could not be found.",
          },
          { status: 404 }
        );
      }
    } else {
      const result = await auth.adminClient
        .from("client_onboarding_forms")
        .insert({
          ...formData,
          created_by: auth.user.id,
        })
        .select("id, form_name, status, published_at, updated_at")
        .single();

      savedForm = result.data;
      saveError = result.error;
    }

    if (saveError) {
      console.error("Publish onboarding form error:", saveError);

      return NextResponse.json(
        { success: false, error: "Unable to publish the form." },
        { status: 500 }
      );
    }

    if (!savedForm) {
      return NextResponse.json(
        {
          success: false,
          error: "The form was not saved successfully.",
        },
        { status: 500 }
      );
    }

    const baseUrl = (
      process.env.NEXT_PUBLIC_SITE_URL ||
      process.env.NEXT_PUBLIC_APP_URL ||
      "https://vaispace.com"
    ).replace(/\/+$/, "");

    return NextResponse.json({
      success: true,
      message: "Client onboarding form published successfully.",
      formId: savedForm.id,
      form: savedForm,
      publicUrl: `${baseUrl}/client-onboarding`,
    });
  } catch (error) {
    console.error("Publish onboarding form error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Invalid request or server error.",
      },
      { status: 500 }
    );
  }
}
