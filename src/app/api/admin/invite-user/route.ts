
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

type InviteRequest = {
  email?: string;
  role?: string;
};

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as InviteRequest;

    const email = body.email?.trim().toLowerCase();
    const role = body.role?.trim();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { success: false, error: "A valid email address is required." },
        { status: 400 }
      );
    }

    if (!role) {
      return NextResponse.json(
        { success: false, error: "User role is required." },
        { status: 400 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      console.error("Supabase server configuration is missing.");

      return NextResponse.json(
        {
          success: false,
          error: "Server authentication configuration is missing.",
        },
        { status: 500 }
      );
    }

    const supabaseAdmin = createClient(
      supabaseUrl,
      serviceRoleKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
          detectSessionInUrl: false,
        },
      }
    );

    const redirectTo =
      process.env.SUPABASE_INVITE_REDIRECT_URL;

    const { data, error } =
      await supabaseAdmin.auth.admin.inviteUserByEmail(
        email,
        {
          data: { role },
          ...(redirectTo ? { redirectTo } : {}),
        }
      );

    if (error) {
      console.error("Supabase invitation failed:", {
        email,
        message: error.message,
        status: error.status,
        code: error.code,
        name: error.name,
      });

      return NextResponse.json(
        {
          success: false,
          error: error.message,
          details: {
            code: error.code ?? null,
            status: error.status ?? null,
          },
        },
        { status: error.status || 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Invitation email sent successfully.",
      user: {
        id: data.user.id,
        email: data.user.email,
        role,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unknown server error";

    console.error("Invite user API exception:", message);

    return NextResponse.json(
      {
        success: false,
        error: message,
      },
      { status: 500 }
    );
  }
}
