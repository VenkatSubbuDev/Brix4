import { useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { FormScroll } from "../components/FormScroll";
import { Button, ErrorText, Field, Icon, colors, styles } from "../components/ui";
import { sendPasswordReset, signInWithGoogle } from "../lib/auth";
import { isSupabaseConfigured, supabase } from "../lib/supabase";

/**
 * Sign in or create an account: Google first, email and password below. Centred on the screen.
 * Agents land in the CRM; home seekers come back to the property search.
 */
export function LoginScreen({ audience = "agent", onBack }: { audience?: "agent" | "buyer"; onBack?: () => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const agent = audience === "agent";

  async function google() {
    setError(null);
    setGoogleLoading(true);
    setError(await signInWithGoogle());
    setGoogleLoading(false);
  }

  async function forgot() {
    setError(null);
    setMessage(null);
    const to = email.trim();
    if (!to) return setError("Enter your email above, then tap Forgot password.");
    setLoading(true);
    const failure = await sendPasswordReset(to);
    setLoading(false);
    if (failure) setError(failure);
    else setMessage(`If ${to} has a Brix4 account, a link to set a new password is on its way. Set it, then log in here.`);
  }

  async function submit() {
    setError(null);
    setMessage(null);
    if (!email.trim() || !password) return setError("Enter your email and password.");
    if (mode === "register" && (!firstName.trim() || !lastName.trim())) return setError("Enter your first and last name.");
    if (mode === "register" && password.length < 8) return setError("Use at least 8 characters for your password.");
    setLoading(true);
    if (mode === "login") {
      const { error: e } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (e) setError(e.message === "Invalid login credentials" ? "Wrong email or password." : e.message);
    } else {
      const { data, error: e } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: `${firstName.trim()} ${lastName.trim()}`,
            first_name: firstName.trim(),
            last_name: lastName.trim(),
            company_name: (agent && companyName.trim()) || undefined
          }
        }
      });
      if (e) setError(e.message);
      else if (!data.session) setMessage("Account created. Open the confirmation link in your email, then log in here.");
    }
    setLoading(false);
  }

  return (
    <View style={styles.screen}>
      {onBack ? (
        <Pressable onPress={onBack} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 4, padding: 12 }}>
          <Icon name="chevron-back" color={colors.brand} />
          <Text style={{ color: colors.brand, fontWeight: "600", fontSize: 15 }}>Back</Text>
        </Pressable>
      ) : null}
      <FormScroll contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: 20, paddingTop: onBack ? 0 : 32, paddingBottom: 32 }}>
        <View style={{ alignItems: "center", gap: 6, marginBottom: 20 }}>
          <Image source={require("../../assets/icon.png")} style={{ width: 64, height: 64, borderRadius: 16 }} />
          <Text style={[styles.h1, { fontSize: 26 }]}>{mode === "login" ? "Welcome back" : "Create your account"}</Text>
          <Text style={[styles.muted, { textAlign: "center" }]}>
            {agent ? "Your leads, listings and follow-ups in one place." : "Open any property and contact owners and agents."}
          </Text>
        </View>

        <View style={[styles.card, { padding: 18, gap: 14 }]}>
          {!isSupabaseConfigured ? (
            <ErrorText message="This build has no Supabase project set. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY and rebuild." />
          ) : null}

          <View style={{ flexDirection: "row", backgroundColor: colors.surfaceMuted, borderRadius: 12, padding: 4 }}>
            {(["login", "register"] as const).map((m) => (
              <Pressable
                key={m}
                accessibilityRole="tab"
                accessibilityState={{ selected: mode === m }}
                onPress={() => {
                  setMode(m);
                  setError(null);
                  setMessage(null);
                }}
                style={{
                  flex: 1,
                  paddingVertical: 9,
                  borderRadius: 9,
                  alignItems: "center",
                  backgroundColor: mode === m ? colors.surface : "transparent"
                }}
              >
                <Text style={{ fontWeight: "600", color: mode === m ? colors.brand : colors.muted }}>
                  {m === "login" ? "Log in" : "Sign up"}
                </Text>
              </Pressable>
            ))}
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={google}
            disabled={googleLoading}
            style={({ pressed }) => [
              styles.button,
              { flexDirection: "row", gap: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
              (pressed || googleLoading) && { opacity: 0.7 }
            ]}
          >
            <Icon name="logo-google" size={18} color="#DB4437" />
            <Text style={[styles.buttonText, { color: colors.foreground }]}>
              {googleLoading ? "Opening Google…" : "Continue with Google"}
            </Text>
          </Pressable>

          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
            <Text style={[styles.muted, { fontSize: 12 }]}>or with email</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
          </View>

          {mode === "register" ? (
            <>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Field label="First name" placeholder="First name" value={firstName} onChangeText={setFirstName} autoComplete="given-name" autoCapitalize="words" textContentType="givenName" />
                </View>
                <View style={{ flex: 1 }}>
                  <Field label="Last name" placeholder="Last name" value={lastName} onChangeText={setLastName} autoComplete="family-name" autoCapitalize="words" textContentType="familyName" />
                </View>
              </View>
              {agent ? (
                <Field label="Agency or firm name (optional)" placeholder="Name buyers know you by" value={companyName} onChangeText={setCompanyName} autoCapitalize="words" />
              ) : null}
            </>
          ) : null}
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            placeholder="name@example.com"
          />
          <Field
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder={mode === "register" ? "At least 8 characters" : "Your password"}
            autoComplete={mode === "login" ? "password" : "new-password"}
          />

          {mode === "login" ? (
            <Pressable accessibilityRole="button" onPress={forgot} disabled={loading} hitSlop={8} style={{ alignSelf: "flex-end" }}>
              <Text style={{ color: colors.brand, fontWeight: "600", fontSize: 14 }}>Forgot password?</Text>
            </Pressable>
          ) : null}

          <ErrorText message={error} />
          {message ? <Text style={[styles.muted, { color: "#047857" }]}>{message}</Text> : null}

          <Button title={mode === "login" ? "Log in" : "Create account"} onPress={submit} loading={loading} />
        </View>

        {agent ? null : (
          <Text style={[styles.muted, { textAlign: "center", fontSize: 12, marginTop: 16 }]}>
            Brix4 saves your account details and the properties you open, for your own account. Agents don&apos;t see what you
            view. An owner or agent gets your name and number only when you contact them.
          </Text>
        )}
        <Text style={[styles.muted, { textAlign: "center", fontSize: 12, marginTop: agent ? 16 : 8 }]}>
          By continuing you agree to the Brix4 terms and privacy policy at brix4.com.
        </Text>
      </FormScroll>
    </View>
  );
}
