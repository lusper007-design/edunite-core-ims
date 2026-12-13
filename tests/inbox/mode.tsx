import { EmisChatWidget } from "@/lib/components/emis-chat/EmisChatWidget";
import { createRoot } from "react-dom/client";
import { IMSAppShell } from "@/lib/components/AppShell";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "sonner";
import { identities } from "./identities.mjs";
import { person } from "./services";
createRoot(document.getElementById("root")!).render(
  <TooltipProvider>
    <div className="flex flex-wrap items-center justify-center gap-3 bg-slate-900 p-2 text-sm text-white">
      <strong>Local test · synthetic data</strong>
      <select
        aria-label="Test identity"
        className="max-w-full rounded bg-white p-2 text-slate-900"
        value={person}
        onChange={(e) => location.assign("/?person=" + e.target.value)}
      >
        {Object.entries(identities).map(([id, [, title]]) => (
          <option value={id} key={id}>
            {title} · {id}
          </option>
        ))}
      </select>
    </div>
    <IMSAppShell />
    {new URLSearchParams(location.search).has("mobileQA") && <EmisChatWidget />}
    <Toaster position="top-right" richColors />
  </TooltipProvider>,
);
