import { useEffect, useState } from "react";
import { ActivityIndicator, Text } from "react-native";
import { FormScroll } from "../../components/FormScroll";
import { Button, Card, ErrorText, Field, colors, styles } from "../../components/ui";
import { getContactDetails, getOwnerOrg, setUpOwner } from "../../lib/buyer";
import { useSession } from "../../lib/session";
import { AddPropertyScreen } from "../AddPropertyScreen";
import { ToolHeader } from "../tools/common";

/** An owner posting their own property: who buyers should call (first time only), then the listing form. */
export function PostPropertyScreen({ onPosted }: { onPosted: () => void }) {
  const { session } = useSession();
  const userId = session?.user.id;
  const [orgId, setOrgId] = useState<string | null | undefined>(undefined);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return;
    getOwnerOrg(userId)
      .then(setOrgId)
      .catch(() => setError("Couldn't load your account. Check your internet and try again."));
    getContactDetails(userId)
      .then((d) => {
        setName((n) => n || d.name);
        setPhone((n) => n || d.phone);
      })
      .catch(() => {});
  }, [userId]);

  if (orgId) return <AddPropertyScreen ownerOrgId={orgId} onCreated={onPosted} />;
  if (orgId === undefined && !error) return <ActivityIndicator style={{ marginTop: 40 }} color={colors.brand} />;

  async function next() {
    setBusy(true);
    const r = await setUpOwner(name, phone);
    setBusy(false);
    setError(r.error ?? null);
    if (r.orgId) setOrgId(r.orgId);
  }

  return (
    <FormScroll style={styles.screen} contentContainerStyle={styles.content}>
      <ToolHeader title="Post your property" sub="Free for owners, up to 3 live listings. First, how should buyers reach you?" />
      {orgId === null ? (
        <Card>
          <Field label="Your name" value={name} onChangeText={setName} autoComplete="name" autoCapitalize="words" placeholder="First and last name" />
          <Field label="Mobile number" hint="Only signed-in buyers see it." value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" placeholder="10-digit mobile number" />
          <ErrorText message={error} />
          <Button title="Continue" onPress={next} loading={busy} />
        </Card>
      ) : (
        <Text style={styles.error}>{error}</Text>
      )}
    </FormScroll>
  );
}
