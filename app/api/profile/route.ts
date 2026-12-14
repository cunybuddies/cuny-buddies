import { connection } from "next/server";
import { currentUserId } from "@/lib/auth";
import { getAccount, getUser, saveUser } from "@/lib/db/users";
import { profileSchema } from "@/lib/profile";

const MAX_BYTES = 20_000; // a full profile is a few KB

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

// The signed-in student's profile, or null before onboarding, plus the login
// account's names to prefill onboarding.
export async function GET() {
  await connection();
  const userId = await currentUserId();
  if (!userId) return json({ error: "Sign in to load your profile." }, 401);
  const [profile, account] = await Promise.all([getUser(userId), getAccount(userId)]);
  return json({
    userId,
    profile,
    account: account && { firstName: account.firstName, lastName: account.lastName },
  });
}

// Saves the profile from onboarding or /me. The client is untrusted, so the
// whole payload is validated here.
export async function POST(request: Request) {
  const userId = await currentUserId();
  if (!userId) return json({ error: "Sign in to save your profile." }, 401);

  const body = await request.text();
  if (new TextEncoder().encode(body).length > MAX_BYTES) return json({ error: "Profile is too large." }, 413);

  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    return json({ error: "Invalid JSON." }, 400);
  }
  const parsed = profileSchema.safeParse(data);
  if (!parsed.success) {
    return json({ error: "Invalid profile.", issues: parsed.error.issues.slice(0, 10) }, 400);
  }

  // Other database errors propagate as a 500, so Sentry sees them.
  if (!(await saveUser({ id: userId, ...parsed.data }))) {
    // No login account record: the session outlived the database row.
    return json({ error: "Sign in again to save your profile." }, 409);
  }
  return json({ ok: true });
}
