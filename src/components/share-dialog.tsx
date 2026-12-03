import { track } from "@databuddy/sdk";
import { useMutation } from "convex/react";
import { Check, Copy, ExternalLink, Link2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import { api } from "../../convex/_generated/api";

const shareUrl = (token: string) => `${window.location.origin}/s/${token}`;

/** A read-only link to the draft for teammates: anyone with it can read the latest saved text, no account needed. */
export function ShareDialog({
  open,
  onOpenChange,
  clientId,
  token,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clientId: string;
  /** The current link's token; null while the draft isn't shared, undefined while loading. */
  token: string | null | undefined;
}) {
  const create = useMutation(api.shares.create);
  const remove = useMutation(api.shares.remove);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch {
      setError("That didn't work. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function copy(url: string) {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const url = token ? shareUrl(token) : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Share with your team</DialogTitle>
          <DialogDescription>
            Anyone with the link can read this draft, without an account. They see your latest saved text as you write.
            Your labels stay private, and they can't edit.
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          {url ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={url}
                  aria-label="Share link"
                  onFocus={(e) => e.target.select()}
                  className="h-9 min-w-0 flex-1 rounded-lg border bg-muted/40 px-3 font-mono text-xs text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                />
                <Button onClick={() => copy(url)}>
                  {copied ? <Check /> : <Copy />}
                  {copied ? "Copied" : "Copy link"}
                </Button>
              </div>
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 self-start text-xs text-muted-foreground hover:text-foreground hover:underline"
              >
                <ExternalLink className="size-3.5" /> Open the shared page
              </a>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed p-3.5">
              <span className="grid size-9 place-items-center rounded-lg bg-muted">
                <Link2 className="size-4" />
              </span>
              <span className="min-w-40 flex-1 text-sm text-muted-foreground">Not shared yet. Only you can see it.</span>
              <Button
                disabled={busy || token === undefined}
                onClick={() =>
                  run(async () => {
                    const made = await create({ clientId });
                    track("draft_shared");
                    await copy(shareUrl(made)).catch(() => {}); // the link shows either way
                  })
                }
              >
                <Link2 /> {busy ? "Creating link…" : "Create link"}
              </Button>
            </div>
          )}
          {error && (
            <p role="alert" className="mt-2 text-sm text-destructive-foreground">
              {error}
            </p>
          )}
        </DialogPanel>
        <DialogFooter className="items-center sm:justify-between">
          {url ? (
            <Button variant="destructive-outline" disabled={busy} onClick={() => run(() => remove({ clientId }))}>
              Stop sharing
            </Button>
          ) : (
            <span />
          )}
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
