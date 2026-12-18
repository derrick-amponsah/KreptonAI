"use client";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, ApiError } from "./api";

export type ProjectSummary = {
  id: string;
  name: string;
  type: "landing" | "website" | "store";
  status: "draft" | "live" | "offline";
  hasUnpublished: boolean;
  address: { subdomain: string; publishState: string; visibility: string } | null;
};
export type ProjectDetail = ProjectSummary & {
  brief: { businessName: string; audience: string | null; purpose: string | null; mainAction: string } | null;
};
export type SetupStepState = { id: string; label: string; done: boolean };

type Workspace = {
  user: { id: string; firstName: string; lastName: string; name: string; email: string; phone: string | null; emailVerified: boolean } | null;
  workspace: { id: string; name: string; role: string } | null;
  projects: ProjectSummary[];
  project: ProjectDetail | null;
  pageCount: number;
  unreadEnquiries: number;
  /** Paid orders still to pack or deliver (0 when the user has no finance access). */
  toShip: number;
  /** The shop's currency (GHS unless the owner changed it). */
  currency: string;
  setup: SetupStepState[];
  loading: boolean;
  /** True when the account details could not be loaded even after retrying. */
  failed: boolean;
  selectProject: (id: string) => void;
  refresh: () => Promise<void>;
};

const Ctx = createContext<Workspace | null>(null);
const PROJECT_KEY = "krepton.project";

/** Derives the six setup-guide steps (Figma "Setup step") from what is actually saved. */
export function setupSteps(project: ProjectDetail | null, pageCount: number): SetupStepState[] {
  const live = project?.status === "live";
  const briefDone = !!project?.brief?.audience;
  return [
    { id: "launch", label: "Choose what to launch", done: !!project },
    { id: "brief", label: "Tell us about your business", done: briefDone || live },
    { id: "draft", label: "Generate your first draft with AI", done: pageCount > 0 || live },
    { id: "edit", label: "Review and edit your pages", done: live },
    { id: "preview", label: "Preview on a phone and fix any flags", done: live },
    { id: "publish", label: "Publish your site", done: live },
  ];
}

/** Loads the signed-in user, active workspace and current project once for every workspace screen. */
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState<Omit<Workspace, "selectProject" | "refresh" | "setup">>({
    user: null, workspace: null, projects: [], project: null, pageCount: 0, unreadEnquiries: 0, toShip: 0, currency: "GHS", loading: true, failed: false,
  });

  const retries = useRef(0);
  const load = useCallback(async () => {
    try {
      const me = await api<{ user: Workspace["user"]; workspaces: { id: string; name: string; role: string }[] }>("/auth/me");
      const stored = localStorage.getItem("krepton.workspace");
      const workspace = me.workspaces.find((w) => w.id === stored) ?? me.workspaces[0] ?? null;
      if (workspace) localStorage.setItem("krepton.workspace", workspace.id);
      const projects = workspace ? await api<ProjectSummary[]>("/projects") : [];
      // A project in the URL wins, then the last one used, then the newest.
      const fromUrl = pathname.match(/^\/sites\/([0-9a-f-]{36})/)?.[1];
      const wanted = fromUrl ?? localStorage.getItem(PROJECT_KEY);
      const current = projects.find((p) => p.id === wanted) ?? projects[0];
      let project: ProjectDetail | null = null;
      let pageCount = 0;
      let unreadEnquiries = 0;
      let toShip = 0;
      let currency = "GHS";
      if (current) {
        localStorage.setItem(PROJECT_KEY, current.id);
        const [detail, pages, enquiries, orders, store] = await Promise.all([
          api<ProjectDetail>(`/projects/${current.id}`),
          api<unknown[]>(`/projects/${current.id}/pages`).catch(() => []),
          api<{ status: string }[]>(`/projects/${current.id}/enquiries`).catch(() => []),
          api<{ paymentState: string; fulfilmentState: string }[]>(`/projects/${current.id}/orders`).catch(() => []),
          api<{ currency: string }>(`/projects/${current.id}/store`).catch(() => null),
        ]);
        project = { ...current, ...detail };
        pageCount = pages.length;
        unreadEnquiries = enquiries.filter((e) => e.status === "new").length;
        toShip = Array.isArray(orders) ? orders.filter((o) => o.paymentState === "paid" && (o.fulfilmentState === "new" || o.fulfilmentState === "in_progress")).length : 0;
        currency = store?.currency ?? "GHS";
      }
      setState({ user: me.user, workspace, projects, project, pageCount, unreadEnquiries, toShip, currency, loading: false, failed: false });
      retries.current = 0;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 404)) {
        router.replace(`/sign-in?next=${encodeURIComponent(pathname)}`);
        return;
      }
      // A server hiccup should not leave the screen empty: retry a couple of times, then say so.
      if (retries.current < 2) { retries.current += 1; setTimeout(() => void load(), 900 * retries.current); return; }
      setState((s) => ({ ...s, loading: false, failed: true }));
    }
  }, [pathname, router]);

  useEffect(() => {
    void load();
    // Reload only when the project in the URL changes, not on every navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname.match(/^\/sites\/([0-9a-f-]{36})/)?.[1]]);

  const value = useMemo<Workspace>(() => ({
    ...state,
    setup: setupSteps(state.project, state.pageCount),
    selectProject: (id) => { localStorage.setItem(PROJECT_KEY, id); void load(); },
    refresh: load,
  }), [state, load]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWorkspace() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWorkspace must be used inside WorkspaceProvider (AppShell)");
  return v;
}

/** Initials for avatars, e.g. "Ama Mensah" -> "AM". */
export function initials(name?: string | null) {
  return (name ?? "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
}
