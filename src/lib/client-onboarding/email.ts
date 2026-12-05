
import nodemailer from "nodemailer";

type InvitationEmailOptions = {
  email: string;
  formName: string;
  token: string;
  expiresAt?: string;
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

  const url = new URL(configuredUrl);

  if (url.protocol !== "https:" && url.hostname !== "localhost") {
    throw new Error("The application URL must use HTTPS.");
  }

  return url.origin;
}

function getTransporter() {
  const smtpHost = process.env.SMTP_HOST;
  const smtpPort = Number(process.env.SMTP_PORT || 465);
  const smtpUser = process.env.SMTP_USER;
  const smtpPassword = process.env.SMTP_PASS;

  if (!smtpHost || !smtpUser || !smtpPassword) {
    throw new Error(
      "Hostinger SMTP environment variables are missing."
    );
  }

  if (![465, 587].includes(smtpPort)) {
    throw new Error("Unsupported SMTP port. Use 465 or 587.");
  }

  return {
    smtpUser,
    transporter: nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: smtpUser,
        pass: smtpPassword,
      },
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 30000,
    }),
  };
}

export async function sendClientOnboardingInvitation(
  options: InvitationEmailOptions
) {
  const { email, formName, token, expiresAt } = options;

  if (!email || !formName || !token) {
    throw new Error(
      "Email, form name and invitation token are required."
    );
  }

  const { smtpUser, transporter } = getTransporter();

  const safeFormName = escapeHtml(formName);
  const safeEmail = escapeHtml(email);

  const onboardingUrl =
    `${getBaseUrl()}/client-onboarding/${encodeURIComponent(token)}`;

  const safeUrl = escapeHtml(onboardingUrl);

  const expiryText = expiresAt
    ? new Date(expiresAt).toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Kolkata",
      })
    : "7 days from invitation";

  const safeExpiry = escapeHtml(expiryText);

  try {
    const result = await transporter.sendMail({
      from: `"VAISPACE" <${smtpUser}>`,
      to: email,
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

    return {
      success: true,
      messageId: result.messageId,
    };
  } finally {
    transporter.close();
  }
}
