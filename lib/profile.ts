// The profile a student submits in onboarding or on /me, validated on the
// server before it's saved (the browser's checks can be bypassed).

import { z } from "zod";
import { CAMPUS_IDS } from "@/lib/campuses";
import { normalizeSocialUrl } from "@/lib/social-links";
import { ACADEMIC_YEARS } from "@/lib/years";

const text = (max: number) => z.string().trim().min(1).max(max);
const list = (maxItems: number, maxLength: number) => z.array(text(maxLength)).max(maxItems);

export const profileSchema = z.object({
  firstName: text(50),
  lastName: text(50),
  showLastInitialOnly: z.boolean(),
  age: z.union([z.literal(0), z.number().int().min(13).max(100)]), // 0: not given
  gender: z.enum(["male", "female"]),
  showGender: z.boolean(),
  campusId: z.enum(CAMPUS_IDS),
  majors: list(5, 100).min(1),
  year: z.enum(ACADEMIC_YEARS),
  hobbies: list(30, 60),
  clubs: list(30, 80),
  lookingFor: list(10, 60),
  socials: z
    .array(
      z.object({
        label: text(40),
        url: z.string().transform((u, ctx) => {
          const safe = normalizeSocialUrl(u);
          if (!safe) ctx.addIssue({ code: "custom", message: "Use an http(s) web address" });
          return safe ?? "";
        }),
      }),
    )
    .max(10),
});

export type ProfileInput = z.infer<typeof profileSchema>;
