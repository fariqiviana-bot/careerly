import type { Metadata } from "next";
import { LandingPage } from "@/components/marketing/landing-page";

export const metadata: Metadata = {
  title: "Farnavi — Honest AI Resume Builder with 1:1 MS Word & Vector PDF Parity",
  description:
    "Build ATS-ready resumes across 8 locked template series with true 1:1 MS Word and Vector PDF parity. Transparent pricing with one-time Job Hunt Passes and zero auto-renewal.",
};

export default function HomePage() {
  return <LandingPage />;
}