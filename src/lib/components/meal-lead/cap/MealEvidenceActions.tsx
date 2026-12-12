import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getMealEvidenceLinkFn } from "../../../meal-evidence.functions";

interface Evidence {
  name: string;
  questionId?: string;
  storagePath?: string;
  url?: string;
}

export function MealEvidenceActions({
  responseId,
  evidence,
}: {
  responseId: string;
  evidence: Evidence[];
}) {
  const getLink = useServerFn(getMealEvidenceLinkFn);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!evidence.length)
    return <span className="text-xs text-muted-foreground">No attachments.</span>;

  return (
    <div className="flex flex-col gap-1 text-xs">
      {evidence.map((item, index) => {
        const id = item.questionId ?? String(index);
        return (
          <div key={id} className="flex items-center gap-2 flex-wrap">
            <span>{item.name}</span>
            {item.questionId && item.storagePath && (
              <button
                type="button"
                className="text-primary underline"
                disabled={busy === id}
                onClick={async () => {
                  setBusy(id);
                  setError(null);
                  try {
                    const result = await getLink({
                      data: { responseId, questionId: item.questionId! },
                    });
                    if (result.ok && "signedUrl" in result && result.signedUrl) {
                      setLinks((prev) => ({ ...prev, [id]: result.signedUrl }));
                    } else {
                      setError(
                        "error" in result ? String(result.error) : "Evidence could not be opened.",
                      );
                    }
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Evidence access failed.");
                  } finally {
                    setBusy(null);
                  }
                }}
              >
                {busy === id ? "Checking..." : "Get secure link"}
              </button>
            )}
            {links[id] && (
              <a
                href={links[id]}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline"
              >
                Open evidence
              </a>
            )}
          </div>
        );
      })}
      {error && <p className="text-destructive">{error}</p>}
    </div>
  );
}
