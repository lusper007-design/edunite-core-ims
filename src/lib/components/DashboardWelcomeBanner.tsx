import { CalendarDays } from "lucide-react";
import React, { useEffect, useState } from "react";
import { useIMS } from "../ims-context";
import { supabase } from "@/integrations/supabase/client";
import { displayNameFromEmail } from "../display-name";

export interface DashboardWelcomeBannerProps {
  department: string;
  subtitle?: string;
  icon?: React.ComponentType<{ className?: string }>;
  actions?: React.ReactNode;
}

export function DashboardWelcomeBanner({
  department,
  subtitle,
  icon: Icon,
  actions,
}: DashboardWelcomeBannerProps) {
  const { currentUser } = useIMS();
  const [userName, setUserName] = useState<string>(() => {
    if (
      currentUser?.name &&
      currentUser.name.trim() !== "" &&
      currentUser.name !== "Staff Member" &&
      currentUser.name !== "Administrator"
    ) {
      return currentUser.name;
    }
    return currentUser?.email ? displayNameFromEmail(currentUser.email) : "Team Member";
  });

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data: authData } = await supabase.auth.getUser();
        const email = authData.user?.email;
        if (!active) return;
        if (
          currentUser?.name &&
          currentUser.name.trim() !== "" &&
          currentUser.name !== "Staff Member" &&
          currentUser.name !== "Administrator"
        ) {
          setUserName(currentUser.name);
          return;
        }
        if (email) {
          const derived = displayNameFromEmail(email);
          setUserName(derived);
        }
      } catch {
        // fallback to default
      }
    })();
    return () => {
      active = false;
    };
  }, [currentUser?.name, currentUser?.email]);

  return (
    <div className="emis-welcome flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 space-y-1">
        <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
          {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
          <span>{department}</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight break-words">
          Welcome, {userName}
        </h1>
        {subtitle && (
          <p className="text-sm sm:text-base text-muted-foreground mt-0.5 max-w-3xl">{subtitle}</p>
        )}
      </div>
      {!actions && (
        <time className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold">
          <CalendarDays className="size-4" aria-hidden="true" />
          {new Intl.DateTimeFormat("en-GB", {
            dateStyle: "full",
            timeZone: "Africa/Blantyre",
          }).format(new Date())}
        </time>
      )}
      {actions && <div className="flex items-center gap-2 flex-wrap shrink-0">{actions}</div>}
    </div>
  );
}
