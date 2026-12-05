
import { NextResponse } from "next/server";
import { createClient, SupabaseClient, User } from "@supabase/supabase-js";

const PAGE_KEY = "client-onboarding";

function getSupabaseConfig() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
    throw new Error("Missing Supabase environment variables.");
  }

  return {
    supabaseUrl,
    supabaseAnonKey,
    serviceRoleKey,
  };
}

function getServiceClient(): SupabaseClient {
  const { supabaseUrl, serviceRoleKey } = getSupabaseConfig();

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export type AdminAuthResult =
  | {
      success: true;
      user: User;
      adminClient: SupabaseClient;
      superAdmin: boolean;
      role: string;
    }
  | {
      success: false;
      response: NextResponse;
    };

export async function authorizeOnboardingAdmin(
  request: Request
): Promise<AdminAuthResult> {
  try {
    const authorization = request.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return {
        success: false,
        response: NextResponse.json(
          {
            success: false,
            error: "Authentication required.",
          },
          { status: 401 }
        ),
      };
    }

    const accessToken = authorization
      .slice("Bearer ".length)
      .trim();

    if (!accessToken) {
      return {
        success: false,
        response: NextResponse.json(
          {
            success: false,
            error: "Invalid authentication token.",
          },
          { status: 401 }
        ),
      };
    }

    const {
      supabaseUrl,
      supabaseAnonKey,
    } = getSupabaseConfig();

    // Verify the user's Supabase session.
    const authClient = createClient(
      supabaseUrl,
      supabaseAnonKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser(accessToken);

    if (authError || !user) {
      return {
        success: false,
        response: NextResponse.json(
          {
            success: false,
            error: "Your session is invalid or expired.",
          },
          { status: 401 }
        ),
      };
    }

    // Create the privileged client only after authentication.
    const adminClient = getServiceClient();

    // Verify active admin status.
    const {
      data: adminUser,
      error: adminError,
    } = await adminClient
      .from("admin_users")
      .select("user_id, status, role_id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (adminError) {
      throw adminError;
    }

    if (!adminUser || adminUser.status !== "active") {
      return {
        success: false,
        response: NextResponse.json(
          {
            success: false,
            error: "You are not an active administrator.",
          },
          { status: 403 }
        ),
      };
    }

    // Retrieve the administrator's role.
    let roleKey = "";
    let roleName = "Administrator";

    if (adminUser.role_id) {
      const {
        data: role,
        error: roleError,
      } = await adminClient
        .from("admin_roles")
        .select("role_key, role_name")
        .eq("id", adminUser.role_id)
        .maybeSingle();

      if (roleError) {
        throw roleError;
      }

      roleKey = role?.role_key ?? "";
      roleName = role?.role_name ?? "Administrator";
    }

    const superAdmin =
      roleKey.toUpperCase() === "SUPER_ADMIN";

    // Super admins have access to every admin page.
    if (superAdmin) {
      return {
        success: true,
        user,
        adminClient,
        superAdmin: true,
        role: roleName,
      };
    }

    // Verify that the onboarding admin page is active.
    const {
      data: page,
      error: pageError,
    } = await adminClient
      .from("admin_pages")
      .select("id, page_key, is_active")
      .eq("page_key", PAGE_KEY)
      .eq("is_active", true)
      .maybeSingle();

    if (pageError) {
      throw pageError;
    }

    if (!page) {
      return {
        success: false,
        response: NextResponse.json(
          {
            success: false,
            error: "Client Onboarding page is unavailable.",
          },
          { status: 403 }
        ),
      };
    }

    // Verify page-level permission.
    const {
      data: assignment,
      error: assignmentError,
    } = await adminClient
      .from("admin_user_pages")
      .select("user_id")
      .eq("user_id", user.id)
      .eq("page_id", page.id)
      .maybeSingle();

    if (assignmentError) {
      throw assignmentError;
    }

    if (!assignment) {
      return {
        success: false,
        response: NextResponse.json(
          {
            success: false,
            error: "You do not have permission to manage Client Onboarding.",
          },
          { status: 403 }
        ),
      };
    }

    return {
      success: true,
      user,
      adminClient,
      superAdmin: false,
      role: roleName,
    };
  } catch (error) {
    console.error("Client Onboarding authorization error:", error);

    return {
      success: false,
      response: NextResponse.json(
        {
          success: false,
          error: "Unable to verify administrator permissions.",
        },
        { status: 500 }
      ),
    };
  }
}
