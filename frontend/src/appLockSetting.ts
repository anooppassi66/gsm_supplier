import AsyncStorage from "@react-native-async-storage/async-storage";
import { apiGetMeSilent, apiSetMyAppLock } from "./api";
import { storage } from "./utils/storage";

/**
 * App Lock asks for the user's 4-digit PIN whenever the app is opened
 * (cold start or return from the background).
 *
 * Default: ON (client request, Nov 2026). Every user has App Lock from
 * their first sign-in — sign-in itself unlocks that session, and the PIN
 * is asked from the next time the app opens. Turning it OFF in
 * Settings → My Profile is kept and never switched back on
 * automatically; only the user can turn it on again.
 *
 * Saved on the SERVER (user.appLockEnabled / appLockUpdatedAt, set via
 * PATCH /api/me/app-lock) so the choice follows the user to every phone.
 * Each phone also keeps its own copy in SecureStore — not AsyncStorage,
 * whose Android database is capped at 6 MB and fails silently when full —
 * so the right choice applies offline and the instant the app opens:
 *   1. A change made on this phone that hasn't reached the server yet
 *      wins (it's sent as soon as the phone is online and signed in).
 *   2. Otherwise the newest of the server value and this phone's copy.
 *   3. Never changed anywhere → ON.
 */
type Choice = { on: boolean; at: string | null; pending: boolean };
/** The fields of a User this module needs (from the cached user record). */
export type AppLockUser = {
  id: string;
  appLockEnabled?: boolean | null;
  appLockUpdatedAt?: string | null;
};

const secureKey = (userId: string) =>
  // SecureStore keys allow only [A-Za-z0-9._-].
  `gsm_app_lock.${userId.replace(/[^A-Za-z0-9._-]/g, "_")}`;

// Older app versions (before Oct 2026, also default ON) recorded users who
// turned App Lock OFF under this AsyncStorage key. Honoured (and sent to
// the server) so that choice survives the update.
const LEGACY_DISABLED_KEY = "gsm:app_lock_disabled_users";

/** Lightweight event bus so the AppLockGate can re-evaluate the
 *  preference the instant the Profile toggle flips — no reload needed. */
type ChangeListener = (userId: string, enabled: boolean) => void;
const _listeners = new Set<ChangeListener>();

export function subscribeAppLockChange(fn: ChangeListener): () => void {
  _listeners.add(fn);
  return () => {
    _listeners.delete(fn);
  };
}

function _emit(userId: string, enabled: boolean): void {
  _listeners.forEach((fn) => {
    try {
      fn(userId, enabled);
    } catch {
      /* subscriber errors must not break the writer */
    }
  });
}

const _ms = (iso: string | null | undefined) => {
  const t = Date.parse(iso || "");
  return Number.isNaN(t) ? 0 : t;
};

async function _readLocal(userId: string): Promise<Choice | null> {
  const v = await storage.secureGet<string | boolean | null>(secureKey(userId), null);
  // Plain true/false = saved by an earlier build that kept the choice on
  // the phone only — an explicit choice the server hasn't seen yet.
  if (typeof v === "boolean") return { on: v, at: null, pending: true };
  if (typeof v !== "string") return null;
  try {
    const o = JSON.parse(v);
    if (typeof o?.on !== "boolean") return null;
    return { on: o.on, at: typeof o.at === "string" ? o.at : null, pending: !!o.pending };
  } catch {
    return null;
  }
}

function _writeLocal(userId: string, c: Choice): Promise<boolean> {
  return storage.secureSet(secureKey(userId), JSON.stringify(c));
}

function _serverChoice(u: AppLockUser): Choice | null {
  return typeof u.appLockEnabled === "boolean"
    ? { on: u.appLockEnabled, at: u.appLockUpdatedAt ?? null, pending: false }
    : null;
}

async function _legacyDisabled(userId: string): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(LEGACY_DISABLED_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) && arr.includes(userId);
  } catch {
    return false;
  }
}

const _pushing = new Set<string>();
/** Send this phone's unsent change to the server. Must only be called
 *  while `userId` is the signed-in account (the server also checks).
 *  Offline / not signed in on the server yet → stays pending and is
 *  retried on the next app open. */
async function _push(userId: string): Promise<void> {
  if (_pushing.has(userId)) return;
  _pushing.add(userId);
  try {
    // Loop: if the user flips the switch again while a send is in flight,
    // send the newer value too (max 3 rounds; the rest waits for next open).
    for (let i = 0; i < 3; i++) {
      const c = await _readLocal(userId);
      if (!c?.pending) return;
      const r = await apiSetMyAppLock(userId, c.on);
      const now = await _readLocal(userId);
      if (now && now.pending && now.on === c.on && now.at === c.at) {
        await _writeLocal(userId, { on: r.appLockEnabled, at: r.appLockUpdatedAt, pending: false });
        return;
      }
    }
  } catch {
    /* retried later */
  } finally {
    _pushing.delete(userId);
  }
}

/** Should the PIN be asked for this (signed-in) user? Uses only data on
 *  the phone, so it's instant and works offline. */
export async function isAppLockEnabled(user: AppLockUser | null | undefined): Promise<boolean> {
  if (!user?.id) return false;
  const local = await _readLocal(user.id);
  if (local?.pending) {
    void _push(user.id);
    return local.on;
  }
  const server = _serverChoice(user);
  if (server && (!local || _ms(server.at) >= _ms(local.at))) return server.on;
  if (local) return local.on;
  if (await _legacyDisabled(user.id)) {
    const c: Choice = { on: false, at: new Date().toISOString(), pending: true };
    await _writeLocal(user.id, c);
    void _push(user.id);
    return false;
  }
  return true; // never changed anywhere → ON
}

const _refreshed = new Set<string>();
/** Once per app session: fetch the account's current value so a change
 *  made on another phone is saved here (it applies from the next app
 *  open), and send any change of ours the server hasn't got yet. */
export async function refreshAppLockFromServer(userId: string): Promise<void> {
  if (!userId || _refreshed.has(userId)) return;
  _refreshed.add(userId);
  try {
    const me = await apiGetMeSilent();
    if (me?.id !== userId) return;
    const local = await _readLocal(userId);
    if (local?.pending) return void _push(userId);
    const server = _serverChoice(me);
    if (server && (!local || _ms(server.at) > _ms(local.at))) {
      await _writeLocal(userId, server);
    }
  } catch {
    _refreshed.delete(userId); // offline — try again next time
  }
}

export async function setAppLockEnabled(userId: string, enabled: boolean): Promise<void> {
  if (!userId) return;
  const c: Choice = { on: enabled, at: new Date().toISOString(), pending: true };
  if (!(await _writeLocal(userId, c))) {
    throw new Error(
      "Couldn't save the App Lock setting on this phone. Please try again.",
    );
  }
  // Notify the AppLockGate synchronously so the current session
  // becomes locked/unlocked without waiting for a reload.
  _emit(userId, enabled);
  void _push(userId); // saved on the server in the background
}
