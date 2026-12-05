import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { Button, Chip, ChipRow, ErrorText, Field, styles } from "../components/ui";
import { isSupabaseConfigured, supabase } from "../lib/supabase";

export function LoginScreen() {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [fullName, setFullName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function submit() {
    setError(null);
    setMessage(null);
    if (!email.trim() || !password) return setError("Enter your email and password.");
    if (mode === "register" && !fullName.trim()) return setError("Enter your name.");
    setLoading(true);
    if (mode === "login") {
      const { error: e } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (e) setError(e.message === "Invalid login credentials" ? "Wrong email or password." : e.message);
    } else {
      const { data, error: e } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { full_name: fullName.trim(), company_name: companyName.trim() || undefined } }
      });
      if (e) setError(e.message);
      else if (!data.session) setMessage("Account created. Open the confirmation link in your email, then log in here.");
    }
    setLoading(false);
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: 48 }]} keyboardShouldPersistTaps="handled">
        <Text style={[styles.h1, { fontSize: 30 }]}>Brix4</Text>
        <Text style={styles.muted}>Your leads and follow-ups, on your phone.</Text>

        {!isSupabaseConfigured ? (
          <ErrorText message="This build has no Supabase project set. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY and rebuild." />
        ) : null}

        <ChipRow>
          <Chip label="Log in" selected={mode === "login"} onPress={() => setMode("login")} />
          <Chip label="Create account" selected={mode === "register"} onPress={() => setMode("register")} />
        </ChipRow>

        <View style={{ gap: 12 }}>
          {mode === "register" ? (
            <>
              <Field label="Your name" value={fullName} onChangeText={setFullName} autoComplete="name" />
              <Field label="Agency name (optional)" value={companyName} onChangeText={setCompanyName} />
            </>
          ) : null}
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
          />
          <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
        </View>

        <ErrorText message={error} />
        {message ? <Text style={styles.muted}>{message}</Text> : null}

        <Button title={mode === "login" ? "Log in" : "Create account"} onPress={submit} loading={loading} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
