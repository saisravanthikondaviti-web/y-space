
import nodemailer, { type Transporter } from "nodemailer";

type InvitationEmailOptions = {
  email: string;
  formName: string;
  token: string;
  expiresAt?: string;
};

type SmtpConfig = {
  host: string;
  port: number;
  user: string;
  password: string;
};

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function getBaseUrl(): string {
  const configuredUrl =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "https://vaispace.com";

  let url: URL;

  try {
    url = new URL(configuredUrl);
  } catch {
    throw new Error("Invalid application URL configuration.");
  }

  if (
    url.protocol !== "https:" &&
    url.hostname !== "localhost"
  ) {
    throw new Error("The application URL must use HTTPS.");
  }

  return url.origin;
}

function getSmtpConfig(): SmtpConfig {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const password = process.env.SMTP_PASS;

  const port = Number(process.env.SMTP_PORT || 465);

  if (!host || !user || !password) {
    throw new Error(
      "SMTP_CONFIGURATION_ERROR: SMTP_HOST, SMTP_USER or SMTP_PASS is missing."
    );
  }

  if (![465, 587].includes(port)) {
    throw new Error(
      "SMTP_CONFIGURATION_ERROR: SMTP_PORT must be 465 or 587."
    );
  }

  return {
    host,
    port,
    user,
    password,
  };
}

function getSmtpError(error: unknown): string {
  if (!(error instanceof Error)) {
    return "Unknown SMTP error.";
  }

  const smtpError = error as Error & {
    code?: string;
    command?: string;
    responseCode?: number;
    response?: string;
  };

  const details = [
    smtpError.message,
    smtpError.code ? `Code: ${smtpError.code}` : null,
    smtpError.command ? `Command: ${smtpError.command}` : null,
    smtpError.responseCode
      ? `Response code: ${smtpError.responseCode}`
      : null,
    smtpError.response
      ? `SMTP response: ${smtpError.response}`
      : null,
  ].filter(Boolean);

  return details.join(" | ");
}

export async function sendClientOnboardingInvitation(
  options: InvitationEmailOptions
) {
  const { email, formName, token, expiresAt } = options;

  if (
    !email ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  ) {
    throw new Error("A valid recipient email address is required.");
  }

  if (!formName?.trim() || !token?.trim()) {
    throw new Error(
      "Email, form name and invitation token are required."
    );
  }

  let transporter: Transporter | undefined;

  try {
    const config = getSmtpConfig();
    const baseUrl = getBaseUrl();

    const safeEmail = escapeHtml(email.trim());
    const safeFormName = escapeHtml(formName.trim());

    const onboardingUrl =
      `${baseUrl}/client-onboarding/${encodeURIComponent(token)}`;

    const safeUrl = escapeHtml(onboardingUrl);

    const expiryDate = expiresAt
      ? new Date(expiresAt)
      : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    if (Number.isNaN(expiryDate.getTime())) {
      throw new Error("Invalid invitation expiry date.");
    }

    const expiryText = expiryDate.toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Kolkata",
    });

    const safeExpiry = escapeHtml(expiryText);

    transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.port === 465,
      auth: {
        user: config.user,
        pass: config.password,
      },
      connectionTimeout: 20000,
      greetingTimeout: 20000,
      socketTimeout: 30000,
      tls: {
        minVersion: "TLSv1.2",
      },
    });

    // Verify SMTP connection and authentication.
    try {
      await transporter.verify();
      console.info(
        "Client onboarding SMTP connection verified."
      );
    } catch (error) {
      throw new Error(
        `SMTP_CONNECTION_ERROR: ${getSmtpError(error)}`
      );
    }

    const result = await transporter.sendMail({
      from: {
        name: "VAISPACE",
        address: config.user,
      },
      to: email.trim(),
      subject: "Complete Your Client Onboarding | VAISPACE",

      text: `
Hello,

VAISPACE invites you to complete your client onboarding form.

Form: ${formName}

Complete your onboarding here:
${onboardingUrl}

Invitation expiry: ${expiryText}

If you were not expecting this email, you can ignore it.

Regards,
VAISPACE Team
https://vaispace.com
      `,

      html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>VAISPACE Client Onboarding</title>
</head>

<body style="
  margin:0;
  padding:30px 15px;
  background:#f5f7ff;
  font-family:Arial,Helvetica,sans-serif;
">
  <div style="max-width:620px;margin:0 auto;">

    <div style="overflow:hidden;border-radius:18px;">
      <img
        src="https://vaispace.com/images/banner.png"
        alt="VAISPACE"
        style="width:100%;height:auto;display:block;"
      />
    </div>

    <div style="
      margin-top:24px;
      padding:35px;
      background:#ffffff;
      border-radius:18px;
      box-shadow:0 5px 25px rgba(0,0,0,0.05);
    ">

      <p style="
        color:#616CFA;
        font-size:12px;
        font-weight:bold;
        letter-spacing:2px;
        text-transform:uppercase;
      ">
        Client Onboarding Invitation
      </p>

      <h2 style="color:#111827;margin-top:12px;">
        Let's get started!
      </h2>

      <p style="color:#555;line-height:1.7;font-size:15px;">
        Hello ${safeEmail},
      </p>

      <p style="color:#555;line-height:1.7;font-size:15px;">
        Welcome to VAISPACE. We are excited to work with you.
        Please complete the onboarding form below so our team
        can understand your business, goals and project requirements.
      </p>

      <div style="
        margin:25px 0;
        padding:20px;
        background:#f5f7ff;
        border-radius:12px;
      ">
        <p style="
          margin:0 0 8px;
          color:#777;
          font-size:12px;
          text-transform:uppercase;
        ">
          Your onboarding form
        </p>

        <h3 style="margin:0;color:#222;font-size:19px;">
          ${safeFormName}
        </h3>
      </div>

      <div style="text-align:center;margin:30px 0;">
        <a
          href="${safeUrl}"
          style="
            display:inline-block;
            padding:15px 32px;
            border-radius:30px;
            background:#616CFA;
            color:#ffffff;
            font-weight:bold;
            text-decoration:none;
          "
        >
          Start Onboarding
        </a>
      </div>

      <p style="color:#777;font-size:13px;line-height:1.6;">
        This invitation expires on <strong>${safeExpiry}</strong>.
      </p>

      <p style="color:#777;font-size:13px;line-height:1.6;">
        If the button does not work, copy and paste this link
        into your browser:
      </p>

      <p style="
        color:#616CFA;
        font-size:12px;
        line-height:1.6;
        word-break:break-all;
      ">
        ${safeUrl}
      </p>

      <hr style="
        border:none;
        border-top:1px solid #eeeeee;
        margin:25px 0;
      " />

      <p style="margin:0;color:#555;line-height:1.7;">
        Regards,<br />
        <strong>VAISPACE Team</strong>
      </p>

    </div>

    <div style="
      padding:25px 10px;
      text-align:center;
      color:#888;
      font-size:12px;
    ">
      © ${new Date().getFullYear()} VAISPACE. All rights reserved.
      <br />
      <a
        href="https://vaispace.com/"
        style="color:#616CFA;text-decoration:none;"
      >
        vaispace.com
      </a>
    </div>

  </div>
</body>
</html>
      `,
    });

    // Nodemailer can return undefined for these properties.
    const accepted = result.accepted ?? [];
    const rejected = result.rejected ?? [];

    console.info("Client onboarding SMTP result:", {
      email: email.trim(),
      messageId: result.messageId,
      accepted,
      rejected,
    });

    if (accepted.length === 0 || rejected.length > 0) {
      throw new Error(
        `SMTP_RECIPIENT_ERROR: ${JSON.stringify({
          accepted,
          rejected,
        })}`
      );
    }

    return {
      success: true,
      messageId: result.messageId,
      accepted,
    };
  } catch (error) {
    const message = getSmtpError(error);

    console.error(
      "CLIENT ONBOARDING EMAIL FAILED:",
      message
    );

    throw new Error(message);
  } finally {
    transporter?.close();
  }
}
