import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Ionicons from "@react-native-vector-icons/ionicons";
import { AppText as Text } from "./AppText";
import { Button, Field } from "./ui";
import { colors, radius, spacing } from "./theme";
import { useToast } from "./Toast";
import { appAlert } from "./ActionPopup";
import { apiEwbCredRemove, apiEwbCredSave, apiEwbCredStatus, type EwbCredStatus } from "./ewayBill";

/**
 * Business Settings → "E-Way Bill API Login" (gstinapi.in). Each business
 * files E-Way Bills with its OWN E-Way Bill API user, created on
 * ewaybillgst.gov.in → Registration → For GSP → "Chartered Information
 * Systems Private Limited". Saved on the server encrypted (tested with the
 * portal first) and never shown again — only the username and status.
 * Hidden when the server isn't connected to gstinapi.in, or for users who
 * can't manage it.
 */
export function EwbLoginCard({ gstin }: { gstin: string }) {
  const toast = useToast();
  const [st, setSt] = useState<EwbCredStatus | null>(null);
  const [editing, setEditing] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    try {
      const s = await apiEwbCredStatus();
      setSt(s);
      setUsername(s.username || "");
      setEditing(!s.saved);
    } catch {
      setSt(null); // not the business owner / offline → hide
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  if (!st || !st.serviceReady) return null;
  const gstinOk = /^\d{2}[A-Z0-9]{13}$/.test(gstin) && gstin === st.gstin;

  const save = async () => {
    if (!username.trim() || !password.trim()) {
      setErr("Enter the E-Way Bill API username and password");
      return;
    }
    setBusy(true);
    setErr("");
    try {
      const s = await apiEwbCredSave(username.trim(), password.trim());
      setSt(s);
      setPassword("");
      setEditing(false);
      toast.show("E-Way Bill login saved — you can now generate E-Way Bills in the app");
    } catch (e: any) {
      setErr(e?.message || "Could not save the E-Way Bill login");
    } finally {
      setBusy(false);
    }
  };

  const remove = () =>
    appAlert("Remove E-Way Bill login?", "E-Way Bills will go back to Download JSON until you add it again.", [
      { text: "Keep", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          try {
            const s = await apiEwbCredRemove();
            setSt(s);
            setUsername("");
            setPassword("");
            setEditing(true);
            toast.show("E-Way Bill login removed");
          } catch (e: any) {
            toast.show(e?.message || "Could not remove it", "error");
          }
        },
      },
    ]);

  return (
    <View style={styles.card} testID="ewb-login-card">
      <View style={styles.headRow}>
        <Ionicons name="key-outline" size={16} color={colors.brandPrimary} />
        <Text style={styles.title}>E-Way Bill API Login</Text>
        {st.testMode ? (
          <View style={styles.testPill}>
            <Text style={styles.testPillText}>TEST MODE</Text>
          </View>
        ) : null}
      </View>

      {st.saved && !editing ? (
        <>
          <View style={styles.statusRow} testID="ewb-login-status">
            <Ionicons name="checkmark-circle" size={16} color={colors.success} />
            <Text style={styles.statusText}>
              Connected as <Text style={styles.bold}>{st.username}</Text>
              {st.gstin ? ` for ${st.gstin}` : ""}
            </Text>
          </View>
          <View style={styles.btnRow}>
            <Pressable testID="ewb-login-change" onPress={() => setEditing(true)} hitSlop={6}>
              <Text style={styles.link}>Change</Text>
            </Pressable>
            <Pressable testID="ewb-login-remove" onPress={remove} hitSlop={6}>
              <Text style={[styles.link, { color: colors.error }]}>Remove</Text>
            </Pressable>
          </View>
        </>
      ) : (
        <>
          <Text style={styles.hint}>
            To generate E-Way Bills directly from LoadMaster, create an E-Way Bill API user on
            ewaybillgst.gov.in → Registration → For GSP → select “Chartered Information Systems
            Private Limited”, then enter it here. Use only letters and numbers in the password.
          </Text>
          {st.gstinChanged ? (
            <Text style={styles.warn}>Your GSTIN changed — enter the API login for the new GSTIN.</Text>
          ) : null}
          {!gstinOk ? (
            <Text style={styles.warn}>Save a valid GSTIN in Business Settings first.</Text>
          ) : null}
          <Field
            testID="ewb-login-username"
            icon="person-outline"
            label="E-Way Bill API username"
            placeholder="API username"
            value={username}
            onChangeText={(t) => {
              setUsername(t.trim());
              setErr("");
            }}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Field
            testID="ewb-login-password"
            icon="lock-closed-outline"
            label="E-Way Bill API password"
            placeholder="API password"
            value={password}
            onChangeText={(t) => {
              setPassword(t);
              setErr("");
            }}
            secureTextEntry={!showPw}
            autoCapitalize="none"
            autoCorrect={false}
            right={
              <Pressable onPress={() => setShowPw((v) => !v)} hitSlop={8} testID="ewb-login-show">
                <Ionicons name={showPw ? "eye-off-outline" : "eye-outline"} size={18} color={colors.muted} />
              </Pressable>
            }
          />
          {err ? (
            <Text style={styles.err} testID="ewb-login-error">
              {err}
            </Text>
          ) : null}
          <Button
            testID="ewb-login-save"
            label={busy ? "Checking with the portal…" : "Save & Test"}
            onPress={save}
            disabled={busy || !gstinOk}
            variant="primary"
            fullWidth
          />
          {st.saved ? (
            <Pressable testID="ewb-login-cancel" onPress={() => { setEditing(false); setPassword(""); setErr(""); }} hitSlop={6} style={{ marginTop: spacing.sm, alignSelf: "center" }}>
              <Text style={styles.link}>Cancel</Text>
            </Pressable>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: spacing.md,
    marginBottom: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
  },
  headRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 },
  title: { fontSize: 14, fontWeight: "800", color: colors.onSurface, flex: 1 },
  testPill: { backgroundColor: colors.warningBg, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  testPillText: { fontSize: 10, fontWeight: "800", color: colors.onSurface, letterSpacing: 0.4 },
  hint: { fontSize: 12, color: colors.muted, lineHeight: 18, marginBottom: spacing.sm },
  warn: { fontSize: 12, color: colors.error, fontWeight: "700", marginBottom: spacing.sm },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  statusText: { fontSize: 13, color: colors.onSurfaceSecondary, flex: 1 },
  bold: { fontWeight: "800", color: colors.onSurface },
  btnRow: { flexDirection: "row", gap: spacing.lg, marginTop: spacing.sm },
  link: { fontSize: 13, fontWeight: "800", color: colors.brandPrimary },
  err: { fontSize: 12.5, color: colors.error, fontWeight: "700", marginBottom: spacing.sm },
});
