"use client";

// Editable "my profile" form. Loads and saves the profile on the account.

import { useState } from "react";
import Button from "@/components/Button";
import ProfilePhoto from "@/components/ProfilePhoto";
import ScheduleSetup from "@/components/schedule/ScheduleSetup";
import {
  BOROUGHS,
  CAMPUSES,
  type CampusId,
} from "@/lib/campuses";
import { ACADEMIC_YEARS, isAcademicYear } from "@/lib/years";
import {
  displayName,
  initials,
  type Gender,
  type SocialLink,
  type User,
} from "@/lib/types";
import { saveDraft, saveProfileToAccount } from "@/lib/profile-client";
import { parseSocialLines } from "@/lib/social-links";

// The form keeps list fields as raw strings so they are easy to type into.
type FormState = {
  firstName: string;
  lastName: string;
  showLastInitialOnly: boolean;
  age: string;
  gender: Gender;
  showGender: boolean;
  campusId: CampusId;
  majors: string; // comma separated
  year: string;
  hobbies: string; // comma separated
  clubs: string; // comma separated
  lookingFor: string; // comma separated
  socials: string; // one per line: "Label, https://..."
};

const csvToArr = (s: string) =>
  s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

const arrToCsv = (a: string[]) => a.join(", ");

function socialsToText(socials: SocialLink[]) {
  return socials.map((s) => `${s.label}, ${s.url}`).join("\n");
}


function userToForm(u: User): FormState {
  return {
    firstName: u.firstName,
    lastName: u.lastName,
    showLastInitialOnly: u.showLastInitialOnly,
    age: u.age ? String(u.age) : "",
    gender: u.gender,
    showGender: u.showGender,
    // Saved profiles always have a valid campusId (the server checks it).
    campusId: u.campusId,
    majors: arrToCsv(u.majors),
    year: u.year,
    hobbies: arrToCsv(u.hobbies),
    clubs: arrToCsv(u.clubs),
    lookingFor: arrToCsv(u.lookingFor),
    socials: socialsToText(u.socials),
  };
}

function formToUser(f: FormState): User {
  return {
    id: "me", // replaced with the signed-in id on save
    firstName: f.firstName.trim(),
    lastName: f.lastName.trim(),
    showLastInitialOnly: f.showLastInitialOnly,
    age: Number(f.age) || 0,
    gender: f.gender,
    showGender: f.showGender,
    campusId: f.campusId,
    majors: csvToArr(f.majors),
    year: f.year.trim(),
    hobbies: csvToArr(f.hobbies),
    clubs: csvToArr(f.clubs),
    lookingFor: csvToArr(f.lookingFor),
    socials: parseSocialLines(f.socials).links,
  };
}

// Starts from the profile saved to the account (loaded on the server) and
// saves back to it; the browser keeps a copy for onboarding.
export default function ProfileEditor({ initial }: { initial: User }) {
  const [form, setForm] = useState<FormState>(() => userToForm(initial));
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [socialErrors, setSocialErrors] = useState<string[]>([]);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const { errors } = parseSocialLines(form.socials);
    setSocialErrors(errors);
    if (errors.length > 0) return;
    const user = { ...formToUser(form), id: initial.id };
    setSaving(true);
    const error = await saveProfileToAccount(user);
    setSaving(false);
    setSaveError(error ?? "");
    if (error) return;
    setSaved(true);
    saveDraft(user, user.id);
  }

  const input =
    "rounded-xl border border-border bg-surface px-4 py-2.5 text-sm outline-none focus:border-brand";

  return (
    <div className="flex flex-col gap-6">
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <div className="rounded-2xl border border-border bg-surface p-6 sm:p-8">
        <h1 className="text-2xl font-bold">My profile</h1>
        <p className="mt-1 text-muted">
          Shown to classmates as{" "}
          <span className="font-semibold text-foreground">
            {displayName(formToUser(form))}
          </span>
          {/* "Ron V." already ends the sentence. */}
          {!displayName(formToUser(form)).endsWith(".") && "."}
        </p>

        <div className="mt-6">
          <ProfilePhoto userId={initial.id} initials={initials(formToUser(form))} />
        </div>

        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <Field label="First name">
            <input
              className={input}
              value={form.firstName}
              onChange={(e) => set("firstName", e.target.value)}
            />
          </Field>
          <Field label="Last name">
            <input
              className={input}
              value={form.lastName}
              onChange={(e) => set("lastName", e.target.value)}
            />
          </Field>

          <Toggle
            label="Show only first letter of last name"
            checked={form.showLastInitialOnly}
            onChange={(v) => set("showLastInitialOnly", v)}
          />
          <Field label="Age">
            <input
              type="number"
              min={0}
              className={input}
              value={form.age}
              onChange={(e) => set("age", e.target.value)}
            />
          </Field>

          <Field label="Gender">
            <select
              className={input}
              value={form.gender}
              onChange={(e) => set("gender", e.target.value as Gender)}
            >
              <option value="female">Female</option>
              <option value="male">Male</option>
            </select>
          </Field>
          <Toggle
            label="Show gender on profile"
            checked={form.showGender}
            onChange={(v) => set("showGender", v)}
          />

          <Field label="Primary campus">
            <select
              className={input}
              value={form.campusId}
              onChange={(e) => set("campusId", e.target.value as CampusId)}
            >
              {BOROUGHS.map((borough) => (
                <optgroup key={borough} label={borough}>
                  {CAMPUSES.filter((c) => c.borough === borough).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </Field>
          <Field label="Year">
            <select
              className={input}
              value={form.year}
              onChange={(e) => set("year", e.target.value)}
            >
              {/* Keep a value saved before this list existed selectable. */}
              {!isAcademicYear(form.year) && <option value={form.year}>{form.year || "Select your year"}</option>}
              {ACADEMIC_YEARS.map((year) => (
                <option key={year}>{year}</option>
              ))}
            </select>
          </Field>

          <Field label="Majors (comma separated)">
            <input
              className={input}
              value={form.majors}
              onChange={(e) => set("majors", e.target.value)}
            />
          </Field>
          <Field label="Looking for (comma separated)">
            <input
              className={input}
              value={form.lookingFor}
              onChange={(e) => set("lookingFor", e.target.value)}
            />
          </Field>

          <Field label="Hobbies (comma separated)">
            <input
              className={input}
              value={form.hobbies}
              onChange={(e) => set("hobbies", e.target.value)}
            />
          </Field>
          <Field label="Clubs (comma separated)">
            <input
              className={input}
              value={form.clubs}
              onChange={(e) => set("clubs", e.target.value)}
            />
          </Field>

                    <Field label="Social links (one per line: Label, URL)" full>
            <textarea
              rows={3}
              className={input}
              value={form.socials}
              onChange={(e) => set("socials", e.target.value)}
              aria-invalid={socialErrors.length > 0}
              aria-describedby={
                socialErrors.length > 0 ? "social-errors" : undefined
              }
            />
            {socialErrors.length > 0 && (
              <ul
                id="social-errors"
                role="alert"
                className="text-sm font-medium text-red-700"
              >
                {socialErrors.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            )}
          </Field>
        </div>

        <div className="mt-6 flex items-center gap-4">
          <Button type="submit" disabled={saving}>
            {saving ? "Saving…" : "Save changes"}
          </Button>
          {saved && (
            <span className="text-sm font-medium text-brand">Saved.</span>
          )}
          {saveError && (
            <span role="alert" className="text-sm font-medium text-red-700">
              {saveError}
            </span>
          )}
        </div>
      </div>
    </form>
      <section id="schedule" className="scroll-mt-6 rounded-2xl border border-border bg-surface p-6 sm:p-8">
        <h2 className="text-xl font-bold">Schedule</h2>
        <p className="mb-5 mt-1 text-sm text-muted">Your classes and free time, week by week.</p>
        <ScheduleSetup owner={initial.id} />
      </section>
    </div>
  );
}

function Field({
  label,
  children,
  full,
}: {
  label: string;
  children: React.ReactNode;
  full?: boolean;
}) {
  return (
    <label className={`flex flex-col gap-2 ${full ? "sm:col-span-2" : ""}`}>
      <span className="text-sm font-semibold">{label}</span>
      {children}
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
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-3 self-end py-2.5">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 accent-brand"
      />
      <span className="text-sm font-medium">{label}</span>
    </label>
  );
}
