import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Ionicons from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { Modal } from "./AppModal";
import { AppText as Text, AppTextInput as TextInput } from "./AppText";
import { colors, radius, spacing } from "./theme";
import { apiDeleteMyAccount } from "./api";
import { forgetDeletedAccount } from "./store";
import { useAuth } from "./auth";
import { useToast } from "./Toast";
import { useLoadingPopup } from "./globalLoading";
import type { User } from "./types";

/**
 * Profile → "Delete Account" (Google Play account-deletion requirement).
 * Every role except the Super Admin. The server anonymises the account
 * instead of removing the document (see `_soft_delete_user`), so trips,
 * payments, invoices and every other record keep a valid owner id.
 * Confirmed with the account PIN.
 */
export function DeleteAccountCard({ user }: { user: User }) {
  const router = useRouter();
  const { refresh } = useAuth();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  useLoadingPopup(busy, "Deleting account...");

  if (user.role === "super_admin") return null;
  const isAdmin = user.role === "admin";

  const points = isAdmin
    ? [
        "Your name, phone number, Gmail, PIN and trusted devices are erased, and you're signed out on every device.",
        "The logins of your supervisors and drivers are deleted too.",
        "Trips, payments, invoices and other records already entered stay in the business records (needed for accounts and GST), without your personal details.",
      ]
    : [
        "Your name, phone number and PIN are erased, and you're signed out on every device.",
        "Trips and other entries you recorded stay in your business's records.",
        "Your admin can add you again later if needed.",
      ];

  const close = () => {
    if (busy) return;
    setOpen(false);
  };

  const onDelete = async () => {
    if (!/^\d{4}$/.test(pin) || busy) return;
    setBusy(true);
    setErr("");
    try {
      await apiDeleteMyAccount(pin);
    } catch (e: any) {
      setErr(e?.message || "Could not delete the account. Please try again.");
      setPin("");
      setBusy(false);
      return;
    }
    setOpen(false);
    // Navigate first so the tabs underneath never flash, then forget the
    // account on this phone and let the auth layer see "signed out".
    router.replace("/login");
    try {
      await forgetDeletedAccount(user.id, user.role, user.phone);
      await refresh();
    } finally {
      setBusy(false);
    }
    toast.show("Your account has been deleted.");
  };

  return (
    <>
      <View style={styles.card} testID="profile-delete-account">
        <View style={styles.headRow}>
          <View style={styles.iconWrap}>
            <Ionicons name="trash-outline" size={16} color={colors.error} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Delete Account</Text>
            <Text style={styles.hint}>
              Permanently delete your LoadMaster account and personal details.
            </Text>
          </View>
        </View>
        <Pressable
          testID="profile-delete-account-btn"
          onPress={() => {
            setPin("");
            setErr("");
            setOpen(true);
          }}
          style={({ pressed }) => [styles.openBtn, pressed && { opacity: 0.85 }]}
        >
          <Text style={styles.openBtnText}>Delete My Account</Text>
        </Pressable>
      </View>

      <Modal
        statusBarTranslucent
        navigationBarTranslucent
        transparent
        visible={open}
        animationType="fade"
        onRequestClose={close}
      >
        <Pressable style={styles.backdrop} onPress={close}>
          <Pressable style={styles.sheet} onPress={() => {}} testID="delete-account-sheet">
            <View style={styles.warnDisc}>
              <Ionicons name="warning-outline" size={26} color={colors.error} />
            </View>
            <Text style={styles.sheetTitle}>Delete your account?</Text>
            <Text style={styles.sheetSub}>This can&apos;t be undone.</Text>
            <View style={{ marginTop: spacing.md, gap: 8 }}>
              {points.map((p) => (
                <View key={p} style={styles.pointRow}>
                  <View style={styles.dot} />
                  <Text style={styles.pointText}>{p}</Text>
                </View>
              ))}
            </View>
            <Text style={styles.pinLabel}>Enter your 4-digit PIN to confirm</Text>
            <TextInput
              testID="delete-account-pin"
              value={pin}
              onChangeText={(t) => {
                setPin(t.replace(/\D/g, "").slice(0, 4));
                if (err) setErr("");
              }}
              placeholder="••••"
              placeholderTextColor={colors.muted}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={4}
              style={styles.pinInput}
            />
            {err ? (
              <Text style={styles.err} testID="delete-account-error">
                {err}
              </Text>
            ) : null}
            <View style={styles.btnRow}>
              <Pressable
                testID="delete-account-cancel"
                onPress={close}
                style={({ pressed }) => [styles.ghostBtn, pressed && { opacity: 0.85 }]}
              >
                <Text style={styles.ghostText}>Cancel</Text>
              </Pressable>
              <Pressable
                testID="delete-account-confirm"
                onPress={onDelete}
                disabled={pin.length !== 4 || busy}
                style={({ pressed }) => [
                  styles.dangerBtn,
                  (pin.length !== 4 || busy) && { opacity: 0.45 },
                  pressed && { opacity: 0.85 },
                ]}
              >
                <Text style={styles.dangerText}>Delete Account</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  headRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.errorBg,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 15, fontWeight: "800", color: colors.onSurface },
  hint: { fontSize: 12.5, color: colors.muted, marginTop: 2, lineHeight: 18 },
  openBtn: {
    marginTop: spacing.md,
    minHeight: 44,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.error,
    alignItems: "center",
    justifyContent: "center",
  },
  openBtnText: { color: colors.error, fontWeight: "800", fontSize: 14 },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.55)",
    justifyContent: "center",
    padding: spacing.lg,
  },
  sheet: {
    width: "100%",
    maxWidth: 440,
    alignSelf: "center",
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  warnDisc: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.errorBg,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: colors.onSurface,
    textAlign: "center",
    marginTop: spacing.sm,
  },
  sheetSub: { fontSize: 13, color: colors.error, fontWeight: "700", textAlign: "center", marginTop: 2 },
  pointRow: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.muted, marginTop: 7 },
  pointText: { flex: 1, fontSize: 13, color: colors.onSurfaceSecondary, lineHeight: 19 },
  pinLabel: { fontSize: 13, fontWeight: "800", color: colors.onSurface, marginTop: spacing.lg },
  pinInput: {
    marginTop: 6,
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    paddingHorizontal: spacing.md,
    fontSize: 20,
    letterSpacing: 8,
    color: colors.onSurface,
    backgroundColor: colors.surface,
  },
  err: { color: colors.error, fontSize: 12.5, fontWeight: "700", marginTop: 6 },
  btnRow: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.lg },
  ghostBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  ghostText: { color: colors.onSurface, fontWeight: "800" },
  dangerBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.md,
    backgroundColor: colors.error,
    alignItems: "center",
    justifyContent: "center",
  },
  dangerText: { color: "#FFFFFF", fontWeight: "800" },
});
