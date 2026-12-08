
import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{
    token: string;
  }>;
};

type SubmitBody = {
  clientName?: string;
  answers?: Record<string, unknown>;
};

type OnboardingQuestion = {
  id: string;
  label?: string;
  type: string;
  required?: boolean;
  isRequired?: boolean;
  options?: unknown[];
};

type QuestionRule = {
  id: string;
  label: string;
  type: string;
  required: boolean;
  options: string[];
};

const SUPPORTED_TYPES = [
  "text",
  "textarea",
  "email",
  "phone",
  "number",
  "select",
  "radio",
  "checkbox",
  "date",
  "url",
  "file",
];

function getAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Missing Supabase environment variables.");
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function invalidInvitation() {
  return NextResponse.json(
    {
      success: false,
      error: "This invitation link is invalid or unavailable.",
    },
    { status: 404 }
  );
}

function badRequest(error: string) {
  return NextResponse.json(
    {
      success: false,
      error,
    },
    { status: 400 }
  );
}

function getOptionValue(option: unknown): string | null {
  if (typeof option === "string") {
    return option.trim();
  }

  if (
    option &&
    typeof option === "object" &&
    !Array.isArray(option)
  ) {
    const item = option as Record<string, unknown>;

    if (typeof item.value === "string") {
      return item.value.trim();
    }

    if (typeof item.label === "string") {
      return item.label.trim();
    }
  }

  return null;
}

function buildQuestionRules(steps: unknown): {
  rules: QuestionRule[];
  error?: string;
} {
  if (!Array.isArray(steps) || steps.length === 0) {
    return {
      rules: [],
      error: "The published form has no valid steps.",
    };
  }

  const rules: QuestionRule[] = [];
  const seenIds = new Set<string>();

  for (const step of steps) {
    if (!step || typeof step !== "object" || Array.isArray(step)) {
      continue;
    }

    const stepData = step as Record<string, unknown>;
    const questions = stepData.questions;

    if (!Array.isArray(questions)) {
      continue;
    }

    for (const question of questions) {
      if (
        !question ||
        typeof question !== "object" ||
        Array.isArray(question)
      ) {
        continue;
      }

      const item = question as OnboardingQuestion;

      if (
        typeof item.id !== "string" ||
        !item.id.trim() ||
        typeof item.type !== "string"
      ) {
        return {
          rules: [],
          error: "The published form contains an invalid question.",
        };
      }

      const id = item.id.trim();

      if (id.length > 128 || seenIds.has(id)) {
        return {
          rules: [],
          error:
            "The published form contains duplicate or invalid question IDs.",
        };
      }

      seenIds.add(id);

      const type = item.type.toLowerCase().trim();

      if (!SUPPORTED_TYPES.includes(type)) {
        return {
          rules: [],
          error: `The question "${item.label || id}" uses an unsupported field type.`,
        };
      }

      const options = Array.isArray(item.options)
        ? item.options
            .map(getOptionValue)
            .filter((value): value is string => value !== null)
        : [];

      if (
        ["select", "radio", "checkbox"].includes(type) &&
        options.length === 0
      ) {
        return {
          rules: [],
          error: `The question "${item.label || id}" has no valid options.`,
        };
      }

      rules.push({
        id,
        label:
          typeof item.label === "string" && item.label.trim()
            ? item.label.trim()
            : "This question",
        type,
        required: item.required === true || item.isRequired === true,
        options,
      });
    }
  }

  if (rules.length === 0) {
    return {
      rules: [],
      error: "The published form does not contain any valid questions.",
    };
  }

  if (rules.length > 200) {
    return {
      rules: [],
      error: "The published form contains too many questions.",
    };
  }

  return { rules };
}

function isEmptyAnswer(value: unknown): boolean {
  if (value === null || value === undefined) {
    return true;
  }

  if (typeof value === "string") {
    return value.trim().length === 0;
  }

  if (Array.isArray(value)) {
    return value.length === 0;
  }

  return false;
}

function validateAnswers(
  answers: Record<string, unknown>,
  rules: QuestionRule[]
): string | null {
  const questionMap = new Map(
    rules.map((rule) => [rule.id, rule])
  );

  // Reject answers that do not belong to the published form.
  for (const answerId of Object.keys(answers)) {
    if (!questionMap.has(answerId)) {
      return "Your submission contains an invalid question. Please refresh the form and try again.";
    }
  }

  for (const rule of rules) {
    const value = answers[rule.id];

    // Validate required fields first.
    if (rule.required && isEmptyAnswer(value)) {
      return `Please complete the required field: ${rule.label}.`;
    }

    // Empty optional answers are accepted.
    if (isEmptyAnswer(value)) {
      continue;
    }

    // File uploads are not implemented yet.
    // Optional file questions can be left empty.
    // Non-empty file answers are rejected to prevent
    // unverified file references from being stored.
    if (rule.type === "file") {
      return `File uploads are not available yet. Please contact the VAISPACE team to share: ${rule.label}.`;
    }

    if (rule.type === "checkbox") {
      if (
        !Array.isArray(value) ||
        !value.every((item) => typeof item === "string")
      ) {
        return `Please select valid options for: ${rule.label}.`;
      }

      if (new Set(value).size !== value.length) {
        return `Duplicate options are not allowed for: ${rule.label}.`;
      }

      if (value.some((item) => !rule.options.includes(item))) {
        return `One or more selected options are invalid for: ${rule.label}.`;
      }

      continue;
    }

    if (typeof value !== "string") {
      return `Please enter a valid answer for: ${rule.label}.`;
    }

    const answer = value.trim();

    if (answer.length > 10000) {
      return `The answer for "${rule.label}" is too long.`;
    }

    if (
      ["select", "radio"].includes(rule.type) &&
      !rule.options.includes(answer)
    ) {
      return `Please choose a valid option for: ${rule.label}.`;
    }

    if (rule.type === "email") {
      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      if (!emailPattern.test(answer)) {
        return `Please enter a valid email address for: ${rule.label}.`;
      }
    }

    if (rule.type === "number") {
      if (!Number.isFinite(Number(answer))) {
        return `Please enter a valid number for: ${rule.label}.`;
      }
    }

    if (rule.type === "date") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(answer)) {
        return `Please enter a valid date for: ${rule.label}.`;
      }

      const date = new Date(`${answer}T00:00:00.000Z`);

      if (
        Number.isNaN(date.getTime()) ||
        date.toISOString().slice(0, 10) !== answer
      ) {
        return `Please enter a valid date for: ${rule.label}.`;
      }
    }

    if (rule.type === "url") {
      try {
        const parsedUrl = new URL(answer);

        if (!["http:", "https:"].includes(parsedUrl.protocol)) {
          return `Please enter a valid website URL for: ${rule.label}.`;
        }
      } catch {
        return `Please enter a valid website URL for: ${rule.label}.`;
      }
    }
  }

  return null;
}

export async function POST(
  request: Request,
  context: RouteContext
) {
  try {
    const { token } = await context.params;

    // 1. Validate invitation token.
    if (
      typeof token !== "string" ||
      !/^[A-Za-z0-9_-]{43}$/.test(token)
    ) {
      return invalidInvitation();
    }

    // 2. Parse request body.
    let body: SubmitBody;

    try {
      body = (await request.json()) as SubmitBody;
    } catch {
      return badRequest("Invalid submission data.");
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return badRequest("Invalid submission data.");
    }

    // 3. Validate client name.
    const clientName =
      typeof body.clientName === "string"
        ? body.clientName.trim()
        : "";

    if (clientName.length > 200) {
      return badRequest("Client name must not exceed 200 characters.");
    }

    // 4. Validate answers.
    if (
      !body.answers ||
      typeof body.answers !== "object" ||
      Array.isArray(body.answers)
    ) {
      return badRequest("Valid onboarding answers are required.");
    }

    const answers = body.answers;

    if (Object.keys(answers).length === 0) {
      return badRequest(
        "Please complete the onboarding form before submitting."
      );
    }

    // 5. Limit payload size.
    const serializedAnswers = JSON.stringify(answers);

    if (serializedAnswers.length > 1_000_000) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Your submission is too large. Please reduce the amount of data.",
        },
        { status: 413 }
      );
    }

    const supabase = getAdminClient();
    const tokenHash = hashToken(token);

    // 6. Retrieve invitation.
    const { data: invitation, error: invitationError } =
      await supabase
        .from("client_onboarding_invitations")
        .select("id, form_id, email, status, expires_at")
        .eq("token_hash", tokenHash)
        .maybeSingle();

    if (invitationError) {
      console.error("Fetch invitation error:", invitationError);

      return NextResponse.json(
        {
          success: false,
          error: "Unable to verify your invitation.",
        },
        { status: 500 }
      );
    }

    if (!invitation) {
      return invalidInvitation();
    }

    if (invitation.status === "submitted") {
      return NextResponse.json(
        {
          success: false,
          error: "This onboarding form has already been submitted.",
          submitted: true,
        },
        { status: 409 }
      );
    }

    if (invitation.status !== "sent") {
      return invalidInvitation();
    }

    // 7. Check expiry.
    if (
      invitation.expires_at &&
      new Date(invitation.expires_at).getTime() <= Date.now()
    ) {
      const { error: expiryError } = await supabase
        .from("client_onboarding_invitations")
        .update({
          status: "expired",
          updated_at: new Date().toISOString(),
        })
        .eq("id", invitation.id)
        .eq("status", "sent");

      if (expiryError) {
        console.error(
          "Update expired invitation error:",
          expiryError
        );
      }

      return NextResponse.json(
        {
          success: false,
          error:
            "Your invitation has expired. Please contact the VAISPACE team for a new link.",
          expired: true,
        },
        { status: 410 }
      );
    }

    // 8. Retrieve published form.
    const { data: form, error: formError } = await supabase
      .from("client_onboarding_forms")
      .select("id, status, steps")
      .eq("id", invitation.form_id)
      .maybeSingle();

    if (formError) {
      console.error("Fetch form error:", formError);

      return NextResponse.json(
        {
          success: false,
          error: "Unable to verify the onboarding form.",
        },
        { status: 500 }
      );
    }

    if (!form || form.status !== "published") {
      return invalidInvitation();
    }

    // 9. Validate against published questions.
    const { rules, error: rulesError } = buildQuestionRules(form.steps);

    if (rulesError) {
      console.error(
        "Invalid published onboarding form:",
        rulesError
      );

      return NextResponse.json(
        {
          success: false,
          error:
            "This onboarding form is not configured correctly. Please contact the VAISPACE team.",
        },
        { status: 500 }
      );
    }

    const validationError = validateAnswers(answers, rules);

    if (validationError) {
      return badRequest(validationError);
    }

    // 10. Save response and update invitation in one transaction.
    const {
      data: transactionResult,
      error: transactionError,
    } = await supabase.rpc("submit_client_onboarding_response", {
      p_form_id: invitation.form_id,
      p_invitation_id: invitation.id,
      p_client_name: clientName || null,
      p_email: invitation.email,
      p_answers: answers,
    });

    if (transactionError) {
      if (
        transactionError.message?.includes(
          "INVITATION_UNAVAILABLE"
        ) ||
        transactionError.message?.includes(
          "INVITATION_UPDATE_FAILED"
        )
      ) {
        return NextResponse.json(
          {
            success: false,
            error:
              "This invitation is no longer available or has already been submitted.",
            submitted: true,
          },
          { status: 409 }
        );
      }

      if (transactionError.code === "23505") {
        return NextResponse.json(
          {
            success: false,
            error:
              "This onboarding form has already been submitted.",
            submitted: true,
          },
          { status: 409 }
        );
      }

      console.error(
        "Onboarding transaction error:",
        transactionError
      );

      return NextResponse.json(
        {
          success: false,
          error: "Unable to save your onboarding responses.",
        },
        { status: 500 }
      );
    }

    const savedResponse = Array.isArray(transactionResult)
      ? transactionResult[0]
      : null;

    if (
      !savedResponse?.response_id ||
      !savedResponse?.submitted_at
    ) {
      console.error(
        "Unexpected onboarding transaction result:",
        transactionResult
      );

      return NextResponse.json(
        {
          success: false,
          error: "Your submission could not be confirmed.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message:
        "Your onboarding form has been submitted successfully.",
      responseId: savedResponse.response_id,
      submittedAt: savedResponse.submitted_at,
    });
  } catch (error) {
    console.error("Submit onboarding form error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to submit your onboarding form.",
      },
      { status: 500 }
    );
  }
}
