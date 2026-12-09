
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

const MAX_FORM_NAME_LENGTH = 200;
const MAX_STEPS = 20;

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { success: false, error },
    { status }
  );
}

export async function POST(request: Request) {
  const auth = await authorizeOnboardingAdmin(request);

  if (!auth.success) {
    return auth.response;
  }

  try {
    let body: PublishBody;

    try {
      body = (await request.json()) as PublishBody;
    } catch {
      return jsonError("Invalid request body.", 400);
    }

    // The workspace draft is the source of truth.
    // Ignore any stale formId supplied by the browser.

    const { data: workspace, error: workspaceError } =
      await auth.adminClient
        .from("client_onboarding_workspace")
        .select("draft_form_id, published_form_id")
        .eq("singleton", true)
        .maybeSingle();

    if (workspaceError) {
      console.error("Publish workspace lookup failed:", {
        message: workspaceError.message,
        code: workspaceError.code,
      });

      return jsonError(
        "Unable to locate the shared onboarding workspace.",
        500
      );
    }

    if (!workspace?.draft_form_id) {
      return jsonError(
        "The shared onboarding draft could not be found.",
        404
      );
    }

    const { data: draft, error: draftError } =
      await auth.adminClient
        .from("client_onboarding_forms")
        .select("id, form_name, details, steps, status")
        .eq("id", workspace.draft_form_id)
        .maybeSingle();

    if (draftError) {
      console.error("Publish draft lookup failed:", {
        message: draftError.message,
        code: draftError.code,
      });

      return jsonError(
        "Unable to retrieve the shared onboarding draft.",
        500
      );
    }

    if (!draft || draft.status !== "draft") {
      return jsonError(
        "The shared onboarding form is not an editable draft.",
        409
      );
    }

    // Use the latest saved draft from Supabase.
    // If supplied, request data must match the shared draft.
    const formName = draft.form_name?.trim();

    if (!formName || formName.length > MAX_FORM_NAME_LENGTH) {
      return jsonError(
        "The shared draft has an invalid form name.",
        400
      );
    }

    if (
      !draft.details ||
      typeof draft.details !== "object" ||
      Array.isArray(draft.details)
    ) {
      return jsonError(
        "The shared draft has invalid form details.",
        400
      );
    }

    if (
      !Array.isArray(draft.steps) ||
      draft.steps.length === 0 ||
      draft.steps.length > MAX_STEPS
    ) {
      return jsonError(
        "The shared draft must contain between 1 and 20 steps.",
        400
      );
    }

    // Prevent a stale browser from publishing a different
    // form than the canonical shared draft.
    if (
      body.formName !== undefined &&
      body.formName.trim() !== formName
    ) {
      return jsonError(
        "The form changed in another admin session. Refresh before publishing.",
        409
      );
    }

    if (
      body.details !== undefined &&
      JSON.stringify(body.details) !== JSON.stringify(draft.details)
    ) {
      return jsonError(
        "The form details changed in another admin session. Refresh before publishing.",
        409
      );
    }

    if (
      body.steps !== undefined &&
      JSON.stringify(body.steps) !== JSON.stringify(draft.steps)
    ) {
      return jsonError(
        "The form questions changed in another admin session. Refresh before publishing.",
        409
      );
    }

    const now = new Date().toISOString();

    // Create an independent immutable published version.
    // Never update the previous published form.
    const { data: publishedForm, error: publishError } =
      await auth.adminClient
        .from("client_onboarding_forms")
        .insert({
          form_name: formName,
          details: draft.details,
          steps: draft.steps,
          status: "published",
          published_at: now,
          created_by: auth.user.id,
          updated_by: auth.user.id,
          created_at: now,
          updated_at: now,
        })
        .select(
          "id, form_name, details, steps, status, published_at, created_by, updated_by, created_at, updated_at"
        )
        .single();

    if (publishError || !publishedForm) {
      console.error("Create published onboarding version failed:", {
        message: publishError?.message,
        code: publishError?.code,
      });

      return jsonError(
        "Unable to create the published onboarding version.",
        500
      );
    }

    // Point the shared workspace to the new published version.
    const { data: updatedWorkspace, error: workspaceUpdateError } =
      await auth.adminClient
        .from("client_onboarding_workspace")
        .update({
          published_form_id: publishedForm.id,
          updated_by: auth.user.id,
          updated_at: now,
        })
        .eq("singleton", true)
        .select(
          "singleton, draft_form_id, published_form_id, updated_by, updated_at"
        )
        .single();

    if (workspaceUpdateError || !updatedWorkspace) {
      console.error(
        "Published form created but workspace pointer update failed:",
        {
          publishedFormId: publishedForm.id,
          message: workspaceUpdateError?.message,
          code: workspaceUpdateError?.code,
        }
      );

      return NextResponse.json(
        {
          success: false,
          error:
            "The published version was created, but the active workspace could not be updated. Contact an administrator before retrying.",
          publishedFormId: publishedForm.id,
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
      message: "A new onboarding version was published successfully.",
      formId: publishedForm.id,
      form: publishedForm,
      workspace: updatedWorkspace,
      publicUrl: `${baseUrl}/client-onboarding`,
    });
  } catch (error) {
    console.error("Publish onboarding form error:", error);

    return jsonError(
      "An unexpected error occurred while publishing the form.",
      500
    );
  }
}
