import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, Text } from "react-native";
import { Button, Card, ErrorText, Field, colors, styles } from "../components/ui";
import { getMyProfile, saveMyProfile, type MyProfile } from "../lib/data";
import { normalizeIndianPhone } from "../lib/shared";
import { useSession } from "../lib/session";

/** Your own name, mobile and city. Teammates see your name on the leads you handle. */
export function ProfileScreen({ onSaved }: { onSaved: () => void }) {
  const { session } = useSession();
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (session) getMyProfile(session.user.id).then(setProfile).catch((e: Error) => setError(e.message));
  }, [session]);

  if (!profile) return error ? <ErrorText message={error} /> : <ActivityIndicator style={{ marginTop: 40 }} color={colors.brand} />;

  async function save() {
    if (!session || !profile) return;
    setError(null);
    if (!profile.full_name.trim()) return setError("Enter your name.");
    if (profile.phone.trim() && !normalizeIndianPhone(profile.phone)) return setError("Enter a valid 10-digit mobile number.");
    setSaving(true);
    try {
      await saveMyProfile(session.user.id, profile);
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    }
    setSaving(false);
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.h1}>Your profile</Text>
      <Card>
        <Field label="Full name" value={profile.full_name} onChangeText={(v) => setProfile({ ...profile, full_name: v })} autoComplete="name" />
        <Field
          label="Mobile number"
          value={profile.phone}
          onChangeText={(v) => setProfile({ ...profile, phone: v })}
          keyboardType="phone-pad"
          autoComplete="tel"
        />
        <Field label="City" value={profile.city} onChangeText={(v) => setProfile({ ...profile, city: v })} />
        <Text style={styles.label}>Email</Text>
        <Text style={styles.muted}>{session?.user.email}</Text>
      </Card>
      <ErrorText message={error} />
      <Button title="Save" onPress={save} loading={saving} />
    </ScrollView>
  );
}
