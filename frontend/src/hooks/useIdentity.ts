import { useEffect, useState } from "react";
import {
  type CollabUser,
  getCollabUser,
  subscribeIdentity,
} from "../lib/collabIdentity";

/**
 * React hook that reads the current WikiLive identity and re-renders
 * whenever it changes (this tab or another tab sharing localStorage).
 *
 * Identity is lazily created on first read — there is no initialisation
 * ceremony anywhere else in the app.
 */
export function useIdentity(): CollabUser {
  const [user, setUser] = useState<CollabUser>(() => getCollabUser());
  useEffect(() => subscribeIdentity(setUser), []);
  return user;
}
