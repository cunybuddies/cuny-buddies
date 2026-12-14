import "server-only";

import { redirect } from "next/navigation";
import { currentUserId } from "@/lib/auth";
import { getUser } from "@/lib/db/users";
import type { User } from "@/lib/types";

// The signed-in student's saved profile. App pages are behind sign-in, so a
// missing profile means onboarding isn't finished: send them there.
export async function requireProfile(): Promise<User> {
  const userId = await currentUserId();
  if (!userId) redirect("/auth/sign-in");
  const user = await getUser(userId);
  if (!user) redirect("/welcome");
  return user;
}
