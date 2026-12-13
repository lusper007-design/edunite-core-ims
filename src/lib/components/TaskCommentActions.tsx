import type { Json } from "@/integrations/supabase/types";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useIMS } from "../ims-context";
import type { TaskComment } from "./vlc-lead/types";

export async function taskComment(
  taskId: string,
  action: "post" | "delete" | "undo",
  payload: object,
) {
  const { data, error } = await supabase.rpc("emis_task_comment", {
    p_task: taskId,
    p_action: action,
    p_data: payload as Json,
  });
  if (error) throw error;
  return data as unknown as { comments: TaskComment[]; item: TaskComment; receipt: string | null };
}

export function DeleteComment({
  taskId,
  comment,
  onChanged,
}: {
  taskId: string;
  comment: TaskComment;
  onChanged: (comments: TaskComment[]) => void;
}) {
  const { currentUser } = useIMS();
  const [busy, setBusy] = useState(false);
  if (
    !comment.id ||
    !comment.authorStaffId ||
    comment.authorStaffId !== currentUser.employeeId ||
    comment.kind === "review"
  )
    return null;
  async function remove() {
    setBusy(true);
    try {
      const { comments, item, receipt } = await taskComment(taskId, "delete", { id: comment.id });
      onChanged(comments);
      toast.success("Comment deleted", {
        duration: 8000,
        action: {
          label: "Undo",
          onClick: async () => {
            try {
              const restored = await taskComment(taskId, "undo", { item, receipt });
              onChanged(restored.comments);
            } catch {
              toast.error("Could not restore this comment.");
            }
          },
        },
      });
    } catch {
      toast.error("Could not delete this comment. Refresh and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <button
      type="button"
      disabled={busy}
      aria-label="Delete comment"
      title="Delete comment"
      onClick={remove}
      className="grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
    >
      <Trash2 className="size-4" />
    </button>
  );
}
