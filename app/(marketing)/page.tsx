import type { Metadata } from "next";
import { LandingPage } from "@/components/marketing/landing-page";

export const metadata: Metadata = {
  title: "Free AI Resume Builder & ATS Checker | FARNAVI",
  description:
    "Write your resume, check it with our ATS resume checker, and tailor it to any job post in one click. Farnavi rewords what you've really done. It never makes anything up.",
};

export default function HomePage() {
  return <LandingPage />;
}