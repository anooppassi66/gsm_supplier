import { Pressable, StyleSheet, View } from "react-native";
import Ionicons from "@react-native-vector-icons/ionicons";
import { AppText as Text, AppTextInput as TextInput } from "./AppText";
import { colors, radius, spacing } from "./theme";

/** "online" = collect now with Razorpay (Super Admin → Add User only). */
export type PayStatus = "paid" | "pending" | "free" | "online";
export type PayInput = { status: PayStatus; amount: string; date: string; mode: string; ref: string };

const MODES = ["Cash", "UPI", "Bank Transfer", "Cheque"];

const todayDmy = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
};

export const newPayInput = (): PayInput => ({ status: "paid", amount: "", date: todayDmy(), mode: "Cash", ref: "" });

/** DD/MM/YYYY → YYYY-MM-DD, or null when invalid. */
export function dmyToIso(s: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s.trim());
  if (!m) return null;
  const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  if (d.getDate() !== Number(m[1]) || d.getMonth() !== Number(m[2]) - 1) return null;
  return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

/** Validate + map to the API body. Returns an error string when invalid. */
export function payToApi(p: PayInput, price: number | null | undefined) {
  const free = (price ?? 1) === 0 || p.status === "free";
  if (free) return { body: { paymentStatus: "free" } };
  if (p.status === "pending") return { body: { paymentStatus: "pending" } };
  // Razorpay: nothing to record now — the server activates the plan once
  // Razorpay confirms the payment.
  if (p.status === "online") return { online: true as const };
  const amt = p.amount.trim() ? Number(p.amount) : Number(price || 0);
  if (!(amt > 0)) return { error: "Enter the amount received" };
  const iso = dmyToIso(p.date);
  if (!iso) return { error: "Enter payment date as DD/MM/YYYY" };
  return {
    body: {
      paymentStatus: "paid",
      paymentAmount: amt,
      paymentDate: iso,
      paymentMode: p.mode,
      paymentRef: p.ref.trim() || undefined,
    },
  };
}

type Props = {
  value: PayInput;
  onChange: (v: PayInput) => void;
  /** Plan price; 0 locks the status to Free. null = plan not picked yet. */
  price: number | null | undefined;
  testIDPrefix?: string;
  /** Mark-as-paid sheet: only the paid details, no status choice. */
  paidOnly?: boolean;
  /** Offer "Razorpay" (pay online now). Only when Razorpay is set up. */
  allowOnline?: boolean;
};

export function PaymentFields({ value, onChange, price, testIDPrefix = "pay", paidOnly, allowOnline }: Props) {
  const isFreePlan = price === 0 && !paidOnly;
  const picked: PayStatus = value.status === "online" && !allowOnline ? "paid" : value.status;
  const status: PayStatus = paidOnly ? "paid" : isFreePlan ? "free" : picked;
  const set = (patch: Partial<PayInput>) => onChange({ ...value, ...patch });
  const OPTS: { key: PayStatus; label: string; icon: string }[] = [
    { key: "paid", label: "Paid", icon: "checkmark-circle-outline" },
    { key: "pending", label: "Pending", icon: "time-outline" },
    { key: "free", label: "Free / Trial", icon: "gift-outline" },
    ...(allowOnline ? [{ key: "online" as const, label: "Razorpay", icon: "card-outline" }] : []),
  ];
  // Four choices don't fit one row on a phone → 2 × 2 grid.
  const grid = OPTS.length > 3;
  return (
    <View style={styles.wrap} testID={`${testIDPrefix}-fields`}>
      {paidOnly ? null : (
      <>
      <Text style={styles.label}>Payment Status *</Text>
      <View style={[styles.segRow, grid && styles.segGrid]}>
        {OPTS.map((o) => {
          const on = status === o.key;
          const disabled = isFreePlan && o.key !== "free";
          return (
            <Pressable
              key={o.key}
              testID={`${testIDPrefix}-status-${o.key}`}
              disabled={disabled}
              onPress={() => set({ status: o.key })}
              style={[styles.seg, grid && styles.segCell, on && styles.segOn, disabled && { opacity: 0.4 }]}
            >
              <Ionicons name={o.icon as any} size={15} color={on ? colors.onBrandPrimary : colors.onSurfaceSecondary} />
              <Text style={[styles.segText, on && styles.segTextOn]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
      </>
      )}
      {status === "online" ? (
        <Text style={styles.hint} testID={`${testIDPrefix}-online-hint`}>
          The Admin is saved as Pending and a secure Razorpay checkout (UPI, cards, net banking) opens
          next — pay on this phone or share the link with the customer. The account activates
          automatically once Razorpay confirms the payment.
        </Text>
      ) : status === "pending" ? (
        <Text style={styles.hint}>
          Not counted in received income until you mark it as paid from Subscription Payments.
        </Text>
      ) : status === "free" ? (
        <Text style={styles.hint}>Income ₹0 — no payment is recorded.</Text>
      ) : (
        <>
          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <Text style={styles.small}>Amount (₹)</Text>
              <TextInput
                testID={`${testIDPrefix}-amount`}
                value={value.amount}
                onChangeText={(t) => set({ amount: t.replace(/[^\d.]/g, "") })}
                placeholder={price ? String(Math.round(price)) : "Plan amount"}
                placeholderTextColor={colors.muted}
                keyboardType="decimal-pad"
                style={styles.input}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.small}>Payment Date</Text>
              <TextInput
                testID={`${testIDPrefix}-date`}
                value={value.date}
                onChangeText={(t) => set({ date: t.replace(/[^\d/]/g, "").slice(0, 10) })}
                placeholder="DD/MM/YYYY"
                placeholderTextColor={colors.muted}
                keyboardType="numbers-and-punctuation"
                style={styles.input}
              />
            </View>
          </View>
          <Text style={styles.small}>Payment Mode</Text>
          <View style={styles.modeRow}>
            {MODES.map((m) => {
              const on = value.mode === m;
              return (
                <Pressable
                  key={m}
                  testID={`${testIDPrefix}-mode-${m.replace(/\s/g, "")}`}
                  onPress={() => set({ mode: m })}
                  style={[styles.mode, on && styles.modeOn]}
                >
                  <Text style={[styles.modeText, on && styles.modeTextOn]}>{m}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.small}>Transaction Reference</Text>
          <TextInput
            testID={`${testIDPrefix}-ref`}
            value={value.ref}
            onChangeText={(t) => set({ ref: t })}
            placeholder="UPI / bank ref no. (optional)"
            placeholderTextColor={colors.muted}
            style={styles.input}
            autoCapitalize="characters"
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 6,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
    marginBottom: spacing.md,
  },
  label: { fontSize: 13, fontWeight: "800", color: colors.onSurface },
  segRow: { flexDirection: "row", gap: 6 },
  segGrid: { flexWrap: "wrap" },
  // Two per row: (100% − 6px gap) / 2.
  segCell: { flexGrow: 1, flexShrink: 0, flexBasis: "48%" },
  seg: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    minHeight: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  segOn: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  segText: { fontSize: 12.5, fontWeight: "700", color: colors.onSurfaceSecondary },
  segTextOn: { color: colors.onBrandPrimary },
  hint: { fontSize: 12, color: colors.muted, marginTop: 2 },
  row2: { flexDirection: "row", gap: spacing.sm, marginTop: 4 },
  small: { fontSize: 11.5, fontWeight: "700", color: colors.muted, marginTop: 4 },
  input: {
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surface,
    fontSize: 15,
    color: colors.onSurface,
    marginTop: 4,
  },
  modeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 },
  mode: {
    paddingHorizontal: spacing.md,
    minHeight: 36,
    justifyContent: "center",
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  modeOn: { backgroundColor: colors.brandTertiary, borderColor: colors.brandPrimary },
  modeText: { fontSize: 12.5, fontWeight: "700", color: colors.onSurfaceSecondary },
  modeTextOn: { color: colors.onBrandTertiary },
});
