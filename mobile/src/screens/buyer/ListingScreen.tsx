import { useEffect, useState } from "react";
import { ActivityIndicator, Dimensions, Image, Linking, ScrollView, Share, Text, View } from "react-native";
import { AdCard } from "../../components/AdCard";
import { BookVisit } from "../../components/BookVisit";
import { FormScroll } from "../../components/FormScroll";
import { LinkGroup, LinkRow } from "../../components/LinkRows";
import { NearbyPlaces } from "../../components/NearbyPlaces";
import { listingFacts, listingPrice } from "../../components/ListingCard";
import { Button, Card, ContactBar, ErrorText, Field, Icon, colors, openWhatsApp, styles } from "../../components/ui";
import { linkTap, sponsoredFor, type SponsoredAd } from "../../lib/ads";
import { getContactDetails, recordContact, recordView, type ContactDetails } from "../../lib/buyer";
import { getListing, sendEnquiry, type ListingDetail } from "../../lib/portal";
import { availableFromLabel, formatDate, formatINR, propertyLabel, roomFacts } from "../../lib/shared";
import { useSession } from "../../lib/session";
import { webUrl } from "../../lib/web";

const WIDTH = Dimensions.get("window").width;

/** One listing for home seekers: photos, price, details, and call / WhatsApp / enquiry. */
export function ListingScreen({
  id,
  saved,
  toggleSave,
  signIn,
  askDetails,
  compare,
  toggleCompare,
  openCompare,
  openArea,
  openChat,
  openListing
}: {
  id: string;
  saved: boolean;
  toggleSave: () => void;
  signIn: () => void;
  /** Opens the name and number page, then comes back here. */
  askDetails: () => void;
  /** Homes picked to compare. */
  compare: string[];
  toggleCompare: () => void;
  openCompare: () => void;
  openArea: (city: string, locality: string | null) => void;
  openChat: (listing: { id: string; title: string }, details: ContactDetails) => void;
  openListing: (id: string) => void;
}) {
  const { session } = useSession();
  const userId = session?.user.id;
  const [details, setDetails] = useState<ContactDetails | null>(null);
  const [l, setL] = useState<ListingDetail | null | undefined>(undefined);
  const [ad, setAd] = useState<SponsoredAd | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    getListing(id)
      .then(setL)
      .catch((e: Error) => setError(e.message));
  }, [id, userId]); // reload after sign-in: signed out, the database returns only the preview

  useEffect(() => {
    if (!userId) return;
    recordView(id).catch(() => {});
    linkTap(id);
    getContactDetails(userId)
      .then((d) => {
        setDetails(d);
        setName((n) => n || d.name);
        setPhone((n) => n || d.phone);
      })
      .catch(() => {});
  }, [id, userId]);

  const city = l?.city;
  const kind = l?.listing_kind;
  useEffect(() => {
    if (city && kind) sponsoredFor({ city, kind }, id).then(setAd);
  }, [id, city, kind]);

  if (error) return <View style={styles.content}><ErrorText message={error} /></View>;
  if (l === undefined) return <ActivityIndicator style={{ marginTop: 40 }} color={colors.brand} />;
  if (l === null) return <View style={styles.content}><Text style={styles.muted}>This property is no longer available.</Text></View>;

  const photos = l.media_urls?.length ? l.media_urls : l.hero_image_url ? [l.hero_image_url] : [];
  const phoneNo = l.agency_whatsapp || l.agency_phone;
  const who = l.posted_by === "owner" ? "owner" : "agent";
  const url = webUrl(`https://brix4.com/property/${l.id}`);
  const comparing = compare.includes(l.id);
  const facts: [string, string | null][] = [
    ["Type", propertyLabel("type", l.property_type)],
    ["Available from", availableFromLabel(l.available_from) ? formatDate(l.available_from) : null],
    ...roomFacts(l),
    ["Bedrooms", l.bedrooms ? `${l.bedrooms} BHK` : null],
    ["Bathrooms", l.bathrooms ? String(l.bathrooms) : null],
    ["Area", l.area_sqft ? `${l.area_sqft} sq ft` : null],
    ["Furnishing", l.furnishing ? propertyLabel("furnishing", l.furnishing) : null],
    ["Facing", l.facing ? propertyLabel("facing", l.facing) : null],
    ["Floor", l.floor_number != null ? String(l.floor_number) : null],
    ["Parking", l.parking ? propertyLabel("parking", l.parking) : null],
    ["Deposit", l.deposit ? formatINR(l.deposit) : null],
    ["Maintenance", l.maintenance_monthly ? `${formatINR(l.maintenance_monthly)}/month` : null],
    ["RERA", l.rera_number]
  ];

  /** The call never waits for the lead to save, or fails with it. */
  function contact(channel: "call" | "whatsapp") {
    if (!l || !phoneNo) return;
    if (details && !(details.name && details.phone)) return askDetails();
    recordContact(l.id, channel).catch(() => {});
    if (channel === "call") Linking.openURL(`tel:${l.agency_phone || phoneNo}`);
    else openWhatsApp(phoneNo, `Hi, I saw "${l.title}" on Brix4 and I'm interested. ${url}`);
  }

  function chat() {
    if (!l || !details) return;
    if (!(details.name && details.phone)) return askDetails();
    openChat({ id: l.id, title: l.title }, details);
  }

  async function enquire() {
    if (!l) return;
    setFormError(null);
    setSending(true);
    const err = await sendEnquiry(l.id, name, phone, message);
    setSending(false);
    if (err) setFormError(err);
    else setSent(true);
  }

  return (
    <FormScroll style={styles.screen} contentContainerStyle={{ paddingBottom: 32, gap: 12 }}>
      {photos.length ? (
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}>
          {photos.map((p) => (
            <Image key={p} source={{ uri: p }} style={{ width: WIDTH, height: 240, backgroundColor: colors.surfaceMuted }} resizeMode="cover" />
          ))}
        </ScrollView>
      ) : (
        <View style={{ height: 160, backgroundColor: colors.surfaceMuted, alignItems: "center", justifyContent: "center" }}>
          <Icon name="image-outline" size={40} color={colors.muted} />
        </View>
      )}

      <View style={{ paddingHorizontal: 16, gap: 4 }}>
        <Text style={{ fontSize: 24, fontWeight: "700", color: colors.foreground }}>{listingPrice(l)}</Text>
        <Text style={[styles.rowTitle, { fontSize: 17 }]}>{l.title}</Text>
        <Text style={styles.rowSub}>{listingFacts(l)}</Text>
        <Text style={styles.rowSub}>{[l.locality, l.city].filter(Boolean).join(", ")}</Text>
        {availableFromLabel(l.available_from) ? <Text style={{ color: "#92400e", fontWeight: "600" }}>{availableFromLabel(l.available_from)}</Text> : null}
        <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
          <View style={{ flex: 1 }}>
            <Button title={saved ? "Saved" : "Save"} icon={saved ? "heart" : "heart-outline"} variant="secondary" onPress={toggleSave} />
          </View>
          <View style={{ flex: 1 }}>
            <Button title="Share" icon="share-social-outline" variant="secondary" onPress={() => Share.share({ message: `${l.title} – ${listingPrice(l)}\n${url}` })} />
          </View>
        </View>
      </View>

      <View style={{ paddingHorizontal: 16 }}>
        <LinkGroup>
          <LinkRow icon="trending-up-outline" label={`Prices and reviews in ${l.locality || l.city}`} onPress={() => openArea(l.city, l.locality)} last={!session} />
          {session ? (
            <LinkRow
              icon={comparing ? "checkmark-circle" : "git-compare-outline"}
              label={comparing ? "Added to compare" : "Add to compare"}
              sub={comparing ? "Tap to remove" : "See up to four homes side by side"}
              onPress={toggleCompare}
              last={compare.length < 2}
            />
          ) : null}
          {session && compare.length >= 2 ? <LinkRow icon="albums-outline" label={`Compare ${compare.length} homes now`} onPress={openCompare} last /> : null}
        </LinkGroup>
      </View>

      {session ? (
      <View style={{ paddingHorizontal: 16, gap: 12 }}>
        <Card>
          <Text style={styles.label}>{l.posted_by === "owner" ? "Posted by the owner" : `Listed by ${l.agency_name}`}</Text>
          <ContactBar onCall={phoneNo ? () => contact("call") : undefined} onWhatsApp={phoneNo ? () => contact("whatsapp") : undefined} onChat={chat} />
          <Text style={[styles.rowSub, { fontSize: 12 }]}>
            When you {phoneNo ? "call, WhatsApp or chat" : "chat"}, the {who} gets your name and number.
          </Text>
        </Card>

        <Card>
          <Text style={styles.label}>Facts</Text>
          {facts
            .filter((f): f is [string, string] => !!f[1] && f[1] !== "—")
            .map(([k, v]) => (
              <View key={k} style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text style={styles.muted}>{k}</Text>
                <Text style={{ color: colors.foreground, fontWeight: "500" }}>{v}</Text>
              </View>
            ))}
        </Card>

        {l.description ? (
          <Card>
            <Text style={styles.label}>About this property</Text>
            <Text style={{ color: colors.foreground, lineHeight: 21 }}>{l.description}</Text>
          </Card>
        ) : null}

        {l.amenities.length ? (
          <Card>
            <Text style={styles.label}>Amenities</Text>
            <Text style={styles.muted}>{l.amenities.map((a) => propertyLabel("amenity", a)).join(" · ")}</Text>
          </Card>
        ) : null}

        <NearbyPlaces listing={l} />

        <BookVisit propertyId={l.id} who={who} details={details} askDetails={askDetails} />

        <Card>
          <Text style={styles.label}>Ask the {who} to call you back</Text>
          {sent ? (
            <Text style={{ color: "#047857" }}>Sent. The {who} will contact you soon.</Text>
          ) : (
            <>
              <Field label="Your name" value={name} onChangeText={setName} autoComplete="name" placeholder="First and last name" />
              <Field label="Mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" placeholder="10-digit mobile number" />
              <Field label="Message (optional)" value={message} onChangeText={setMessage} multiline placeholder="When can I visit?" />
              <ErrorText message={formError} />
              <Button title="Send enquiry" onPress={enquire} loading={sending} />
            </>
          )}
        </Card>
      </View>
      ) : (
        <View style={{ paddingHorizontal: 16 }}>
          <Card>
            <Text style={styles.rowTitle}>Sign in to see this property</Text>
            <Text style={styles.muted}>See all photos, the full details and the {who}&apos;s phone number. It&apos;s free.</Text>
            <Button title="Sign in to continue" icon="log-in-outline" onPress={signIn} />
            <Text style={[styles.rowSub, { fontSize: 12 }]}>
              Brix4 saves the properties you open, for your own account. The {who} gets your name and number only when you contact them.
            </Text>
          </Card>
        </View>
      )}
      {ad ? (
        <View style={{ paddingHorizontal: 16 }}>
          <AdCard ad={ad} openListing={openListing} />
        </View>
      ) : null}
    </FormScroll>
  );
}
