"use client";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import btn from "@/components/Button.module.css";
import { SetupGuide, type SetupStep } from "@/components/SetupGuide";
import { useWorkspace, type ProjectDetail, type ProjectSummary, type SetupStepState } from "@/lib/workspace";
import { previewHeadline } from "./sites/[projectId]/brief/headline";
import styles from "./home.module.css";

/** Figma screen 2 "Home with setup guide". */
export default function HomePage() {
  return (
    <AppShell active="Home">
      <HomeContent />
    </AppShell>
  );
}

const TYPE_LABEL: Record<ProjectSummary["type"], string> = { landing: "Landing page", website: "Website", store: "Site with a store" };
const STATUS: Record<ProjectSummary["status"], { tone: "neutral" | "success" | "warning"; label: string }> = {
  draft: { tone: "neutral", label: "Draft" },
  live: { tone: "success", label: "Live" },
  offline: { tone: "warning", label: "Offline" },
};

const LEARN = [
  { title: "How AI drafts your pages", meta: "2 min video", href: "/help?topic=ai-drafts" },
  { title: "Connecting your own domain", meta: "3 min read", href: "/help?topic=domains" },
  { title: "Taking mobile money payments", meta: "2 min video", href: "/help?topic=mobile-money" },
];

function greeting(d = new Date()) {
  const h = d.getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

/** Adds where each step happens, plus the copy and actions for the expanded one. */
function guideSteps(setup: SetupStepState[], projectId: string | undefined): SetupStep[] {
  const site = projectId ? `/sites/${projectId}` : null;
  const meta: Record<string, Omit<SetupStep, "id" | "label" | "done">> = {
    launch: { href: "/welcome", description: "Answer three quick questions so we set up the right tools for you.", action: { label: "Get started", href: "/welcome" } },
    brief: site ? { href: `${site}/brief`, description: "Tell Krepton who your customers are and how they reach you. It only uses what you write.", action: { label: "Continue brief", href: `${site}/brief` } } : {},
    draft: site ? { href: `${site}/editor`, description: "Krepton writes your pages from the brief. Anything it can’t confirm, like prices or opening hours, is flagged for you to fill in.", action: { label: "Generate draft", href: `${site}/editor` }, secondaryAction: { label: "How it works", href: "/help?topic=ai-drafts" } } : {},
    edit: site ? { href: `${site}/editor`, description: "Check every page reads the way you speak to customers, and fill in anything flagged.", action: { label: "Open editor", href: `${site}/editor` } } : {},
    preview: site ? { href: `${site}/preview`, description: "See your site the way customers will on their phones, and fix any flags before you publish.", action: { label: "Preview site", href: `${site}/preview` } } : {},
    publish: site ? { href: `${site}/preview`, description: "Choose your address and go live. You can take the site offline at any time.", action: { label: "Publish", href: `${site}/preview` } } : {},
  };
  return setup.map((s) => ({ ...s, ...meta[s.id] }));
}

function HomeContent() {
  const { user, project, projects, pageCount, setup, loading, refresh } = useWorkspace();

  if (loading) return <HomeSkeleton />;
  if (!user) {
    return (
      <section className={`${styles.card} ${styles.error}`} role="alert">
        <h2 className={styles.cardTitle}>We couldn’t load your workspace</h2>
        <p className="muted">Check your connection and try again.</p>
        <div><Button variant="secondary" onClick={() => void refresh()}>Try again</Button></div>
      </section>
    );
  }

  const first = user.name.trim().split(/\s+/)[0] || "there";
  const steps = guideSteps(setup, project?.id);
  const next = steps.find((s) => !s.done);

  return (
    <>
      <header className={styles.header}>
        <p className="eyebrow">Home</p>
        <h1>{greeting()}, {first}</h1>
      </header>

      <Banner project={project} next={next} doneCount={setup.filter((s) => s.done).length} />

      <SetupGuide steps={steps} id="setup-guide" />

      <div className={styles.cards}>
        <section className={styles.card} aria-labelledby="sites-title">
          <div className={styles.cardHead}>
            <h2 id="sites-title" className={styles.cardTitle}>Your sites</h2>
            <Link href="/sites" className={`${btn.btn} ${btn.plain} ${styles.viewAll}`}>View all</Link>
          </div>
          {projects.length === 0 ? (
            <p className="muted">You don’t have a site yet. <Link href="/welcome">Create your first site</Link>.</p>
          ) : (
            <ul className={styles.list}>
              {projects.slice(0, 3).map((p) => (
                <li key={p.id}>
                  <Link href={p.status === "draft" ? `/sites/${p.id}/editor` : `/sites/${p.id}/live`} className={styles.site}>
                    <span className={styles.siteIcon} aria-hidden><img src="/onboarding/store-small.svg" width={20} height={20} alt="" /></span>
                    <span className={styles.rowText}>
                      <span className={styles.rowTitle}>{p.name}</span>
                      <span className={styles.rowMeta}>
                        {TYPE_LABEL[p.type]}
                        {p.id === project?.id ? ` · ${pageCount} ${pageCount === 1 ? "page" : "pages"}` : ""}
                      </span>
                    </span>
                    <Badge tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <p className={styles.caption}>Visitors only see your site after you publish it.</p>
        </section>

        <section className={styles.card} aria-labelledby="learn-title">
          <h2 id="learn-title" className={styles.cardTitle}>Learn the basics</h2>
          <ul className={styles.list}>
            {LEARN.map((l) => (
              <li key={l.title}>
                <Link href={l.href} className={styles.learn}>
                  <img src="/onboarding/play.svg" width={20} height={20} alt="" />
                  <span className={styles.rowText}>
                    <span className={styles.rowTitle}>{l.title}</span>
                    <span className={styles.rowMeta}>{l.meta}</span>
                  </span>
                  <img src="/onboarding/chevron-right.svg" width={16} height={16} alt="" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

function Banner({ project, next, doneCount }: { project: ProjectDetail | null; next: SetupStep | undefined; doneCount: number }) {
  if (!project) {
    return (
      <section className={`${styles.banner} rise`} aria-labelledby="banner-title">
        <div className={styles.bannerText}>
          <p className={styles.bannerEyebrow}>Get started</p>
          <h2 id="banner-title" className={styles.bannerTitle}>Let’s build your first site.</h2>
          <p className={styles.bannerBody}>Answer three quick questions and Krepton sets up the right tools for you. It takes about two minutes.</p>
          <Link href="/welcome" className={`${btn.btn} ${btn.inverse} ${styles.bannerBtn}`}>Get started</Link>
        </div>
      </section>
    );
  }

  const live = project.status === "live";
  const brief = project.brief as (ProjectDetail["brief"] & { contactJson?: { address?: string } }) | null;
  const headline = previewHeadline({ businessName: brief?.businessName, purpose: brief?.purpose, audience: brief?.audience, address: brief?.contactJson?.address });
  const body = live
    ? "Your site is live. Keep it fresh: edit your pages any time and publish again when you’re ready."
    : next?.id === "brief"
      ? "Finish your brief so Krepton can write your first draft from your own words."
      : next?.id === "draft"
        ? "Your brief is done. Generate a first draft, then preview it on a phone before you publish."
        : "Your draft is ready. Review your pages and preview them on a phone before you publish.";
  const cta = live ? { label: "View live site", href: `/sites/${project.id}/live` } : { label: "Continue setup", href: next?.action?.href ?? `/sites/${project.id}/editor` };

  return (
    <section className={`${styles.banner} rise`} aria-labelledby="banner-title">
      <div className={styles.bannerText}>
        <p className={styles.bannerEyebrow}>{live ? "Your site is live" : "Your site in progress"}</p>
        <h2 id="banner-title" className={styles.bannerTitle}>
          {live ? `${project.name} is live.` : doneCount >= 2 ? `${project.name} is almost ready.` : `${project.name} is on its way.`}
        </h2>
        <p className={styles.bannerBody}>{body}</p>
        <Link href={cta.href} className={`${btn.btn} ${btn.inverse} ${styles.bannerBtn}`}>{cta.label}</Link>
      </div>
      <div className={styles.thumb} aria-label={`Preview of ${project.name}`} role="img">
        <span className={styles.thumbName}>{brief?.businessName || project.name}</span>
        {headline && headline !== (brief?.businessName || project.name)
          ? <span className={styles.thumbHeadline}>{headline}</span>
          : <span className={styles.thumbHeadlineEmpty}>Your headline appears after the brief</span>}
        <span className={styles.thumbImage} />
      </div>
    </section>
  );
}

function HomeSkeleton() {
  return (
    <div className="stack" aria-label="Loading your workspace" role="status">
      <div className="skeleton" style={{ height: 60, width: 320 }} />
      <div className="skeleton" style={{ height: 180, borderRadius: 14 }} />
      <div className="skeleton" style={{ height: 360, borderRadius: 12 }} />
    </div>
  );
}
