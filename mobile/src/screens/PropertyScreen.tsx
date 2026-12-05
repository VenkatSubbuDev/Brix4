import { useEffect, useState } from "react";
import { Linking, ScrollView, Text, View } from "react-native";
import { Button, Card, Centered, ContactIcons, ErrorText, SectionTitle, StatusPill, colors, openWhatsApp, styles } from "../components/ui";
import { getMatchingLeads, getOrgProfile, getProperty, siteUrl } from "../lib/data";
import { formatINR, labelFor, propertyLabel } from "../lib/shared";
import { useSession } from "../lib/session";
import type { Property } from "../lib/types";

type Match = { id: string; full_name: string; phone: string | null; status: string };

export function PropertyScreen({ id, openLead }: { id: string; openLead: (id: string) => void }) {
  const { org } = useSession();
  const [p, setP] = useState<Property | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [site, setSite] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!org) return;
    (async () => {
      try {
        const [property, profile] = await Promise.all([getProperty(org.orgId, id), getOrgProfile(org.orgId)]);
        setP(property);
        if (profile?.slug) setSite(siteUrl(profile.slug));
        if (property) setMatches(await getMatchingLeads(org.orgId, property));
      } catch (e) {
        setError((e as Error).message);
      }
    })();
  }, [org, id]);

  if (!p) return <Centered>{error ? <ErrorText message={error} /> : <Text style={styles.muted}>Loading…</Text>}</Centered>;

  const price = `${formatINR(p.price)}${p.listing_kind === "rent" ? "/month" : ""}`;
  const details = [
    p.bedrooms ? `${p.bedrooms} BHK` : null,
    p.area_sqft ? `${p.area_sqft} sq ft` : null,
    p.furnishing ? propertyLabel("furnishing", p.furnishing) : null,
    p.possession === "ready" ? "Ready to move" : p.possession === "under_construction" ? "Under construction" : null
  ].filter(Boolean);
  const shareText = [p.title, `${price} · ${[p.locality, p.city].filter(Boolean).join(", ")}`, details.join(" · "), site && p.is_public ? `More: ${site}` : null]
    .filter(Boolean)
    .join("\n");

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={{ gap: 4 }}>
        <Text style={styles.h1}>{p.title}</Text>
        <Text style={{ fontSize: 20, fontWeight: "700", color: colors.brand }}>{price}</Text>
        <Text style={styles.muted}>
          {[p.locality, p.city].filter(Boolean).join(", ")} · {propertyLabel("type", p.property_type)}
        </Text>
        <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
          <StatusPill status={p.status} label={propertyLabel("status", p.status)} />
        </View>
      </View>
      {details.length ? <Text style={{ color: colors.foreground }}>{details.join(" · ")}</Text> : null}
      {p.description ? <Text style={{ color: colors.foreground }}>{p.description}</Text> : null}

      <Button title="Share on WhatsApp" icon="logo-whatsapp" variant="whatsapp" onPress={() => Linking.openURL(`https://wa.me/?text=${encodeURIComponent(shareText)}`)} />

      <SectionTitle title="Matching buyers" count={matches.length} />
      {matches.length === 0 ? (
        <Text style={styles.muted}>No open lead&apos;s requirement fits this listing yet.</Text>
      ) : (
        <Card style={{ padding: 0, gap: 0 }}>
          {matches.map((m) => (
            <View key={m.id} style={[styles.row, { borderRadius: 0 }]}>
              <Text style={[styles.rowTitle, { flex: 1 }]} onPress={() => openLead(m.id)}>
                {m.full_name}
                <Text style={styles.rowSub}>  {labelFor("status", m.status)}</Text>
              </Text>
              <Button
                title="Send"
                variant="secondary"
                onPress={() => openWhatsApp(m.phone, `Hi ${m.full_name.split(" ")[0]}, I have a listing that fits what you're looking for:\n\n${shareText}`)}
              />
              <ContactIcons lead={m} />
            </View>
          ))}
        </Card>
      )}
    </ScrollView>
  );
}
