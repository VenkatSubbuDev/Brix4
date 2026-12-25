import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, Text, View } from "react-native";
import { FormScroll } from "../components/FormScroll";
import { Avatar, Button, Card, ErrorText, Field, colors, styles } from "../components/ui";
import { getMyProfile, saveMyProfile, type MyProfile } from "../lib/data";
import { chooseProfilePhoto, removeProfilePhoto, uploadProfilePhoto } from "../lib/device";
import { normalizeIndianPhone } from "../lib/shared";
import { useSession } from "../lib/session";

/** "Ravi Kumar Reddy" -> ["Ravi", "Kumar Reddy"]. */
const splitName = (full: string) => {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  return [parts[0] ?? "", parts.slice(1).join(" ")] as const;
};

/** Your photo, name, mobile and city. An agent's teammates see the name and photo on the leads they handle. */
export function ProfileScreen({ onSaved, onPhotoChanged, agent = true }: { onSaved: () => void; onPhotoChanged: () => void; agent?: boolean }) {
  const { session } = useSession();
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    getMyProfile(session.user.id)
      .then((p) => {
        setProfile(p);
        const [f, l] = splitName(p.full_name);
        setFirst(f);
        setLast(l);
      })
      .catch((e: Error) => setError(e.message));
  }, [session]);

  if (!profile) return error ? <ErrorText message={error} /> : <ActivityIndicator style={{ marginTop: 40 }} color={colors.brand} />;

  async function changePhoto(source: "camera" | "gallery") {
    if (!session || !profile) return;
    setError(null);
    try {
      const b64 = await chooseProfilePhoto(source);
      if (!b64) return;
      setPhotoBusy(true);
      const url = await uploadProfilePhoto(session.user.id, b64, profile.avatar_url);
      setProfile({ ...profile, avatar_url: url });
      onPhotoChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPhotoBusy(false);
    }
  }

  function removePhoto() {
    if (!session || !profile?.avatar_url) return;
    const url = profile.avatar_url;
    Alert.alert("Remove your photo?", "Your initials will show instead.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          try {
            await removeProfilePhoto(session.user.id, url);
            setProfile({ ...profile, avatar_url: null });
            onPhotoChanged();
          } catch (e) {
            setError((e as Error).message);
          }
        }
      }
    ]);
  }

  async function save() {
    if (!session || !profile) return;
    setError(null);
    if (!first.trim() || !last.trim()) return setError("Enter your first and last name.");
    if (profile.phone.trim() && !normalizeIndianPhone(profile.phone)) return setError("Enter a valid 10-digit mobile number.");
    setSaving(true);
    try {
      await saveMyProfile(session.user.id, { ...profile, full_name: `${first.trim()} ${last.trim()}` });
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    }
    setSaving(false);
  }

  const fullName = `${first} ${last}`.trim();

  return (
    <FormScroll style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.h1}>Your profile</Text>
      <Card style={{ alignItems: "center", gap: 12 }}>
        <Pressable onPress={() => changePhoto("gallery")} accessibilityRole="button" accessibilityLabel="Change profile photo">
          <Avatar name={fullName || session?.user.email} url={profile.avatar_url} size={96} />
          {photoBusy ? (
            <View style={{ position: "absolute", inset: 0, borderRadius: 48, backgroundColor: "rgba(0,0,0,0.35)", alignItems: "center", justifyContent: "center" }}>
              <ActivityIndicator color="#fff" />
            </View>
          ) : null}
        </Pressable>
        <View style={{ flexDirection: "row", gap: 8, alignSelf: "stretch" }}>
          <View style={{ flex: 1 }}>
            <Button title="Take photo" icon="camera-outline" variant="secondary" disabled={photoBusy} onPress={() => changePhoto("camera")} />
          </View>
          <View style={{ flex: 1 }}>
            <Button title="From gallery" icon="images-outline" variant="secondary" disabled={photoBusy} onPress={() => changePhoto("gallery")} />
          </View>
        </View>
        {profile.avatar_url ? (
          <Pressable onPress={removePhoto} hitSlop={8} accessibilityRole="button">
            <Text style={{ color: colors.danger, fontWeight: "600" }}>Remove photo</Text>
          </Pressable>
        ) : (
          <Text style={[styles.rowSub, { textAlign: "center" }]}>Crop it to a square after choosing.{agent ? " Your team sees it next to your name." : ""}</Text>
        )}
      </Card>
      <Card>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Field label="First name" placeholder="First name" value={first} onChangeText={setFirst} autoComplete="given-name" autoCapitalize="words" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Last name" placeholder="Last name" value={last} onChangeText={setLast} autoComplete="family-name" autoCapitalize="words" />
          </View>
        </View>
        <Field
          label="Mobile number"
          placeholder="10-digit mobile number"
          value={profile.phone}
          onChangeText={(v) => setProfile({ ...profile, phone: v })}
          keyboardType="phone-pad"
          autoComplete="tel"
        />
        <Field label="City" placeholder={agent ? "City you work in" : "City you live in"} value={profile.city} onChangeText={(v) => setProfile({ ...profile, city: v })} />
        <Text style={styles.label}>Email</Text>
        <Text style={styles.muted}>{session?.user.email}</Text>
      </Card>
      <ErrorText message={error} />
      <Button title="Save" onPress={save} loading={saving} />
    </FormScroll>
  );
}
