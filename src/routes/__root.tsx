import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { Toaster } from "../components/ui/sonner";
import { TooltipProvider } from "../components/ui/tooltip";
import { supabase } from "../integrations/supabase/client";

import appCss from "../styles.css?url";
import { shouldReloadModule } from "../lib/module-recovery";
import { reportVibeError } from "../lib/vibe-error-reporting";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The requested Edunite2Serve IMS record or module could not be found.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Return to IMS Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    try {
      if (navigator.onLine && shouldReloadModule(error, window.sessionStorage, Date.now())) {
        window.location.reload();
        return;
      }
    } catch {
      // If the browser denies session storage, keep the manual retry controls.
    }
    reportVibeError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  const handleReset = () => {
    try {
      // In case localStorage holds malformed or outdated IMS state
      const raw = localStorage.getItem("edunite2serve_ims_state_v4");
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (!parsed.users || !Array.isArray(parsed.users)) {
            localStorage.removeItem("edunite2serve_ims_state_v4");
          }
        } catch {
          localStorage.removeItem("edunite2serve_ims_state_v4");
        }
      }
    } catch {
      // ignore
    }
    router.invalidate();
    reset();
  };

  const handleClearCacheAndReload = () => {
    try {
      localStorage.removeItem("edunite2serve_ims_state_v4");
    } catch {
      // ignore
    }
    window.location.href = "/";
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">IMS Module Error</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          An error occurred while loading this view. You can reload or return to the main dashboard.
        </p>
        {(error as Error)?.message && (
          <div className="mt-3 p-2.5 rounded-lg border border-destructive/20 bg-destructive/5 text-xs text-destructive font-mono text-left overflow-auto max-h-36">
            <div className="font-semibold">{(error as Error).message}</div>
            {(error as Error)?.stack && (
              <pre className="text-[10px] text-muted-foreground mt-1 whitespace-pre-wrap">
                {(error as Error).stack!.split("\n").slice(0, 5).join("\n")}
              </pre>
            )}
          </div>
        )}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={handleReset}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Retry
          </button>
          <button
            onClick={handleClearCacheAndReload}
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Reset Workspace Cache & Reload
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go to IMS Home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Edunite2Serve IMS | Integrated Management System" },
      {
        name: "description",
        content:
          "Enterprise management platform for Edunite2Serve — HR, Finance, Procurement, Grants, Assets, and Compliance.",
      },
      { name: "author", content: "Edunite2Serve" },
      { property: "og:title", content: "Edunite2Serve IMS" },
      {
        property: "og:description",
        content: "Integrated Management System - Enterprise for Wholeness",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "preconnect",
        href: "https://fonts.googleapis.com",
      },
      {
        rel: "preconnect",
        href: "https://fonts.gstatic.com",
        crossOrigin: "anonymous",
      },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Mulish:ital,wght@0,300..900;1,300..900&display=swap",
      },
      {
        rel: "stylesheet",
        href: appCss,
      },
      {
        rel: "icon",
        type: "image/png",
        href: "https://vibe.filesafe.space/1794402760003288526/attachments/a1f900fe-a8bb-42ac-aafa-acc12aeb5213.png",
      },
      {
        rel: "apple-touch-icon",
        href: "https://vibe.filesafe.space/1794402760003288526/attachments/a1f900fe-a8bb-42ac-aafa-acc12aeb5213.png",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" style={{ fontFamily: "'Mulish', sans-serif" }}>
      <head>
        <HeadContent />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem("emis-theme");if(t==="dark"||(!t&&window.matchMedia("(prefers-color-scheme:dark)").matches)){document.documentElement.classList.add("dark");}else{document.documentElement.classList.remove("dark");}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="antialiased min-h-screen bg-background text-foreground">
        <TooltipProvider delayDuration={150} skipDelayDuration={200}>
          {children}
        </TooltipProvider>
        <Toaster position="top-right" richColors />
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();

  useEffect(() => {
    try {
      localStorage.removeItem("edunite2serve_ims_state_v4");
      localStorage.removeItem("emis_fallback_state");
    } catch {
      // ignore
    }
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      router.invalidate();
      if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
    });
    return () => {
      data.subscription.unsubscribe();
    };
  }, [router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <Outlet />
    </QueryClientProvider>
  );
}
