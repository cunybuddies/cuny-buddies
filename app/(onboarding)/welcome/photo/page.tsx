import type { Metadata } from "next";
import OnboardingStep from "@/components/OnboardingStep";

export const metadata: Metadata = { title: "Your photo · CUNY Buddies" };

export default function PhotoPage() {
  return <OnboardingStep stage="photo" />;
}
