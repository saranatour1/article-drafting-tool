import { createFileRoute } from "@tanstack/react-router";
import { ConvexHttpClient } from "convex/browser";
import { ConvexProvider, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Eye } from "lucide-react";
import { useMemo } from "react";
import { convex, convexUrl } from "@/lib/convex";
import { PLAIN, renderForPlatform } from "@/lib/platforms";
import { ago, excerpt, initials } from "@/lib/text";
import { api } from "../../convex/_generated/api";

type Shared = FunctionReturnType<typeof api.shares.read>;

/** A draft shared by link: read-only, no account needed, live as the writer saves. */
export const Route = createFileRoute("/s/$token")({
  loader: ({ params }) => new ConvexHttpClient(convexUrl).query(api.shares.read, { token: params.token }),
  head: ({ loaderData }) => {
    const title = loaderData ? loaderData.title || "Untitled" : "Shared draft";
    const description = loaderData ? excerpt(loaderData.markdown, 160) : "This link isn't shared anymore.";
    return {
      meta: [
        { title: `${title} · Article drafts` },
        // The link is for the people it was sent to: keep it out of search results.
        { name: "robots", content: "noindex, nofollow" },
        // What Slack or Teams show when the link is pasted into a chat.
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
      ],
    };
  },
  component: SharedPage,
});

function SharedPage() {
  const initial = Route.useLoaderData();
  const { token } = Route.useParams();
  return (
    <ConvexProvider client={convex}>
      <SharedDraft token={token} initial={initial} />
    </ConvexProvider>
  );
}

function SharedDraft({ token, initial }: { token: string; initial: Shared }) {
  const live = useQuery(api.shares.read, { token });
  const draft = live === undefined ? initial : live; // the server's copy until the live one arrives
  const html = useMemo(() => draft && renderForPlatform(PLAIN, draft.title, draft.markdown).html, [draft]);

  return (
    <div className="flex min-h-screen flex-col bg-ground p-2">
      <div className="flex flex-1 flex-col rounded-[18px] border bg-card shadow-xs">
        <header className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-5 py-4">
          <a href="/" className="flex items-center gap-2.5 text-[15px] font-semibold tracking-tight">
            <img src="/logo.svg" alt="" className="size-7" />
            Article drafts
          </a>
          {draft && (
            <span className="inline-flex h-7 items-center gap-1.5 rounded-full border bg-muted/40 px-2.5 text-xs font-medium text-muted-foreground">
              <Eye className="size-3.5" /> Shared draft · read only
            </span>
          )}
        </header>

        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-3 pb-12 sm:px-5">
          {draft ? (
            <div className="preview-page preview-plain">
              <article className="preview">
                <header>
                  <div className="preview-byline">
                    {draft.avatarUrl ? (
                      <img src={draft.avatarUrl} alt="" className="preview-avatar object-cover" />
                    ) : (
                      draft.author && (
                        <span className="preview-avatar" aria-hidden="true">
                          {initials(draft.author)}
                        </span>
                      )
                    )}
                    {draft.author && <span className="preview-author">{draft.author}</span>}
                    {/* "5 minutes ago" can differ between server and browser clocks */}
                    <span suppressHydrationWarning>Updated {ago(draft.updatedAt)}</span>
                  </div>
                  <h1 className="preview-title">{draft.title || "Untitled"}</h1>
                  {draft.tags.length > 0 && (
                    <div className="preview-tags">
                      {draft.tags.map((tag) => (
                        <span key={tag} className="preview-tag">
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </header>
                {/* biome-ignore lint/security/noDangerouslySetInnerHtml: rendered by platforms.ts, which escapes raw HTML and unsafe links */}
                <div className="preview-body" dangerouslySetInnerHTML={{ __html: html ?? "" }} />
              </article>
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-24 text-center">
              <h1 className="text-2xl font-semibold tracking-tight">This link isn't shared anymore</h1>
              <p className="max-w-sm text-sm text-muted-foreground">
                The writer stopped sharing this draft or deleted it. Ask them for a new link.
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
