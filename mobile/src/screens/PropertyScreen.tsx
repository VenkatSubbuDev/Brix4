import { useEffect, useState } from "react";
import { Alert, Image, Linking, Pressable, ScrollView, Text, View } from "react-native";
import { AvailabilityButtons } from "../components/Availability";
import { ShareSheet } from "../components/ShareSheet";
import { Button, Card, Centered, ContactIcons, ErrorText, LeadRow, SectionTitle, StatusPill, colors, openWhatsApp, styles } from "../components/ui";
import { DetailSkeleton } from "../components/Skeleton";
import { getListingLeads, getMatchingLeads, getOrgProfile, getProperty, siteUrl } from "../lib/data";
import { MAX_PHOTOS, addListingPhotos, choosePhotos, currentLocation, removeListingPhoto, saveListingLocation } from "../lib/device";
import { mapsUrl } from "../lib/logic";
import { availabilityState, availableFromLabel, formatINR, labelFor, priceUnit, propertyLabel, roomLine } from "../lib/shared";
import { useSession } from "../lib/session";
import type { LeadListItem, Property } from "../lib/types";

type Match = Awaited<ReturnType<typeof getMatchingLeads>>[number];

export function PropertyScreen({ id, openLead, onChanged }: { id: string; openLead: (id: string) => void; onChanged: () => void }) {
  const { org, session } = useSession();
  const [p, setP] = useState<Property | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [leads, setLeads] = useState<LeadListItem[] | null>(null);
  const [site, setSite] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"photos" | "location" | null>(null);
  const [shareTo, setShareTo] = useState<Match | null>(null);

  const [version, setVersion] = useState(0); // bumped to read the listing again after a change

  useEffect(() => {
    if (!org) return;
    (async () => {
      try {
        const [property, profile] = await Promise.all([getProperty(org.orgId, id), getOrgProfile(org.orgId)]);
        setP(property);
        if (profile?.slug) setSite(siteUrl(profile.slug));
        if (!property) return;
        const [asked, fits] = await Promise.all([getListingLeads(org.orgId, id), getMatchingLeads(org.orgId, property)]);
        setLeads(asked);
        setMatches(fits);
      } catch (e) {
        setError((e as Error).message);
      }
    })();
  }, [org, id, version]);

  async function addPhotos(source: "camera" | "gallery") {
    if (!org || !p) return;
    const photos = p.media_urls ?? [];
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) return Alert.alert("Photo limit reached", `A listing can have up to ${MAX_PHOTOS} photos. Remove one to add another.`);
    setError(null);
    try {
      const picked = await choosePhotos(source, room);
      if (!picked.length) return;
      setBusy("photos");
      const urls = await addListingPhotos(org.orgId, p.id, photos, picked.slice(0, room));
      setP({ ...p, media_urls: urls });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  function confirmRemove(url: string) {
    if (!org || !p) return;
    Alert.alert("Remove this photo?", "It will be removed from the listing and your site.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          try {
            const urls = await removeListingPhoto(org.orgId, p.id, p.media_urls ?? [], url);
            setP({ ...p, media_urls: urls });
          } catch (e) {
            setError((e as Error).message);
          }
        }
      }
    ]);
  }

  async function pinLocation() {
    if (!org || !p) return;
    setError(null);
    setBusy("location");
    try {
      const here = await currentLocation();
      if (!here) return;
      await saveListingLocation(org.orgId, p.id, here.latitude, here.longitude);
      setP({ ...p, latitude: here.latitude, longitude: here.longitude });
      Alert.alert("Location saved", here.locality ? `Pinned near ${here.locality}.` : "This listing is now on the map.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  if (!p) return error ? <Centered><ErrorText message={error} /></Centered> : <DetailSkeleton />;

  const price = `${formatINR(p.price)}${priceUnit(p)}`;
  const details = [
    roomLine(p) || null,
    p.bedrooms ? `${p.bedrooms} BHK` : null,
    p.area_sqft ? `${p.area_sqft} sq ft` : null,
    p.furnishing ? propertyLabel("furnishing", p.furnishing) : null,
    p.possession === "ready" ? "Ready to move" : p.possession === "under_construction" ? "Under construction" : null
  ].filter(Boolean);
  const map = p.latitude != null && p.longitude != null ? mapsUrl(p.latitude, p.longitude) : null;
  const photos = p.media_urls ?? [];
  const shareText = [
    p.title,
    `${price} · ${[p.locality, p.city].filter(Boolean).join(", ")}`,
    details.join(" · "),
    p.status === "available" ? availableFromLabel(p.available_from) : null,
    map ? `Location: ${map}` : null,
    photos[0] ? `Photo: ${photos[0]}` : null,
    site && p.is_public ? `More: ${site}` : null
  ]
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
      {org && availabilityState(p).choices.length ? (
        <Card>
          <Text style={styles.label}>{availabilityState(p).label}</Text>
          <AvailabilityButtons orgId={org.orgId} id={p.id} listing={p} onChanged={() => { setVersion((v) => v + 1); onChanged(); }} />
        </Card>
      ) : null}
      {details.length ? <Text style={{ color: colors.foreground }}>{details.join(" · ")}</Text> : null}
      {p.description ? <Text style={{ color: colors.foreground }}>{p.description}</Text> : null}

      <SectionTitle title="Leads for this listing" count={leads?.length} />
      {!leads ? null : leads.length === 0 ? (
        <Text style={styles.muted}>Nobody has asked about this listing yet. Enquiries, chats and site visits show up here.</Text>
      ) : (
        <Card style={{ padding: 0, gap: 0, overflow: "hidden" }}>
          {leads.map((l) => (
            <LeadRow key={l.id} lead={l} onPress={() => openLead(l.id)} />
          ))}
        </Card>
      )}

      <SectionTitle title="Photos" count={photos.length} />
      {photos.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {photos.map((url, i) => (
            <Pressable key={url} onLongPress={() => confirmRemove(url)} accessibilityLabel={`Photo ${i + 1}. Long press to remove.`}>
              <Image source={{ uri: url }} style={{ width: 140, height: 105, borderRadius: 10, backgroundColor: colors.border }} />
              {i === 0 ? <Text style={[styles.muted, { fontSize: 11, marginTop: 2 }]}>Cover photo</Text> : null}
            </Pressable>
          ))}
        </ScrollView>
      ) : (
        <Text style={styles.muted}>No photos yet. Listings with photos get more enquiries.</Text>
      )}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button title="Take photo" icon="camera-outline" variant="secondary" loading={busy === "photos"} onPress={() => addPhotos("camera")} />
        </View>
        <View style={{ flex: 1 }}>
          <Button title="From gallery" icon="images-outline" variant="secondary" disabled={busy === "photos"} onPress={() => addPhotos("gallery")} />
        </View>
      </View>
      {photos.length ? <Text style={[styles.muted, { fontSize: 12 }]}>Long-press a photo to remove it.</Text> : null}

      <SectionTitle title="Location" />
      {map ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button title="Open in Maps" icon="map-outline" variant="secondary" onPress={() => Linking.openURL(map)} />
          </View>
          <View style={{ flex: 1 }}>
            <Button title="Update" icon="locate-outline" variant="secondary" loading={busy === "location"} onPress={pinLocation} />
          </View>
        </View>
      ) : (
        <Button title="Save location (I'm at the property)" icon="locate-outline" variant="secondary" loading={busy === "location"} onPress={pinLocation} />
      )}
      <ErrorText message={error} />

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
              <Button title="Send" variant="secondary" disabled={!m.phone} onPress={() => setShareTo(m)} />
              <ContactIcons lead={m} />
            </View>
          ))}
        </Card>
      )}
      {shareTo && org && session ? (
        <ShareSheet
          visible
          onClose={() => setShareTo(null)}
          orgId={org.orgId}
          orgName={org.orgName}
          userId={session.user.id}
          lead={shareTo}
          requirement={shareTo.requirement}
          listings={[p]}
          initialListingId={p.id}
        />
      ) : null}
    </ScrollView>
  );
}
