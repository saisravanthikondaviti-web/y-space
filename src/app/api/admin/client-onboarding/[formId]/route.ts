
import { NextResponse } from "next/server";
import { authorizeOnboardingAdmin } from "@/lib/client-onboarding/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{
    formId: string;
  }>;
};

export async function DELETE(
  request: Request,
  context: RouteContext
) {
  const auth = await authorizeOnboardingAdmin(request);

  if (!auth.success) {
    return auth.response;
  }

  try {
    const { formId } = await context.params;

    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        formId
      );

    if (!isUuid) {
      return NextResponse.json(
        { success: false, error: "Invalid form ID." },
        { status: 400 }
      );
    }

    // Find the requested form.
    const { data: form, error: formError } = await auth.adminClient
      .from("client_onboarding_forms")
      .select("id, status")
      .eq("id", formId)
      .maybeSingle();

    if (formError) {
      throw formError;
    }

    if (!form) {
      return NextResponse.json(
        { success: false, error: "Form not found." },
        { status: 404 }
      );
    }

    // Read the shared workspace pointers.
    const { data: workspace, error: workspaceError } =
      await auth.adminClient
        .from("client_onboarding_workspace")
        .select("draft_form_id, published_form_id")
        .eq("singleton", true)
        .maybeSingle();

    if (workspaceError) {
      throw workspaceError;
    }

    if (!workspace) {
      return NextResponse.json(
        {
          success: false,
          error: "The shared onboarding workspace was not found.",
        },
        { status: 500 }
      );
    }

    // The shared draft is the canonical editable form.
    if (workspace.draft_form_id === formId) {
      return NextResponse.json(
        {
          success: false,
          error:
            "The shared draft cannot be deleted. Save or replace the draft through the onboarding builder.",
        },
        { status: 409 }
      );
    }

    // Only the active published form can be removed from the workspace.
    if (workspace.published_form_id !== formId) {
      return NextResponse.json(
        {
          success: false,
          error:
            "This form is a historical version and cannot be removed from the workspace.",
        },
        { status: 409 }
      );
    }

    // Detach the published version from the workspace.
    // Do not delete or modify the original form record.
    const { data: updatedWorkspace, error: updateError } =
      await auth.adminClient
        .from("client_onboarding_workspace")
        .update({
          published_form_id: null,
          updated_by: auth.user.id,
          updated_at: new Date().toISOString(),
        })
        .eq("singleton", true)
        .eq("published_form_id", formId)
        .select("draft_form_id, published_form_id, updated_at")
        .maybeSingle();

    if (updateError) {
      throw updateError;
    }

    if (!updatedWorkspace) {
      return NextResponse.json(
        {
          success: false,
          error:
            "The published form changed before it could be removed. Refresh the page and try again.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      message:
        "The published form was removed from the active workspace. Its original version, invitations, and responses have been preserved.",
      workspace: updatedWorkspace,
      preservedFormId: formId,
    });
  } catch (error) {
    console.error("Remove published onboarding form error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to remove the published form from the workspace.",
      },
      { status: 500 }
    );
  }
}
