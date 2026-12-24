/**
 * Building blocks of the IntriHub login design: truck progress bar, 6-box code input,
 * buttons, fields and titles. Same file in the customer and the vendor app.
 */
import { useEffect, useRef, useState } from "react";
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, StyleSheet, Animated, Easing } from "react-native";
import Svg, { Path, Rect, Circle } from "react-native-svg";
import { WhatsAppLogo } from "./ContactCard";

export const LC = {
  navy: "#08264F",
  ink: "#0B2447",
  muted: "#5B6B82",
  line: "#D9E1EC",
  field: "#CFD8E5",
  bg: "#F3F7FC",
  orange: "#F26522",
  error: "#C2410C",
  halo: "#E3E9F2",
};

function TruckIcon() {
  return (
    <Svg width={38} height={26} viewBox="0 0 38 26">
      <Rect x={1} y={2} width={24} height={16} rx={3} fill={LC.navy} />
      <Path d="M26 7h5.5c.8 0 1.5.4 1.9 1l2.8 4.3c.2.3.3.7.3 1.1V18H26z" fill={LC.orange} />
      <Rect x={28.5} y={9} width={3.6} height={3.4} rx={0.6} fill="#fff" />
      <Circle cx={7} cy={20.5} r={3.6} fill={LC.navy} stroke="#fff" strokeWidth={1.6} />
      <Circle cx={30} cy={20.5} r={3.6} fill={LC.navy} stroke="#fff" strokeWidth={1.6} />
    </Svg>
  );
}

/** Progress line with a delivery truck that drives along it (0-100). */
export function TruckProgress({ value }: { value: number }) {
  const [width, setWidth] = useState(0);
  const [anim] = useState(() => new Animated.Value(value));
  useEffect(() => {
    Animated.timing(anim, { toValue: Math.max(0, Math.min(100, value)), duration: 450, easing: Easing.out(Easing.cubic), useNativeDriver: false, isInteraction: false }).start();
  }, [value, anim]);
  const travel = Math.max(0, width - 38);
  const x = anim.interpolate({ inputRange: [0, 100], outputRange: [0, travel] });
  return (
    <View style={s.progress} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={s.track} />
      <Animated.View style={[s.fill, { width: x }]} />
      <Animated.View style={[s.truck, { transform: [{ translateX: x }] }]}>
        <TruckIcon />
      </Animated.View>
    </View>
  );
}

export function Title({ children }: { children: React.ReactNode }) {
  return <Text style={s.title}>{children}</Text>;
}

/** "WhatsApp · 98765 43210   Edit" */
export function SentTo({ label, value, onEdit, editLabel = "Edit" }: { label: string; value: string; onEdit: () => void; editLabel?: string }) {
  return (
    <View style={s.sentRow}>
      <Text style={s.sentText}>
        {label} {value}
      </Text>
      <TouchableOpacity onPress={onEdit} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
        <Text style={s.edit}>{editLabel}</Text>
      </TouchableOpacity>
    </View>
  );
}

export function FieldHeader({ label, action, onAction, underline }: { label: string; action?: string; onAction?: () => void; underline?: boolean }) {
  return (
    <View style={s.fieldHeader}>
      <Text style={s.fieldLabel}>{label}</Text>
      {action ? (
        <TouchableOpacity onPress={onAction} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Text style={[s.fieldAction, underline && s.underline]}>{action}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export function PhoneInput({ value, onChange, autoFocus, onSubmit }: { value: string; onChange: (v: string) => void; autoFocus?: boolean; onSubmit?: () => void }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[s.field, focused && s.fieldFocused]}>
      <Text style={s.prefix}>+91</Text>
      <TextInput
        style={s.fieldInput}
        value={value}
        onChangeText={(t) => {
          const d = t.replace(/\D/g, "").slice(-10);
          onChange(d.length > 5 ? `${d.slice(0, 5)} ${d.slice(5)}` : d);
        }}
        placeholder="Enter mobile number"
        placeholderTextColor="#7D8AA0"
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        autoComplete="tel"
        maxLength={11}
        autoFocus={autoFocus}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onSubmitEditing={onSubmit}
        accessibilityLabel="Mobile number"
      />
    </View>
  );
}

export function TextField({
  value,
  onChange,
  placeholder,
  autoFocus,
  secure,
  keyboardType = "default",
  onSubmit,
  right,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  autoFocus?: boolean;
  secure?: boolean;
  keyboardType?: "default" | "email-address";
  onSubmit?: () => void;
  right?: React.ReactNode;
  label: string;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[s.field, focused && s.fieldFocused]}>
      <TextInput
        style={[s.fieldInput, { marginLeft: 0 }]}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor="#7D8AA0"
        keyboardType={keyboardType}
        autoCapitalize="none"
        autoCorrect={false}
        secureTextEntry={secure}
        autoFocus={autoFocus}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onSubmitEditing={onSubmit}
        accessibilityLabel={label}
      />
      {right}
    </View>
  );
}

export function PrimaryButton({
  title,
  onPress,
  loading,
  disabled,
  whatsapp,
}: {
  title: string;
  onPress: () => void;
  /** Green, with the WhatsApp logo. */
  whatsapp?: boolean;
  loading?: boolean;
  disabled?: boolean;
}) {
  return (
    <TouchableOpacity
      style={[s.button, { backgroundColor: whatsapp ? "#25D366" : LC.navy }, (disabled || loading) && s.dim]}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.88}
      accessibilityRole="button"
    >
      {loading ? (
        <ActivityIndicator color={whatsapp ? "#06251a" : "#fff"} size="small" />
      ) : (
        <View style={s.buttonRow}>
          {whatsapp ? <WhatsAppLogo size={22} color="#06251a" /> : null}
          <Text style={[s.buttonText, whatsapp && { color: "#06251a" }]}>{title}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

function GoogleG() {
  return (
    <Svg width={22} height={22} viewBox="0 0 48 48">
      <Path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <Path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <Path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <Path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </Svg>
  );
}

export function GoogleButton({ title, onPress, loading, disabled }: { title: string; onPress: () => void; loading?: boolean; disabled?: boolean }) {
  return (
    <TouchableOpacity style={[s.google, (disabled || loading) && s.dim]} onPress={onPress} disabled={disabled || loading} activeOpacity={0.88} accessibilityRole="button">
      {loading ? (
        <ActivityIndicator color={LC.navy} size="small" />
      ) : (
        <View style={s.buttonRow}>
          <GoogleG />
          <Text style={s.googleText}>{title}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

/** Six code boxes backed by one hidden input (keeps SMS/WhatsApp autofill and paste working). */
export function CodeBoxes({ value, onChange, onComplete, error, disabled }: { value: string; onChange: (v: string) => void; onComplete: (v: string) => void; error?: boolean; disabled?: boolean }) {
  const ref = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(true);
  const active = Math.min(value.length, 5);
  // Switching the input off (while checking, or when locked) drops the focus: take it back after.
  useEffect(() => {
    if (disabled) return;
    const id = setTimeout(() => ref.current?.focus(), 50);
    return () => clearTimeout(id);
  }, [disabled]);
  return (
    <TouchableOpacity activeOpacity={1} onPress={() => ref.current?.focus()} style={s.codeRow} accessibilityLabel="Enter the 6-digit code">
      {Array.from({ length: 6 }, (_, i) => {
        const isActive = focused && !disabled && i === active;
        const filled = Boolean(value[i]);
        return (
          <View
            key={i}
            style={[
              s.codeBox,
              { borderColor: isActive ? LC.navy : error ? LC.error : filled ? LC.navy : LC.field },
              isActive && s.codeBoxActive,
            ]}
          >
            <Text style={s.codeDigit}>{value[i] || ""}</Text>
          </View>
        );
      })}
      <TextInput
        ref={ref}
        value={value}
        onChangeText={(t) => {
          const v = t.replace(/\D/g, "").slice(0, 6);
          onChange(v);
          if (v.length === 6) onComplete(v);
        }}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        maxLength={6}
        autoFocus
        editable={!disabled}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={s.hiddenInput}
        caretHidden
      />
    </TouchableOpacity>
  );
}

export function YoureIn({ title }: { title: string }) {
  return (
    <View style={s.inRow}>
      <View style={s.inCircle}>
        <Svg width={28} height={28} viewBox="0 0 24 24" fill="none">
          <Path d="M5 12.5l4.5 4.5L19 7.5" stroke="#fff" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </View>
      <Title>{title}</Title>
    </View>
  );
}

export function ErrorText({ children }: { children?: string }) {
  if (!children) return null;
  return <Text style={s.error}>{children}</Text>;
}

export function fmtClock(sec: number) {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

export function fmtPhone(d: string) {
  const x = d.replace(/\D/g, "");
  return x.length > 5 ? `${x.slice(0, 5)} ${x.slice(5)}` : x;
}

export const loginStyles = StyleSheet.create({
  gap: { height: 16 },
  link: { fontSize: 15, fontWeight: "500", color: LC.ink },
  muted: { fontSize: 14, color: LC.muted },
  center: { textAlign: "center" },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
});

const s = StyleSheet.create({
  progress: { height: 34, justifyContent: "flex-end", marginBottom: 26 },
  track: { position: "absolute", left: 0, right: 0, bottom: 0, height: 3, borderRadius: 2, backgroundColor: LC.line },
  fill: { position: "absolute", left: 0, bottom: 0, height: 3, borderRadius: 2, backgroundColor: LC.orange },
  truck: { position: "absolute", left: 0, bottom: 1 },
  title: { fontSize: 26, lineHeight: 32, fontWeight: "600", color: LC.ink, letterSpacing: -0.3 },
  sentRow: { flexDirection: "row", alignItems: "center", marginTop: 8, flexWrap: "wrap" },
  sentText: { fontSize: 15, color: LC.muted, marginRight: 16 },
  edit: { fontSize: 15, fontWeight: "500", color: LC.ink },
  fieldHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  fieldLabel: { fontSize: 14, fontWeight: "400", color: LC.muted },
  fieldAction: { fontSize: 14, fontWeight: "500", color: LC.ink },
  underline: { textDecorationLine: "underline" },
  field: { height: 54, borderRadius: 16, borderWidth: 1, borderColor: LC.field, backgroundColor: "#fff", flexDirection: "row", alignItems: "center", paddingHorizontal: 18 },
  fieldFocused: { borderColor: LC.navy, borderWidth: 1.5 },
  prefix: { fontSize: 16, fontWeight: "500", color: LC.ink },
  fieldInput: { flex: 1, marginLeft: 12, fontSize: 16, fontWeight: "400", color: LC.ink, paddingVertical: 0 },
  button: { height: 54, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  buttonRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  buttonText: { color: "#fff", fontSize: 16, fontWeight: "500" },
  dim: { opacity: 0.6 },
  google: { height: 54, borderRadius: 16, borderWidth: 1, borderColor: LC.field, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  googleText: { color: LC.ink, fontSize: 16, fontWeight: "500" },
  codeRow: { flexDirection: "row", gap: 8, marginTop: 26 },
  codeBox: { flex: 1, aspectRatio: 0.8, borderRadius: 16, borderWidth: 1.5, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  codeBoxActive: { shadowColor: LC.navy, shadowOpacity: 0.18, shadowRadius: 6, shadowOffset: { width: 0, height: 0 }, elevation: 2 },
  codeDigit: { fontSize: 24, fontWeight: "500", color: LC.ink },
  hiddenInput: { position: "absolute", width: 1, height: 1, opacity: 0 },
  inRow: { flexDirection: "row", alignItems: "center", gap: 20, paddingVertical: 6 },
  inCircle: { width: 62, height: 62, borderRadius: 31, backgroundColor: LC.orange, alignItems: "center", justifyContent: "center" },
  error: { marginTop: 10, fontSize: 14, fontWeight: "500", color: LC.error },
});
