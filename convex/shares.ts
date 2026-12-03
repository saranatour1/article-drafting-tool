import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { mutation, query } from "./_generated/server";

// A share is a secret link to one draft. Whoever has it can read the draft,
// without an account, until the writer stops sharing or deletes the draft.

const shareOf = (ctx: QueryCtx, userId: Id<"users">, clientId: string) =>
  ctx.db
    .query("shares")
    .withIndex("by_user_draft", (q) => q.eq("userId", userId).eq("draftClientId", clientId))
    .unique();

async function signedIn(ctx: MutationCtx) {
  const userId = await getAuthUserId(ctx);
  if (userId === null) throw new Error("Not signed in");
  return userId;
}

/** The link token for one of your drafts; null while it isn't shared. */
export const forDraft = query({
  args: { clientId: v.string() },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, { clientId }) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return null;
    return (await shareOf(ctx, userId, clientId))?.token ?? null;
  },
});

/**
 * Turns the link on and returns its token; sharing again keeps the same link.
 * The draft need not have reached the server yet (it may still be in the
 * offline outbox): the link shows it as soon as it arrives.
 */
export const create = mutation({
  args: { clientId: v.string() },
  returns: v.string(),
  handler: async (ctx, { clientId }) => {
    const userId = await signedIn(ctx);
    if (clientId.length > 64) throw new Error("Invalid draft");
    const existing = await shareOf(ctx, userId, clientId);
    if (existing) return existing.token;
    const token = crypto.randomUUID().replace(/-/g, ""); // 122 random bits
    await ctx.db.insert("shares", { userId, draftClientId: clientId, token });
    return token;
  },
});

/** Stops sharing: the link stops working at once. */
export const remove = mutation({
  args: { clientId: v.string() },
  returns: v.null(),
  handler: async (ctx, { clientId }) => {
    const share = await shareOf(ctx, await signedIn(ctx), clientId);
    if (share) await ctx.db.delete("shares", share._id);
    return null;
  },
});

/** Deletes a draft's link along with the draft. */
export async function deleteShare(ctx: MutationCtx, userId: Id<"users">, clientId: string) {
  const share = await shareOf(ctx, userId, clientId);
  if (share) await ctx.db.delete("shares", share._id);
}

/**
 * What a teammate with the link sees, live. Labels stay private, and the
 * author is the display name or GitHub login, never a password sign-in name.
 */
export const read = query({
  args: { token: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      title: v.string(),
      markdown: v.string(),
      tags: v.array(v.string()),
      author: v.union(v.string(), v.null()),
      avatarUrl: v.union(v.string(), v.null()),
      updatedAt: v.number(),
    }),
  ),
  handler: async (ctx, { token }) => {
    const share = await ctx.db
      .query("shares")
      .withIndex("by_token", (q) => q.eq("token", token))
      .unique();
    if (share === null) return null;
    const draft = await ctx.db
      .query("drafts")
      .withIndex("by_user_client", (q) => q.eq("userId", share.userId).eq("clientId", share.draftClientId))
      .unique();
    if (draft === null) return null;
    const user = await ctx.db.get("users", share.userId);
    return {
      title: draft.title,
      markdown: draft.markdown,
      tags: draft.tags ?? [],
      author: user?.displayName ?? user?.name ?? null,
      avatarUrl: user?.avatarUrl ?? null,
      updatedAt: draft.updatedAt,
    };
  },
});
