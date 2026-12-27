"use client";

import { useState } from "react";
import { Copy, Square, Trash2 } from "lucide-react";
import { ConfirmDialog } from "../ui/confirm-dialog";
import { useToast } from "../ui/toast";

type CampaignActionsProps = {
  campaign: { id: string; name: string; status: string };
  /** Called after any change so the parent can reload. */
  onChanged: () => void | Promise<void>;
  onDeleted?: () => void;
};

type Dialog = "stop" | "delete" | null;

/** Every lifecycle control for one campaign. Shared by the list and the detail page. */
export function CampaignActions({ campaign, onChanged, onDeleted }: CampaignActionsProps) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const { id, name, status } = campaign;

  async function run(path: string, init: RequestInit, successMessage: string, after = onChanged) {
    setBusy(true);
    try {
      const res = await fetch(`/api/campaigns/${id}${path}`, init);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const details = Array.isArray(data.details) ? `: ${data.details.join(", ")}` : "";
        throw new Error((data.error ?? "That didn't go through. Try again.") + details);
      }
      toast.success(successMessage);
      setDialog(null);
      await after();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "That didn't go through. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const post = (path: string, message: string) => run(path, { method: "POST" }, message);

  return (
    <div className="flex items-center justify-end gap-1">
      {(status === "draft" || status === "queued") && (
        <button
          type="button"
          disabled={busy}
          onClick={() => post("/start", status === "queued" ? "Campaign started." : "Campaign started or scheduled.")}
          className="btn-primary btn-sm"
        >
          {status === "queued" ? "Start now" : "Start"}
        </button>
      )}
      {status === "queued" && (
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            run(
              "",
              {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status: "draft" }),
              },
              "Schedule cancelled.",
            )
          }
          className="btn-secondary btn-sm"
        >
          Cancel schedule
        </button>
      )}
      {status === "running" && (
        <button type="button" disabled={busy} onClick={() => post("/pause", "Campaign paused.")} className="btn-secondary btn-sm">
          Pause
        </button>
      )}
      {status === "paused" && (
        <button type="button" disabled={busy} onClick={() => post("/resume", "Campaign resumed.")} className="btn-primary btn-sm">
          Resume
        </button>
      )}
      {(status === "running" || status === "paused") && (
        <button
          type="button"
          disabled={busy}
          onClick={() => setDialog("stop")}
          aria-label={`Stop ${name}`}
          title="Stop"
          className="btn-icon"
        >
          <Square size={15} />
        </button>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={() => post("/duplicate", "Campaign duplicated.")}
        aria-label={`Duplicate ${name}`}
        title="Duplicate"
        className="btn-icon"
      >
        <Copy size={15} />
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => setDialog("delete")}
        aria-label={`Delete ${name}`}
        title="Delete"
        className="btn-icon hover:text-bad"
      >
        <Trash2 size={15} />
      </button>

      <ConfirmDialog
        open={dialog === "stop"}
        title="Stop this campaign for good?"
        message={`Messages still waiting in "${name}" will be cancelled. A stopped campaign can't be resumed, only duplicated.`}
        confirmLabel="Stop campaign"
        danger
        loading={busy}
        onConfirm={() => post("/stop", "Campaign stopped.")}
        onCancel={() => setDialog(null)}
      />
      <ConfirmDialog
        open={dialog === "delete"}
        title="Delete this campaign?"
        message={`"${name}" and all of its leads and message history will be permanently deleted.`}
        confirmLabel="Delete campaign"
        danger
        loading={busy}
        onConfirm={() => run("", { method: "DELETE" }, "Campaign deleted.", onDeleted ?? onChanged)}
        onCancel={() => setDialog(null)}
      />
    </div>
  );
}
