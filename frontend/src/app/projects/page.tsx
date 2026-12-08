import React, { Suspense } from "react";
import type { Metadata } from "next";
import { FolderGit2 } from "lucide-react";
import { ProjectOut, HomeOut, SkillOut } from "@/types/api";
import ProjectsListClient from "./ProjectsListClient";
import { DEFAULT_OG_IMAGE } from "@/lib/text";

// Rendered on every request, like the home page and the blog: a backend hiccup affects one visit, it is never
// cached as an empty projects page (and deploys no longer bake in an empty list from build time).
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Engineering Projects",
  description:
    "Explore open-source projects, high-performance backends, microservices, and web platforms developed by Bahodirbek.",
  alternates: {
    canonical: "https://bahodirbek.uz/projects",
  },
  openGraph: {
    title: "Engineering Projects | bahodirbek.uz",
    description:
      "Explore open-source projects, high-performance backends, microservices, and web platforms developed by Bahodirbek.",
    url: "https://bahodirbek.uz/projects",
    images: [DEFAULT_OG_IMAGE],
  },
};

async function getProjectsData(): Promise<{ projects: ProjectOut[]; skills: SkillOut[]; failed: boolean }> {
  const backendUrl = process.env.BACKEND_INTERNAL_URL || "http://127.0.0.1:8000";
  try {
    const [projectsRes, homeRes] = await Promise.all([
      fetch(`${backendUrl}/api/v1/projects/`, { cache: "no-store" }),
      fetch(`${backendUrl}/api/v1/home/`, { cache: "no-store" }),
    ]);
    if (!projectsRes.ok) {
      console.error("Failed to load projects:", projectsRes.status);
      return { projects: [], skills: [], failed: true };
    }

    const projects: ProjectOut[] = await projectsRes.json();
    const homeData: HomeOut = homeRes.ok
      ? await homeRes.json()
      : {
          profile: null,
          work_experience: [],
          projects: [],
          skills: [],
          contacts: [],
          education: [],
        };

    // Extract unique skills from both home and all projects
    const skillMap = new Map<number, SkillOut>();
    homeData.skills?.forEach((s) => skillMap.set(s.id, s));
    projects.forEach((p) => {
      p.skills?.forEach((s) => skillMap.set(s.id, s));
    });

    return {
      projects,
      skills: Array.from(skillMap.values()),
      failed: false,
    };
  } catch (err) {
    console.error("Failed to load projects data:", err);
    return { projects: [], skills: [], failed: true };
  }
}

export default async function ProjectsPage() {
  const { projects, skills, failed } = await getProjectsData();

  // Structured Data (CollectionPage)
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Engineering Projects — Bahodirbek",
    description: "Curated software engineering projects and applications by Bahodirbek.",
    url: "https://bahodirbek.uz/projects",
    mainEntity: {
      "@type": "ItemList",
      itemListElement: projects.map((project, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        item: {
          "@type": "SoftwareApplication",
          name: project.title,
          description: project.description || undefined,
          url: project.link || `https://bahodirbek.uz/projects/${project.id}`,
          applicationCategory: "DeveloperPlatform",
        },
      })),
    },
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Header section */}
      <div className="space-y-3 border-b border-[var(--border-color)] pb-6">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-orange-500/10 text-orange-500 border border-orange-500/20">
          <FolderGit2 className="w-3.5 h-3.5" />
          Software Engineering
        </div>
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--text-main)]">
          Projects & Code
        </h1>
        <p className="text-base sm:text-lg text-[var(--text-muted)] max-w-2xl leading-relaxed">
          Production systems, open-source libraries, APIs, and cloud experiments. Filter by skill to
          explore specific technical stacks.
        </p>
      </div>

      {failed ? (
        <div className="p-12 text-center rounded-2xl border border-dashed border-[var(--border-color)] bg-[var(--bg-card)] space-y-3">
          <FolderGit2 className="w-12 h-12 mx-auto text-orange-500/50" />
          <h2 className="text-lg font-semibold text-[var(--text-main)]">Projects could not be loaded right now</h2>
          <p className="text-sm text-[var(--text-muted)]">Please try again in a moment.</p>
          {/* a full reload on purpose: it asks the backend again */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a
            href="/projects"
            className="inline-block mt-2 px-4 py-2 rounded-lg text-sm font-medium bg-orange-600 hover:bg-orange-700 text-white"
          >
            Try again
          </a>
        </div>
      ) : (
      /* Projects interactive list with Suspense */
      <Suspense
        fallback={
          <div className="p-12 text-center text-sm text-[var(--text-muted)]">
            Loading projects...
          </div>
        }
      >
        <ProjectsListClient initialProjects={projects} allSkills={skills} />
      </Suspense>
      )}
    </div>
  );
}
