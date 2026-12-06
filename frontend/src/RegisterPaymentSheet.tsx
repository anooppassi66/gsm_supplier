import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Modal, Pressable, Share, StyleSheet, View } from "react-native";
import * as WebBrowser from "expo-web-browser";
import Ionicons from "@react-native-vector-icons/ionicons";
import { AppText as Text } from "./AppText";
import { colors, radius, spacing } from "./theme";
import { api } from "./api";
import { resumeAppLockRelock, suspendAppLockRelock } from "./AppLock";

type Link = { orderId: string; url: string; amount: number; planName: string };

/**
 * Paid plan checkout. Opens Razorpay (UPI / cards / net banking), then
 * polls the server, which re-verifies the payment with Razorpay before
 * activating. `onPaid` fires only after that server confirmation. Retry
 * creates a fresh checkout.
 *
 * Two uses:
 *  - Registration (signed out): the new Admin proves ownership with
 *    `phone` + `pin` → `/billing/register-link`.
 *  - Super Admin → Add User → "Razorpay" / Pending Approvals → "Collect
 *    payment": pass `createLink` (→ `/billing/admin-link`) and `payerName`.
 *    Wording switches to "collect from the customer" and a Share button
 *    lets the Super Admin send the link (WhatsApp etc.).
 */
export function RegisterPaymentSheet({
  visible,
  phone,
  pin,
  createLink,
  payerName,
  onPaid,
  onClose,
}: {
  visible: boolean;
  phone?: string;
  pin?: string;
  createLink?: () => Promise<Link>;
  /** Super Admin collecting for this Admin (switches the wording). */
  payerName?: string;
  onPaid: (orderId: string) => void;
  onClose: () => void;
}) {
  const [link, setLink] = useState<Link | null>(null);
  const [state, setState] = useState<"starting" | "waiting" | "failed" | "paid">("starting");
  const [err, setErr] = useState("");
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  // Latest callbacks without re-running the start effect on re-render.
  const paidRef = useRef(onPaid);
  paidRef.current = onPaid;
  const createRef = useRef(createLink);
  createRef.current = createLink;
  const startedRef = useRef(false);
  const forAdmin = !!payerName;

  // Opening the Razorpay page / the share sheet sends the app to the
  // background; with App Lock ON that would slam the PIN keypad on return
  // mid-payment. Suspend re-locking while this sheet is open (same as the
  // map / camera pickers). No effect when signed out (Registration).
  useEffect(() => {
    if (!visible) return;
    suspendAppLockRelock();
    return () => resumeAppLockRelock();
  }, [visible]);

  const stopPoll = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };

  const check = useCallback(async (orderId: string) => {
    try {
      const r = await api.get<{ status: string }>(`/billing/register-status/${orderId}`);
      if (r.status === "activated") {
        stopPoll();
        setState((s) => {
          if (s !== "paid") paidRef.current(orderId);
          return "paid";
        });
      } else if (r.status === "cancelled" || r.status === "expired") {
        stopPoll();
        setState("failed");
        setErr("Payment was not completed.");
      }
    } catch {
      /* network blip — keep polling */
    }
  }, []);

  const start = useCallback(async () => {
    stopPoll();
    setErr("");
    setState("starting");
    try {
      const make = createRef.current;
      const l = make
        ? await make()
        : await api.post<Link>("/billing/register-link", { phone, pin });
      setLink(l);
      setState("waiting");
      timer.current = setInterval(() => check(l.orderId), 4000);
      await WebBrowser.openBrowserAsync(l.url);
      // Browser closed (or returned) — check straight away.
      check(l.orderId);
    } catch (e: any) {
      setState("failed");
      setErr(e?.message || "Could not start the payment.");
    }
  }, [phone, pin, check]);

  useEffect(() => {
    // Start exactly once per opening (no duplicate checkouts).
    if (visible && !startedRef.current) {
      startedRef.current = true;
      start();
    }
    if (!visible) {
      startedRef.current = false;
      stopPoll();
      setLink(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  useEffect(() => stopPoll, []);

  const close = () => {
    stopPoll();
    onClose();
  };

  const share = () => {
    if (!link) return;
    const amt = `₹${Math.round(link.amount).toLocaleString("en-IN")}`;
    Share.share({
      message:
        `Hi ${payerName}, please complete your LoadMaster subscription payment ` +
        `(${link.planName} · ${amt}) using this secure Razorpay link: ${link.url}\n` +
        `Your account activates as soon as the payment is confirmed.`,
    }).catch(() => {});
  };

  const subText =
    state === "failed"
      ? forAdmin
        ? `${err} The account stays Pending. Try again, or collect it later from Pending Approvals.`
        : `${err} Your plan is not active yet. You can try again.`
      : state === "starting"
        ? "Opening secure Razorpay checkout…"
        : forAdmin
          ? `Pay with UPI, card or net banking on the Razorpay page — on this phone, or share the link with ${payerName}. The account activates automatically once the payment is confirmed.`
          : "Pay with UPI, card or net banking in the Razorpay page. Your plan activates automatically once the payment is confirmed.";

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <View style={styles.backdrop}>
        <View style={styles.card} testID="ra-pay-sheet">
          <Ionicons
            name={state === "failed" ? "close-circle-outline" : "card-outline"}
            size={40}
            color={state === "failed" ? colors.error : colors.brandPrimary}
          />
          <Text style={styles.title}>
            {state === "failed"
              ? "Payment Not Completed"
              : forAdmin
                ? "Collect Payment"
                : "Complete Your Payment"}
          </Text>
          {forAdmin ? (
            <Text style={styles.payer} numberOfLines={1} testID="ra-pay-payer">
              for {payerName}
            </Text>
          ) : null}
          {link ? (
            <Text style={styles.plan} testID="ra-pay-plan">
              {link.planName} · ₹{Math.round(link.amount).toLocaleString("en-IN")}
            </Text>
          ) : null}
          <Text style={styles.sub}>{subText}</Text>
          {state === "waiting" ? (
            <View style={styles.row}>
              <ActivityIndicator color={colors.brandPrimary} />
              <Text style={styles.wait}>Waiting for payment confirmation…</Text>
            </View>
          ) : null}
          {state === "waiting" && link ? (
            <Pressable
              testID="ra-pay-reopen"
              onPress={() => WebBrowser.openBrowserAsync(link.url).then(() => check(link.orderId))}
              style={({ pressed }) => [styles.outline, pressed && { opacity: 0.85 }]}
            >
              <Text style={styles.outlineText}>Open Payment Page Again</Text>
            </Pressable>
          ) : null}
          {forAdmin && state === "waiting" && link ? (
            <Pressable
              testID="ra-pay-share"
              onPress={share}
              style={({ pressed }) => [styles.outline, styles.outlineRow, pressed && { opacity: 0.85 }]}
            >
              <Ionicons name="share-social-outline" size={17} color={colors.onSurface} />
              <Text style={styles.outlineText}>Share Payment Link</Text>
            </Pressable>
          ) : null}
          {state === "failed" || state === "waiting" ? (
            <Pressable
              testID="ra-pay-retry"
              onPress={start}
              style={({ pressed }) => [styles.primary, pressed && { opacity: 0.9 }]}
            >
              <Ionicons name="refresh" size={18} color="#FFFFFF" />
              <Text style={styles.primaryText}>Retry Payment</Text>
            </Pressable>
          ) : null}
          <Pressable testID="ra-pay-close" onPress={close} hitSlop={8} style={{ marginTop: spacing.md }}>
            <Text style={styles.link}>{forAdmin ? "Collect later" : "Pay later"}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(15,23,42,0.55)", justifyContent: "center", padding: spacing.lg },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, alignItems: "center" },
  title: { fontSize: 18, fontWeight: "900", color: colors.onSurface, marginTop: spacing.sm },
  payer: { fontSize: 13, fontWeight: "700", color: colors.onSurfaceSecondary, marginTop: 2 },
  plan: { fontSize: 15, fontWeight: "800", color: colors.brandPrimary, marginTop: 4 },
  sub: { fontSize: 13, color: colors.onSurfaceSecondary, textAlign: "center", marginTop: spacing.sm, lineHeight: 19 },
  row: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: spacing.md },
  wait: { fontSize: 13, color: colors.muted, fontWeight: "600" },
  primary: {
    marginTop: spacing.md, minHeight: 40, alignSelf: "stretch", borderRadius: radius.md,
    backgroundColor: colors.brandPrimary, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center",
  },
  primaryText: { color: "#FFFFFF", fontWeight: "800", fontSize: 15 },
  outline: {
    marginTop: spacing.md, minHeight: 44, alignSelf: "stretch", borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center",
  },
  outlineRow: { flexDirection: "row", gap: 8 },
  outlineText: { color: colors.onSurface, fontWeight: "700" },
  link: { color: colors.muted, fontWeight: "700" },
});
