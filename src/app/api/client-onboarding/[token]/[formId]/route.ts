
import { NextResponse } from "next/server";
import { authorizeOnboardingAdmin } from "@/lib/client-onboarding/auth";

export const runtime = "nodejs";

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

    const { data: form, error: findError } =
      await auth.adminClient
        .from("client_onboarding_forms")
        .select("id")
        .eq("id", formId)
        .maybeSingle();

    if (findError) {
      throw findError;
    }

    if (!form) {
      return NextResponse.json(
        { success: false, error: "Form not found." },
        { status: 404 }
      );
    }

    const { error: deleteError } = await auth.adminClient
      .from("client_onboarding_forms")
      .delete()
      .eq("id", formId);

    if (deleteError) {
      // Submitted responses reference the form with ON DELETE RESTRICT.
      if (deleteError.code === "23503") {
        return NextResponse.json(
          {
            success: false,
            error:
              "This form has submitted responses and cannot be deleted. Archive it instead.",
          },
          { status: 409 }
        );
      }

      throw deleteError;
    }

    return NextResponse.json({
      success: true,
      message: "Form deleted successfully.",
    });
  } catch (error) {
    console.error("Delete onboarding form error:", error);

    return NextResponse.json(
      { success: false, error: "Unable to delete the form." },
      { status: 500 }
    );
  }
}
