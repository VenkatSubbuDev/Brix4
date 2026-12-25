import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Switch, Text, View } from "react-native";
import { FormScroll } from "../../components/FormScroll";
import { LinkGroup, LinkRow } from "../../components/LinkRows";
import { Button, Card, ErrorText, Field, Icon, colors, styles } from "../../components/ui";
import { getContactDetails } from "../../lib/buyer";
import { monthLabel, trendSeries, type TrendSeries } from "../../lib/buyer-logic";
import { getAreaReviews, getLocalities, getTrend, sendAreaReview, type PlaceStats, type TrendPoint } from "../../lib/places";
import { formatDate, formatINR } from "../../lib/shared";
import { useSession } from "../../lib/session";
import { Tile, Tiles, ToolHeader } from "../tools/common";

type Reviews = Awaited<ReturnType<typeof getAreaReviews>>;

/** Prices, two-year trend and residents' reviews for a locality, or prices and localities for a whole city. */
export function AreaScreen({
  city,
  locality,
  openArea,
  openHomes,
  signIn
}: {
  city: string;
  locality: string | null;
  openArea: (city: string, locality: string) => void;
  openHomes: (kind: "rent" | "sale") => void;
  signIn: () => void;
}) {
  const [places, setPlaces] = useState<PlaceStats[] | null>(null);
  const [trend, setTrend] = useState<TrendPoint[]>([]);
  const [reviews, setReviews] = useState<Reviews | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadReviews = useCallback(async () => {
    if (locality) setReviews(await getAreaReviews(city, locality));
  }, [city, locality]);

  useEffect(() => {
    Promise.all([getLocalities(city).then(setPlaces), getTrend(city, locality).then(setTrend), loadReviews()]).catch(() =>
      setError("Couldn't load this area. Check your internet and try again.")
    );
  }, [city, locality, loadReviews]);

  const name = locality ?? city;
  if (error) return <View style={styles.content}><ErrorText message={error} /></View>;
  if (!places) return <ActivityIndicator style={{ marginTop: 40 }} color={colors.brand} />;

  const here = locality ? places.find((p) => p.locality.toLowerCase() === locality.toLowerCase()) : null;
  const forRent = locality ? (here?.for_rent ?? 0) : places.reduce((n, p) => n + p.for_rent, 0);
  const forSale = locality ? (here?.for_sale ?? 0) : places.reduce((n, p) => n + p.for_sale, 0);
  const rent = trendSeries(trend, "rent");
  const sale = trendSeries(trend, "sale");

  return (
    <FormScroll style={styles.screen} contentContainerStyle={styles.content}>
      <ToolHeader title={name} sub={locality ? `${city} · prices and reviews` : "Prices and localities"} />
      <Tiles>
        <Tile label="Homes for rent" value={forRent} />
        <Tile label="Homes for sale" value={forSale} />
        {here?.median_rent ? <Tile label="Typical rent" value={`${formatINR(here.median_rent)}/mo`} /> : null}
        {here?.sale_price_per_sqft ? <Tile label="Typical price" value={`${formatINR(here.sale_price_per_sqft)}/sq ft`} /> : null}
      </Tiles>
      {forRent ? <Button title={`See homes for rent in ${name}`} onPress={() => openHomes("rent")} /> : null}
      {forSale ? <Button title={`See homes for sale in ${name}`} variant={forRent ? "secondary" : "primary"} onPress={() => openHomes("sale")} /> : null}

      <Text style={styles.sectionTitle}>Price trend</Text>
      {rent || sale ? (
        <>
          {rent ? <TrendCard title="Typical monthly rent" unit="/mo" series={rent} /> : null}
          {sale ? <TrendCard title="Typical sale price" unit="/sq ft" series={sale} /> : null}
        </>
      ) : (
        <Card>
          <Text style={styles.muted}>Not enough homes yet to show a trend. It appears once there are at least 3 a month for two months.</Text>
        </Card>
      )}
      <Text style={[styles.rowSub, { fontSize: 12 }]}>Middle value of homes listed on Brix4. Not a valuation.</Text>

      {locality ? (
        <>
          <Text style={styles.sectionTitle}>What people say about {locality}</Text>
          {reviews?.scores ? (
            <Card>
              <Score label="Overall" value={reviews.scores.overall} />
              <Score label="Getting around" value={reviews.scores.connectivity} />
              <Score label="Safety" value={reviews.scores.safety} />
              <Score label="Shops, schools, hospitals" value={reviews.scores.amenities} />
              <Text style={[styles.rowSub, { fontSize: 12 }]}>
                From {reviews.scores.total} {reviews.scores.total === 1 ? "review" : "reviews"}
              </Text>
            </Card>
          ) : (
            <Text style={styles.muted}>No reviews yet. Know the area? Be the first to rate it.</Text>
          )}
          {reviews?.reviews.map((r, i) => (
            <Card key={i}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                <Text style={styles.rowTitle}>{r.reviewer}</Text>
                <Stars value={r.rating} />
              </View>
              <Text style={styles.rowSub}>{[r.lives_here ? "Lives or works here" : null, formatDate(r.created_at)].filter(Boolean).join(" · ")}</Text>
              {r.comment ? <Text style={{ color: colors.foreground, lineHeight: 20 }}>{r.comment}</Text> : null}
            </Card>
          ))}
          <ReviewForm city={city} locality={locality} signIn={signIn} onSaved={() => loadReviews().catch(() => {})} />
        </>
      ) : places.length ? (
        <LinkGroup title={`Localities in ${city}`}>
          {places.map((p, i) => (
            <LinkRow
              key={p.locality}
              icon="location-outline"
              label={p.locality}
              sub={
                [
                  p.median_rent ? `Rent ${formatINR(p.median_rent)}/mo` : null,
                  p.sale_price_per_sqft ? `Buy ${formatINR(p.sale_price_per_sqft)}/sq ft` : null,
                  `${p.listings} ${p.listings === 1 ? "home" : "homes"}`
                ]
                  .filter(Boolean)
                  .join(" · ")
              }
              onPress={() => openArea(city, p.locality)}
              last={i === places.length - 1}
            />
          ))}
        </LinkGroup>
      ) : null}
    </FormScroll>
  );
}

function TrendCard({ title, unit, series }: { title: string; unit: string; series: TrendSeries }) {
  const { bars, first, last, change } = series;
  return (
    <Card>
      <View style={{ gap: 2 }}>
        <Text style={styles.label}>{title}</Text>
        <Text style={{ fontSize: 18, fontWeight: "700", color: colors.foreground }}>
          {formatINR(last.value)}
          {unit}
        </Text>
        <Text style={styles.rowSub}>
          Homes added in {monthLabel(last.month)}
          {change === 0 ? ` · same as ${monthLabel(first.month)}` : ` · ${change > 0 ? "up" : "down"} ${Math.abs(change)}% since ${monthLabel(first.month)}`}
        </Text>
      </View>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${title}: ${formatINR(first.value)} in ${monthLabel(first.month)}, ${formatINR(last.value)} in ${monthLabel(last.month)}`}
        style={{ flexDirection: "row", alignItems: "flex-end", height: 96, gap: 3, borderBottomWidth: 1, borderBottomColor: colors.border }}
      >
        {bars.map((b) => (
          <View key={b.month} style={{ flex: 1, maxWidth: 28, height: `${b.share * 100}%`, backgroundColor: colors.brand, borderTopLeftRadius: 3, borderTopRightRadius: 3 }} />
        ))}
      </View>
    </Card>
  );
}

function Score({ label, value }: { label: string; value: number | null }) {
  if (!value) return null;
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
      <Text style={styles.muted}>{label}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Text style={{ color: colors.foreground, fontWeight: "600" }}>{value}</Text>
        <Stars value={value} />
      </View>
    </View>
  );
}

function Stars({ value }: { value: number }) {
  return (
    <View style={{ flexDirection: "row" }} accessible accessibilityLabel={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Icon key={n} name={n <= Math.round(value) ? "star" : "star-outline"} size={14} color={colors.accentStrong} />
      ))}
    </View>
  );
}

function StarPicker({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
      <Text style={{ color: colors.foreground, fontSize: 14, flexShrink: 1 }}>{label}</Text>
      <View style={{ flexDirection: "row" }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} onPress={() => onChange(n)} accessibilityRole="button" accessibilityState={{ selected: n === value }} accessibilityLabel={`${label}: ${n} out of 5`} style={{ padding: 6 }}>
            <Icon name={n <= value ? "star" : "star-outline"} size={24} color={colors.accentStrong} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function ReviewForm({ city, locality, signIn, onSaved }: { city: string; locality: string; signIn: () => void; onSaved: () => void }) {
  const { session } = useSession();
  const userId = session?.user.id;
  const [scores, setScores] = useState({ rating: 0, connectivity: 0, safety: 0, amenities: 0 });
  const [name, setName] = useState("");
  const [comment, setComment] = useState("");
  const [livesHere, setLivesHere] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (userId) getContactDetails(userId).then((d) => setName((n) => n || d.name)).catch(() => {});
  }, [userId]);

  if (!session) return <Button title={`Sign in to rate ${locality}`} icon="star-outline" variant="secondary" onPress={signIn} />;
  if (saved) return <Card><Text style={{ color: "#047857" }}>Thanks! Your review is saved.</Text></Card>;

  async function send() {
    setBusy(true);
    const err = await sendAreaReview(city, locality, { ...scores, name, comment, livesHere });
    setBusy(false);
    setError(err);
    if (err) return;
    setSaved(true);
    onSaved();
  }

  const pick = (key: keyof typeof scores) => (n: number) => setScores((s) => ({ ...s, [key]: n }));
  return (
    <Card>
      <Text style={styles.rowTitle}>Rate {locality}</Text>
      <StarPicker label="Overall" value={scores.rating} onChange={pick("rating")} />
      <StarPicker label="Getting around" value={scores.connectivity} onChange={pick("connectivity")} />
      <StarPicker label="Safety" value={scores.safety} onChange={pick("safety")} />
      <StarPicker label="Shops, schools, hospitals" value={scores.amenities} onChange={pick("amenities")} />
      <Field label="Your name" hint="Shown as your first name and last initial." value={name} onChangeText={setName} autoComplete="name" />
      <Field label="What's it like to live here? (optional)" value={comment} onChangeText={setComment} multiline />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={{ color: colors.foreground, fontSize: 14 }}>I live or work here</Text>
        <Switch value={livesHere} onValueChange={setLivesHere} trackColor={{ true: colors.brand }} accessibilityLabel="I live or work here" />
      </View>
      <ErrorText message={error} />
      <Button title="Post review" onPress={send} loading={busy} />
    </Card>
  );
}
