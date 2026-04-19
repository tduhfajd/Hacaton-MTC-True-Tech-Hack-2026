/**
 * CollabPresence — lightweight C2-lite presence extension.
 *
 * Exposes the live Hocuspocus `provider` and local `user` on
 * `editor.storage.collabPresence` so NodeViews (notably {@link EmbeddedTableView})
 * can read/write Y.js awareness fields for cell-level presence without
 * reaching into React context or global state.
 *
 * This extension doesn't add schema or commands — it's pure glue.
 */
import { Extension } from "@tiptap/core";
import type { HocuspocusProvider } from "@hocuspocus/provider";
import type { CollabUser } from "../../../lib/collabIdentity";

export type CollabPresenceOptions = {
  provider: HocuspocusProvider | null;
  user: CollabUser | null;
};

export type CollabPresenceStorage = {
  provider: HocuspocusProvider | null;
  user: CollabUser | null;
};

export const CollabPresence = Extension.create<
  CollabPresenceOptions,
  CollabPresenceStorage
>({
  name: "collabPresence",

  addOptions() {
    return {
      provider: null,
      user: null,
    };
  },

  addStorage() {
    return {
      provider: null,
      user: null,
    };
  },

  onCreate() {
    this.storage.provider = this.options.provider;
    this.storage.user = this.options.user;
  },

  onDestroy() {
    // Best-effort: clear our cell focus so peers don't see a stale highlight
    // if this editor is torn down (route change, unmount).
    try {
      this.storage.provider?.awareness?.setLocalStateField("cellFocus", null);
    } catch {
      /* provider already destroyed */
    }
  },
});
