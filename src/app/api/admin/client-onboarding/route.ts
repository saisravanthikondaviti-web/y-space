
import { NextResponse } from "next/server";
import { authorizeOnboardingAdmin } from "@/lib/client-onboarding/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_STATUSES = ["draft", "published", "archived"] as const;

type FormStatus = (typeof ALLOWED_STATUSES)[number];

type SaveDraftBody = {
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

function validateDraftBody(body: SaveDraftBody): string | null {
  if (
    typeof body.formName !== "string" ||
    !body.formName.trim()
  ) {
    return "Form name is required.";
  }

  if (body.formName.trim().length > MAX_FORM_NAME_LENGTH) {
    return "Form name is too long.";
  }

  if (
    !body.details ||
    typeof body.details !== "object" ||
    Array.isArray(body.details)
  ) {
    return "Valid form details are required.";
  }

  if (
    !Array.isArray(body.steps) ||
    body.steps.length === 0
  ) {
    return "At least one form step is required.";
  }

  if (body.steps.length > MAX_STEPS) {
    return "Too many form steps.";
  }

  if (
    body.steps.some(
      (step) =>
        !step ||
        typeof step !== "object" ||
        Array.isArray(step)
    )
  ) {
    return "Every form step must be a valid object.";
  }

  return null;
}

/**
 * GET
 * Retrieves the shared workspace and its current draft/published forms.
 *
 * Optional query:
 * ?status=draft
 * ?status=published
 * ?status=archived
 */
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
      return jsonError("Invalid form status filter.", 400);
    }

    // Read the single shared workspace pointer.
    const { data: workspace, error: workspaceError } =
      await auth.adminClient
        .from("client_onboarding_workspace")
        .select(
          "singleton, draft_form_id, published_form_id, updated_by, created_at, updated_at"
        )
        .eq("singleton", true)
        .maybeSingle();

    if (workspaceError) {
      console.error("Shared onboarding workspace lookup failed:", {
        message: workspaceError.message,
        code: workspaceError.code,
      });

      return jsonError(
        "Unable to retrieve the shared onboarding workspace.",
        500
      );
    }

    if (!workspace) {
      return jsonError(
        "The shared onboarding workspace has not been initialized.",
        404
      );
    }

    // Retrieve the shared draft and published version directly
    // through their workspace IDs, never through browser-local IDs.
    const formIds = [
      workspace.draft_form_id,
      workspace.published_form_id,
    ].filter((id): id is string => Boolean(id));

    const { data: workspaceForms, error: workspaceFormsError } =
      await auth.adminClient
        .from("client_onboarding_forms")
        .select(
          "id, form_name, details, steps, status, published_at, created_by, updated_by, created_at, updated_at"
        )
        .in("id", formIds);

    if (workspaceFormsError) {
      console.error("Shared onboarding forms lookup failed:", {
        message: workspaceFormsError.message,
        code: workspaceFormsError.code,
      });

      return jsonError(
        "Unable to retrieve the shared onboarding forms.",
        500
      );
    }

    const sharedForms = workspaceForms ?? [];

    const draft =
      sharedForms.find(
        (form) => form.id === workspace.draft_form_id
      ) ?? null;

    const publishedForm =
      sharedForms.find(
        (form) => form.id === workspace.published_form_id
      ) ?? null;

    if (!draft || draft.status !== "draft") {
      console.error("Shared onboarding draft is missing or invalid.", {
        draftFormId: workspace.draft_form_id,
      });

      return jsonError(
        "The shared onboarding draft is missing or is not editable.",
        500
      );
    }

    // Retain the existing forms-list response for compatibility.
    let formsQuery = auth.adminClient
      .from("client_onboarding_forms")
      .select(
        "id, form_name, details, steps, status, published_at, created_by, updated_by, created_at, updated_at"
      )
      .order("updated_at", { ascending: false });

    if (requestedStatus) {
      formsQuery = formsQuery.eq(
        "status",
        requestedStatus as FormStatus
      );
    }

    const { data: forms, error: formsError } =
      await formsQuery;

    if (formsError) {
      console.error("Admin onboarding forms list failed:", {
        message: formsError.message,
        code: formsError.code,
      });

      return jsonError(
        "Unable to retrieve onboarding forms.",
        500
      );
    }

    return NextResponse.json({
      success: true,

      // New shared-workspace response.
      workspace,
      draft,
      publishedForm,

      // Backward-compatible response fields.
      forms: forms ?? [],
      latestPublishedForm: publishedForm,
    });
  } catch (error) {
    console.error("Admin onboarding forms GET error:", error);

    return jsonError(
      "An unexpected error occurred while retrieving onboarding forms.",
      500
    );
  }
}

/**
 * POST
 * Saves changes to the one shared editable draft.
 *
 * The draft ID is always read from the database workspace.
 * A browser-supplied form ID is deliberately not accepted.
 */
export async function POST(request: Request) {
  const auth = await authorizeOnboardingAdmin(request);

  if (!auth.success) {
    return auth.response;
  }

  try {
    let body: SaveDraftBody;

    try {
      body = (await request.json()) as SaveDraftBody;
    } catch {
      return jsonError("Invalid request body.", 400);
    }

    const validationError = validateDraftBody(body);

    if (validationError) {
      return jsonError(validationError, 400);
    }

    // Always resolve the canonical shared draft from Supabase.
    const { data: workspace, error: workspaceError } =
      await auth.adminClient
        .from("client_onboarding_workspace")
        .select("draft_form_id")
        .eq("singleton", true)
        .maybeSingle();

    if (workspaceError) {
      console.error("Shared workspace lookup before save failed:", {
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
        "The shared onboarding draft has not been initialized.",
        404
      );
    }

    // Confirm the target is still an editable draft.
    const { data: existingDraft, error: draftLookupError } =
      await auth.adminClient
        .from("client_onboarding_forms")
        .select("id, status")
        .eq("id", workspace.draft_form_id)
        .maybeSingle();

    if (draftLookupError) {
      console.error("Shared draft verification failed:", {
        message: draftLookupError.message,
        code: draftLookupError.code,
      });

      return jsonError(
        "Unable to verify the shared onboarding draft.",
        500
      );
    }

    if (!existingDraft || existingDraft.status !== "draft") {
      return jsonError(
        "The shared form is not an editable draft. Please refresh the workspace.",
        409
      );
    }

    const now = new Date().toISOString();

    const { data: savedDraft, error: saveError } =
      await auth.adminClient
        .from("client_onboarding_forms")
        .update({
          form_name: body.formName!.trim(),
          details: body.details,
          steps: body.steps,
          updated_by: auth.user.id,
          updated_at: now,
        })
        .eq("id", workspace.draft_form_id)
        .eq("status", "draft")
        .select(
          "id, form_name, details, steps, status, published_at, created_by, updated_by, created_at, updated_at"
        )
        .maybeSingle();

    if (saveError) {
      console.error("Save shared onboarding draft failed:", {
        message: saveError.message,
        code: saveError.code,
      });

      return jsonError(
        "Unable to save the shared onboarding draft.",
        500
      );
    }

    if (!savedDraft) {
      return jsonError(
        "The shared draft could not be updated. Refresh and try again.",
        409
      );
    }

    // Update workspace activity metadata.
    const { error: workspaceUpdateError } =
      await auth.adminClient
        .from("client_onboarding_workspace")
        .update({
          updated_by: auth.user.id,
          updated_at: now,
        })
        .eq("singleton", true);

    if (workspaceUpdateError) {
      console.error("Workspace activity update failed:", {
        message: workspaceUpdateError.message,
        code: workspaceUpdateError.code,
      });

      // The actual draft has already been saved.
      // Return success so the admin is not told that the save failed.
    }

    return NextResponse.json({
      success: true,
      message: "Shared onboarding draft saved successfully.",
      draft: savedDraft,
      updatedAt: now,
    });
  } catch (error) {
    console.error("Admin onboarding forms POST error:", error);

    return jsonError(
      "An unexpected error occurred while saving the onboarding draft.",
      500
    );
  }
}
