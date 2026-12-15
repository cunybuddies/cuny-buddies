"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Avatar from "@/components/Avatar";
import Button from "@/components/Button";
import ProfilePhoto from "@/components/ProfilePhoto";
import {
  BOROUGHS,
  CAMPUSES,
  isCampusId,
  type CampusId,
} from "@/lib/campuses";
import { ACADEMIC_YEARS, isAcademicYear } from "@/lib/years";
import { fetchAccountProfile, loadDraft, saveDraft, saveProfileToAccount } from "@/lib/profile-client";
import { normalizeSocialUrl } from "@/lib/social-links";
import type { Gender, SocialLink, User } from "@/lib/types";


export type OnboardingStage =
  | "name"
  | "about"
  | "campus"
  | "looking-for"
  | "hobbies"
  | "clubs"
  | "socials"
  | "photo"
  | "calendar";

type FormState = {
  firstName: string;
  lastName: string;
  showLastInitialOnly: boolean;
  age: string;
  gender: Gender;
  showGender: boolean;
  campusId: CampusId | "";
  majors: string;
  year: string;
  hobbies: string;
  clubs: string;
  lookingFor: string;
  instagram: string;
  linkedin: string;
  github: string;
};

const stages: { id: OnboardingStage; title: string }[] = [
  { id: "name", title: "Your name" },
  { id: "about", title: "About you" },
  { id: "campus", title: "Campus life" },
  { id: "looking-for", title: "What you’re looking for" },
  { id: "hobbies", title: "Hobbies" },
  { id: "clubs", title: "Clubs" },
  { id: "socials", title: "Social links" },
  { id: "photo", title: "Your photo" },
  { id: "calendar", title: "Weekly availability" },
];

const choiceSteps = {
  "looking-for": {
    field: "lookingFor",
    heading: "What are you looking for?",
    description: "Choose the kinds of connections you’d like to make at CUNY.",
    options: [
      "Friends",
      "Study mates",
      "Classmates",
      "Project partners",
      "Mentors",
      "Networking",
      "Campus activities",
      "Connections",
    ],
  },
  hobbies: {
    field: "hobbies",
    heading: "What do you enjoy?",
    description: "Pick a few hobbies to help classmates find things in common.",
    options: [
      "Basketball",
      "Photography",
      "Music",
      "Gaming",
      "Reading",
      "Cooking",
      "Hiking",
      "Dancing",
      "Art & design",
      "Fitness",
      "Movies",
      "Chess",
      "Travel",
      "Writing",
      "Coding",
    ],
  },
  clubs: {
    field: "clubs",
    heading: "Which clubs are you interested in?",
    description: "Select clubs you’re part of or would like to explore.",
    options: [
      "ACM",
      "Women in CS",
      "Robotics Club",
      "Debate Society",
      "Student Government",
      "Anime Club",
      "Pre-Law Society",
      "Dance Team",
      "Environmental Club",
      "Business Club",
      "Photography Club",
      "Cultural clubs",
    ],
  },
} as const;

function stageHref(stage: OnboardingStage): string {
  return stage === "name" ? "/welcome" : `/welcome/${stage}`;
}

const inputClass =
  "w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15";
const csvToArray = (value: string) =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
const arrayToCsv = (items: string[]) => items.join(", ");

function socialsToFields(socials: SocialLink[]) {
  const getUrl = (label: string) =>
    socials.find(
      (social) => social.label.trim().toLowerCase() === label.toLowerCase(),
    )?.url ?? "";

  return {
    instagram: getUrl("Instagram"),
    linkedin: getUrl("LinkedIn"),
    github: getUrl("GitHub"),
  };
}

type SocialFields = Pick<FormState, "instagram" | "linkedin" | "github">;

function socialEntries(fields: SocialFields) {
  return [
    { label: "Instagram", raw: fields.instagram },
    { label: "LinkedIn", raw: fields.linkedin },
    { label: "GitHub", raw: fields.github },
  ].map(({ label, raw }) => ({ label, raw, url: normalizeSocialUrl(raw) }));
}

// Only safe web links are saved; anything else is caught by
// invalidSocialLabels before the user can continue.
function fieldsToSocials(fields: SocialFields): SocialLink[] {
  return socialEntries(fields).flatMap(({ label, url }) =>
    url ? [{ label, url }] : [],
  );
}

// Fields with text in them that isn't a safe web link.
function invalidSocialLabels(fields: SocialFields): string[] {
  return socialEntries(fields)
    .filter(({ raw, url }) => raw.trim() && !url)
    .map(({ label }) => label);
}

function emptyForm(): FormState {
  return {
    firstName: "",
    lastName: "",
    showLastInitialOnly: true,
    age: "",
    gender: "female",
    showGender: true,
    campusId: "",
    majors: "",
    year: "",
    hobbies: "",
    clubs: "",
    lookingFor: "Friends, Study mates",
    instagram: "",
    linkedin: "",
    github: "",
  };
}

function userToForm(user: User): FormState {
  return {
    firstName: user.firstName,
    lastName: user.lastName,
    showLastInitialOnly: user.showLastInitialOnly,
    age: user.age ? String(user.age) : "",
    gender: user.gender,
    showGender: user.showGender,
    campusId: isCampusId(user.campusId) ? user.campusId : "",
    majors: arrayToCsv(user.majors),
    year: user.year,
    hobbies: arrayToCsv(user.hobbies),
    clubs: arrayToCsv(user.clubs),
    lookingFor: arrayToCsv(user.lookingFor),
    ...socialsToFields(user.socials),
  };
}

function formToUser(form: FormState): User {
  return {
    id: "me",
    firstName: form.firstName.trim(),
    lastName: form.lastName.trim(),
    showLastInitialOnly: form.showLastInitialOnly,
    age: Number(form.age) || 0,
    gender: form.gender,
    showGender: form.showGender,
    // Empty until the campus step; the draft maps it back to "" and the
    // server rejects a profile without a campus.
    campusId: (isCampusId(form.campusId) ? form.campusId : "") as CampusId,
    majors: csvToArray(form.majors),
    year: form.year.trim(),
    hobbies: csvToArray(form.hobbies),
    clubs: csvToArray(form.clubs),
    lookingFor: csvToArray(form.lookingFor),
    socials: fieldsToSocials(form),
  };
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-2">
      <span className="text-sm font-semibold">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </label>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-3 rounded-xl border border-border px-4 py-3">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 accent-brand"
      />
      <span className="text-sm font-medium">{label}</span>
    </label>
  );
}

export default function OnboardingStep({
  stage,
}: {
  stage: OnboardingStage;
}) {
  const router = useRouter();
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [hasPhoto, setHasPhoto] = useState(false);
  const [otherOpen, setOtherOpen] = useState(false);
  const [otherAnswer, setOtherAnswer] = useState("");
  const stageIndex = stages.findIndex((item) => item.id === stage);
  const user = formToUser(form);
  const choiceStep =
    stage === "looking-for" || stage === "hobbies" || stage === "clubs"
      ? choiceSteps[stage]
      : null;

  // The account's saved profile comes first. Otherwise this browser's draft,
  // but only if the signed-in student wrote it; otherwise the sign-up names.
  useEffect(() => {
    let active = true;
    void fetchAccountProfile().then((data) => {
      if (!active || !data) return;
      setOwnerId(data.userId);
      const draft = data.profile ?? loadDraft(data.userId);
      if (draft) setForm(userToForm(draft));
      else if (data.account) {
        const { firstName, lastName } = data.account;
        setForm((current) => ({
          ...current,
          firstName: current.firstName || firstName,
          lastName: current.lastName || lastName,
        }));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    const updated = { ...form, [key]: value };
    setForm(updated);
    setError("");
    saveDraft(formToUser(updated), ownerId);
  }

  function toggleChoice(key: "lookingFor" | "hobbies" | "clubs", option: string) {
    const choices = csvToArray(form[key]);
    const selected = choices.some(
      (choice) => choice.toLocaleLowerCase() === option.toLocaleLowerCase(),
    );
    update(
      key,
      arrayToCsv(
        selected
          ? choices.filter(
              (choice) =>
                choice.toLocaleLowerCase() !== option.toLocaleLowerCase(),
            )
          : [...choices, option],
      ),
    );
  }

  function addOtherChoice() {
    if (!choiceStep) return;
    const answer = otherAnswer.trim();
    if (!answer) return;

    const key = choiceStep.field;
    const choices = csvToArray(form[key]);
    if (
      !choices.some(
        (choice) => choice.toLocaleLowerCase() === answer.toLocaleLowerCase(),
      )
    ) {
      update(key, arrayToCsv([...choices, answer]));
    }
    setOtherAnswer("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (stageIndex < 0) {
      setError("This onboarding page could not be found.");
      return;
    }
    if (stage === "name" && (!form.firstName.trim() || !form.lastName.trim())) {
      setError("Enter your first and last name to continue.");
      return;
    }
    const age = Number(form.age);
    if (stage === "about" && form.age.trim() && !(Number.isInteger(age) && age >= 13 && age <= 100)) {
      setError("Enter an age from 13 to 100, or leave it blank.");
      return;
    }
    if (stage === "campus" && !isCampusId(form.campusId)) {
      setError("Select your primary campus to continue.");
      return;
    }
    if (stage === "campus" && !isAcademicYear(form.year)) {
      setError("Select your year to continue.");
      return;
    }
    if (stage === "campus" && csvToArray(form.majors).length === 0) {
      setError("Add at least one major to continue.");
      return;
    }

    if (stage === "socials") {
      const invalid = invalidSocialLabels(form);
      if (invalid.length > 0) {
        setError(
          `Check your ${invalid.join(" and ")} link: use a web address like https://instagram.com/yourname, or leave it blank.`,
        );
        return;
      }
    }

    setError("");
    saveDraft(user, ownerId);

    // The socials step is the last profile step: save the profile to the
    // account so other students can match with it.
    if (stage === "socials") {
      setSaving(true);
      const result = await saveProfileToAccount(user);
      setSaving(false);
      if (result) {
        setError(result);
        return;
      }
    }

    if (stageIndex === stages.length - 1) {
      router.push("/me");
      return;
    }
    router.push(stageHref(stages[stageIndex + 1].id));
  }

  return (
    <main className="min-h-screen bg-bg px-4 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto w-full max-w-2xl">
        <header className="mb-10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Avatar initials="CB" size="sm" />
            <span className="font-bold">CUNY Buddies</span>
          </div>
          <Button href="/" variant="outline" className="px-4 py-2">
            Back to sign in
          </Button>
        </header>

        <div className="mb-7 text-center">
          <p className="text-sm font-semibold text-brand">YOUR CUNY COMMUNITY</p>
          <h1 className="mt-2 text-3xl font-bold sm:text-4xl">
            Let’s set up your profile
          </h1>
          <p className="mx-auto mt-3 max-w-lg text-muted">
            Answer a few quick questions to introduce yourself to classmates.
          </p>
        </div>

        <div>
          <section className="rounded-2xl border border-border bg-surface p-6 shadow-sm sm:p-8">
            <div className="mb-6">
              <div className="mb-3 flex items-center justify-between text-sm">
                <span className="font-semibold">
                  Step {stageIndex + 1} of {stages.length}
                </span>
                <span className="text-muted">{stages[stageIndex]?.title}</span>
              </div>
              <div
                role="progressbar"
                aria-label="Profile setup progress"
                aria-valuemin={1}
                aria-valuemax={stages.length}
                aria-valuenow={stageIndex + 1}
                className="h-2 overflow-hidden rounded-full bg-brand-soft"
              >
                <div
                  className="h-full rounded-full bg-brand transition-all"
                  style={{
                    width: `${((stageIndex + 1) / stages.length) * 100}%`,
                  }}
                />
              </div>
            </div>

            <form onSubmit={handleSubmit} noValidate>
              {stage === "name" && (
                <div className="flex flex-col gap-5">
                  <div>
                    <h2 className="text-xl font-bold">What should we call you?</h2>
                    <p className="mt-1 text-sm text-muted">
                      Choose how you’d like classmates to see your name.
                    </p>
                  </div>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <Field label="First name">
                      <input
                        autoComplete="given-name"
                        className={inputClass}
                        value={form.firstName}
                        onChange={(event) => update("firstName", event.target.value)}
                      />
                    </Field>
                    <Field label="Last name">
                      <input
                        autoComplete="family-name"
                        className={inputClass}
                        value={form.lastName}
                        onChange={(event) => update("lastName", event.target.value)}
                      />
                    </Field>
                    <div className="sm:col-span-2">
                      <Toggle
                        label="Show only the first letter of my last name"
                        checked={form.showLastInitialOnly}
                        onChange={(value) => update("showLastInitialOnly", value)}
                      />
                    </div>
                  </div>
                </div>
              )}

              {stage === "about" && (
                <div className="flex flex-col gap-5">
                  <div>
                    <h2 className="text-xl font-bold">A little more about you</h2>
                    <p className="mt-1 text-sm text-muted">
                      Age and gender are optional. You control what appears on your profile.
                    </p>
                  </div>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <Field label="Age" hint="Optional">
                      <input
                        type="number"
                        min={0}
                        max={120}
                        className={inputClass}
                        value={form.age}
                        onChange={(event) => update("age", event.target.value)}
                      />
                    </Field>
                    <Field label="Gender">
                      <select
                        className={inputClass}
                        value={form.gender}
                        onChange={(event) =>
                          update("gender", event.target.value as Gender)
                        }
                      >
                        <option value="female">Female</option>
                        <option value="male">Male</option>
                      </select>
                    </Field>
                    <div className="sm:col-span-2">
                      <Toggle
                        label="Show my gender on my profile"
                        checked={form.showGender}
                        onChange={(value) => update("showGender", value)}
                      />
                    </div>
                  </div>
                </div>
              )}

              {stage === "campus" && (
                <div className="flex flex-col gap-5">
                  <div>
                    <h2 className="text-xl font-bold">Where do you study?</h2>
                    <p className="mt-1 text-sm text-muted">
                      Add your CUNY college, major, and year.
                    </p>
                  </div>
                  <div className="flex flex-col gap-5">
                    <Field label="Primary campus">
                      <select
                        className={inputClass}
                        value={form.campusId}
                        onChange={(event) =>
                          update(
                            "campusId",
                            event.target.value as CampusId | "",
                          )
                        }
                      >
                        <option value="">Select your primary campus</option>
                        {BOROUGHS.map((borough) => (
                          <optgroup key={borough} label={borough}>
                            {CAMPUSES.filter((campus) => campus.borough === borough).map(
                              (campus) => (
                                <option key={campus.id} value={campus.id}>
                                  {campus.name}
                                </option>
                              ),
                            )}
                          </optgroup>
                        ))}
                      </select>
                    </Field>
                    <Field label="Major(s)" hint="Separate multiple majors with commas.">
                      <input
                        placeholder="e.g. Psychology, Biology"
                        className={inputClass}
                        value={form.majors}
                        onChange={(event) => update("majors", event.target.value)}
                      />
                    </Field>
                    <Field label="Year">
                      <select
                        className={inputClass}
                        value={isAcademicYear(form.year) ? form.year : ""}
                        onChange={(event) => update("year", event.target.value)}
                      >
                        <option value="">Select your year</option>
                        {ACADEMIC_YEARS.map((year) => (
                          <option key={year}>{year}</option>
                        ))}
                      </select>
                    </Field>
                  </div>
                </div>
              )}

              {choiceStep && (
                <div className="flex flex-col gap-5">
                  <div>
                    <h2 className="text-xl font-bold">{choiceStep.heading}</h2>
                    <p className="mt-1 text-sm text-muted">
                      {choiceStep.description}
                    </p>
                  </div>
                  <div
                    role="group"
                    aria-label={choiceStep.heading}
                    className="grid grid-cols-2 gap-3 sm:grid-cols-3"
                  >
                    {choiceStep.options.map((option) => {
                      const selected = csvToArray(form[choiceStep.field]).some(
                        (choice) =>
                          choice.toLocaleLowerCase() ===
                          option.toLocaleLowerCase(),
                      );
                      return (
                        <button
                          key={option}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => toggleChoice(choiceStep.field, option)}
                          className={`min-h-12 touch-manipulation cursor-pointer select-none rounded-xl border px-3 py-2 text-sm font-medium transition-colors active:scale-[0.98] ${
                            selected
                              ? "border-brand bg-brand-soft text-brand-soft-fg"
                              : "border-border bg-surface hover:bg-bg"
                          }`}
                        >
                          {option}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      aria-pressed={otherOpen}
                      aria-expanded={otherOpen}
                      onClick={() => setOtherOpen((open) => !open)}
                      className={`min-h-12 touch-manipulation cursor-pointer select-none rounded-xl border px-3 py-2 text-sm font-semibold transition-colors active:scale-[0.98] ${
                        otherOpen
                          ? "border-brand bg-brand-soft text-brand-soft-fg"
                          : "border-border bg-surface hover:bg-bg"
                      }`}
                    >
                      Other
                    </button>
                  </div>
                  {otherOpen && (
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        aria-label="Add your own answer"
                        placeholder="Type your own answer"
                        className={inputClass}
                        value={otherAnswer}
                        onChange={(event) => setOtherAnswer(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            addOtherChoice();
                          }
                        }}
                      />
                      <Button
                        type="button"
                        onClick={addOtherChoice}
                        disabled={!otherAnswer.trim()}
                        className="shrink-0"
                      >
                        Add answer
                      </Button>
                    </div>
                  )}
                  <p className="text-xs text-muted">
                    Select as many as you like. Your choices save automatically.
                  </p>
                </div>
              )}

              {stage === "socials" && (
                <div className="flex flex-col gap-5">
                  <div>
                    <h2 className="text-xl font-bold">Connect with classmates</h2>
                    <p className="mt-1 text-sm text-muted">
                      Add any social profiles you’d like to share. This step is optional.
                    </p>
                  </div>
                  <Field label="Instagram">
                    <input
                      type="text"
                      inputMode="url"
                      placeholder="https://instagram.com/yourname (optional)"
                      className={inputClass}
                      value={form.instagram}
                      onChange={(event) => update("instagram", event.target.value)}
                    />
                  </Field>
                  <Field label="LinkedIn">
                    <input
                      type="text"
                      inputMode="url"
                      placeholder="https://linkedin.com/in/yourname (optional)"
                      className={inputClass}
                      value={form.linkedin}
                      onChange={(event) => update("linkedin", event.target.value)}
                    />
                  </Field>
                  <Field label="GitHub">
                    <input
                      type="text"
                      inputMode="url"
                      placeholder="https://github.com/yourname (optional)"
                      className={inputClass}
                      value={form.github}
                      onChange={(event) => update("github", event.target.value)}
                    />
                  </Field>
                  <p className="rounded-xl bg-brand-soft p-4 text-sm text-brand-soft-fg">
                    Your answers save as you type. You can edit them later from My profile.
                  </p>
                </div>
              )}

              {stage === "photo" && (
                <div className="flex flex-col gap-5">
                  <div>
                    <h2 className="text-xl font-bold">Add a profile photo</h2>
                    <p className="mt-1 text-sm text-muted">
                      Help classmates recognize you on campus. This step is optional.
                    </p>
                  </div>
                  {ownerId && (
                    <ProfilePhoto
                      userId={ownerId}
                      initials={`${form.firstName.charAt(0)}${form.lastName.charAt(0)}`.toUpperCase()}
                      onPhoto={setHasPhoto}
                    />
                  )}
                </div>
              )}

              {error && (
                <p role="alert" className="mt-5 text-sm font-medium text-red-700">
                  {error}
                </p>
              )}

              <div className="mt-7 flex items-center justify-between border-t border-border pt-5">
                {stageIndex > 0 ? (
                  <Button
                    href={stageHref(stages[stageIndex - 1].id)}
                    variant="outline"
                  >
                    Back
                  </Button>
                ) : (
                  <span />
                )}
                {/* Submits the form so each step's checks run and the socials
                    step saves the profile before moving on. */}
                <Button type="submit" disabled={saving || (stage === "photo" && !hasPhoto)}>
                  {saving ? "Saving…" : "Continue"}
                </Button>
              </div>
              {stage === "photo" && !hasPhoto && (
                <Link
                  href={stageHref("calendar")}
                  className="mx-auto mt-4 flex min-h-11 w-fit items-center px-3 text-center text-xs text-muted underline underline-offset-2 hover:text-foreground"
                >
                  I do not want to upload a photo at this time
                </Link>
              )}
            </form>
          </section>

        </div>
      </div>
    </main>
  );
}
