import { useEffect, useState } from "react";
import { Image, Pressable, ScrollView, Switch, Text, View } from "react-native";
import { FreeFromPicker } from "../components/Availability";
import { FormScroll } from "../components/FormScroll";
import { SelectField } from "../components/SelectField";
import { Button, Chip, ChipRow, ErrorText, Field, colors, styles } from "../components/ui";
import { createProperty, getOrgProfile } from "../lib/data";
import { MAX_PHOTOS, addListingPhotos, choosePhotos, currentLocation } from "../lib/device";
import {
  INDIA_STATES,
  LISTING_PROPERTY_TYPES,
  PG_FOR,
  ROOM_SHARING,
  canonicalCity,
  citySuggestions,
  districtForCity,
  districtsOf,
  formatINR,
  isSharedLiving,
  matchDistrict,
  parseIndianAmount,
  stateByName,
  stateForCity,
  townsOf
} from "../lib/shared";
import { useSession } from "../lib/session";

const BHK = ["1", "2", "3", "4", "5+"];
const NO_BHK = new Set(["plot", "commercial_office", "commercial_shop", "warehouse", "agricultural_land", "pg_hostel"]);

/**
 * Add a listing from the phone, standing at the property: location from GPS, photos from the camera.
 * With ownerOrgId, a private owner posts their own property on brix4.com.
 */
export function AddPropertyScreen({ onCreated, ownerOrgId }: { onCreated: (id: string) => void; ownerOrgId?: string }) {
  const { org: agency } = useSession();
  const orgId = ownerOrgId ?? agency?.orgId;
  const [kind, setKind] = useState<"sale" | "rent">("rent");
  const [type, setType] = useState<string>("apartment");
  const [bhk, setBhk] = useState<string | null>(null);
  const [pgFor, setPgFor] = useState<string | null>(null);
  const [sharing, setSharing] = useState<number[]>([]);
  const [meals, setMeals] = useState<boolean | null>(null);
  const [price, setPrice] = useState("");
  const [area, setArea] = useState("");
  const [title, setTitle] = useState("");
  const [locality, setLocality] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [district, setDistrict] = useState("");
  const [freeFrom, setFreeFrom] = useState<string | null>(null);
  const [pin, setPin] = useState<{ latitude: number; longitude: number } | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [ownerName, setOwnerName] = useState("");
  const [ownerPhone, setOwnerPhone] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [busy, setBusy] = useState<null | "location" | "photos" | "save">(null);
  const [error, setError] = useState<string | null>(null);

  // Start from the agency's city.
  useEffect(() => {
    if (!orgId) return;
    getOrgProfile(orgId)
      .then((p) => {
        if (p?.city) setCity((c) => c || p.city!);
        const home = stateByName(p?.state) ?? stateForCity(p?.city ?? "");
        if (home) setState((s) => s || home.name);
        if (home && p?.city) setDistrict((d) => d || districtForCity(home.code, p.city!) || "");
      })
      .catch(() => {});
  }, [orgId]);

  const parsedPrice = parseIndianAmount(price);
  const shared = isSharedLiving(type);
  const needsBhk = !NO_BHK.has(type);
  const typeLabel = LISTING_PROPERTY_TYPES.find((t) => t.value === type)?.label ?? "Property";
  const autoTitle = [needsBhk && bhk ? `${bhk} BHK` : "", typeLabel, locality.trim() ? `in ${locality.trim()}` : ""]
    .filter(Boolean)
    .join(" ");

  const code = stateByName(state)?.code;
  const towns = district ? townsOf(code, district) : citySuggestions(state || null);

  function pickState(name: string) {
    if (name === state) return;
    setState(name);
    setDistrict("");
    setCity("");
  }

  function pickDistrict(name: string) {
    setDistrict(name);
    const list = townsOf(code, name);
    setCity((c) => (list.includes(c) ? c : list.length === 1 ? list[0] : ""));
  }

  function pickCity(raw: string) {
    const clean = canonicalCity(raw);
    setCity(clean);
    const home = state ? stateByName(state) : stateForCity(clean);
    if (home && !state) setState(home.name);
    if (!district) setDistrict(districtForCity(home?.code, clean) ?? "");
  }

  async function useMyLocation() {
    setError(null);
    setBusy("location");
    try {
      const here = await currentLocation();
      if (!here) return;
      setPin({ latitude: here.latitude, longitude: here.longitude });
      if (here.locality) setLocality(here.locality);
      const town = here.city ? canonicalCity(here.city) : "";
      const s = stateByName(here.region) ?? stateForCity(town);
      if (s) {
        setState(s.name);
        setDistrict(matchDistrict(s.code, here.district) ?? districtForCity(s.code, town) ?? "");
        setCity(town);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function addPhotos(source: "camera" | "gallery") {
    setError(null);
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) return setError(`A listing can have up to ${MAX_PHOTOS} photos.`);
    setBusy("photos");
    try {
      const picked = await choosePhotos(source, room);
      setPhotos((p) => [...p, ...picked].slice(0, MAX_PHOTOS));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    if (!orgId) return;
    setError(null);
    if (!parsedPrice) return setError(kind === "rent" ? `Enter the rent per month, like ${shared ? "8000" : "25000"}.` : "Enter the price, like 85 L or 1.2 Cr.");
    const cleanCity = canonicalCity(city);
    if (!cleanCity) return setError("Enter the city.");
    const areaNum = area.trim() ? Number.parseInt(area, 10) : null;
    if (areaNum !== null && (!Number.isFinite(areaNum) || areaNum <= 0)) return setError("Area should be in sq ft, like 1250.");
    setBusy("save");
    const res = await createProperty(
      orgId,
      {
        title: title.trim() || autoTitle,
        property_type: type,
        listing_kind: kind,
        price: parsedPrice,
        city: cleanCity,
        state: stateByName(state)?.name ?? stateForCity(cleanCity)?.name ?? null,
        district: district || null,
        available_from: freeFrom,
        locality: locality.trim() || null,
        bedrooms: needsBhk && bhk ? Number.parseInt(bhk, 10) : null,
        area_sqft: areaNum,
        pg_for: shared ? pgFor : null,
        room_sharing: shared && sharing.length ? [...sharing].sort() : null,
        meals_included: shared ? meals : null,
        is_public: isPublic,
        latitude: pin?.latitude ?? null,
        longitude: pin?.longitude ?? null
      },
      { owner_name: ownerName.trim() || null, owner_phone: ownerPhone.trim() || null },
      ownerOrgId ? "Hide or remove another listing on brix4.com first." : undefined
    );
    if (!res.id) {
      setBusy(null);
      return setError(res.error ?? "Couldn't save the listing.");
    }
    if (photos.length) {
      try {
        await addListingPhotos(orgId, res.id, [], photos);
      } catch (e) {
        setBusy(null);
        setError(`Listing saved, but photos didn't upload: ${(e as Error).message}. Add them from the listing.`);
        return onCreated(res.id);
      }
    }
    setBusy(null);
    if (res.error) setError(res.error);
    onCreated(res.id);
  }

  return (
    <FormScroll style={styles.screen} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}>
        <Text style={styles.h1}>{ownerOrgId ? "Post your property" : "Add listing"}</Text>

        <ChipRow>
          <Chip label="For rent" selected={kind === "rent"} onPress={() => setKind("rent")} />
          <Chip label="For sale" selected={kind === "sale"} onPress={() => setKind("sale")} />
        </ChipRow>

        <Text style={styles.label}>Type</Text>
        <ChipRow>
          {LISTING_PROPERTY_TYPES.map((t) => (
            <Chip key={t.value} label={t.label} selected={type === t.value} onPress={() => {
              setType(t.value);
              if (isSharedLiving(t.value)) setKind("rent");
            }} />
          ))}
        </ChipRow>

        {needsBhk ? (
          <>
            <Text style={styles.label}>{shared ? "BHK of the flat" : "BHK"}</Text>
            <ChipRow>
              {BHK.map((b) => (
                <Chip key={b} label={b} selected={bhk === b} onPress={() => setBhk(bhk === b ? null : b)} />
              ))}
            </ChipRow>
          </>
        ) : null}

        {shared ? (
          <>
            <Text style={styles.label}>Who it's for</Text>
            <ChipRow>
              {PG_FOR.map((o) => (
                <Chip key={o.value} label={o.label} selected={pgFor === o.value} onPress={() => setPgFor(pgFor === o.value ? null : o.value)} />
              ))}
            </ChipRow>
            <Text style={styles.label}>Rooms you offer</Text>
            <ChipRow>
              {ROOM_SHARING.map((o) => (
                <Chip
                  key={o.value}
                  label={o.label}
                  selected={sharing.includes(o.value)}
                  onPress={() => setSharing((s) => (s.includes(o.value) ? s.filter((x) => x !== o.value) : [...s, o.value]))}
                />
              ))}
            </ChipRow>
            <Text style={styles.label}>Meals</Text>
            <ChipRow>
              <Chip label="Included" selected={meals === true} onPress={() => setMeals(meals === true ? null : true)} />
              <Chip label="Not included" selected={meals === false} onPress={() => setMeals(meals === false ? null : false)} />
            </ChipRow>
          </>
        ) : null}

        <Field
          label={kind === "sale" ? "Price" : type === "pg_hostel" ? "Rent per bed, per month (lowest)" : shared ? "Rent per person, per month" : "Rent per month"}
          placeholder={kind === "rent" ? (shared ? "8000" : "25000") : "85 L or 1.2 Cr"}
          value={price}
          onChangeText={setPrice}
          keyboardType="default"
        />
        {parsedPrice ? <Text style={[styles.muted, { marginTop: -8 }]}>{formatINR(parsedPrice)}</Text> : null}
        <Field label="Area (sq ft)" placeholder="1250" value={area} onChangeText={setArea} keyboardType="number-pad" />

        <Text style={styles.label}>When is it free?</Text>
        <FreeFromPicker value={freeFrom} onChange={setFreeFrom} nowLabel="Free now" />

        <View style={[styles.card, { gap: 12 }]}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={{ fontWeight: "700", fontSize: 15, color: colors.foreground }}>Location</Text>
            {pin ? (
              <Text style={{ color: colors.whatsapp, fontSize: 12, fontWeight: "600" }}>Pinned on map</Text>
            ) : null}
          </View>
          <Button
            title={pin ? "Update from my location" : "Use my location (I'm at the property)"}
            icon="locate-outline"
            variant="secondary"
            loading={busy === "location"}
            onPress={useMyLocation}
          />
          <SelectField label="Country" value="India" placeholder="India" options={["India"]} onChange={() => {}} />
          <SelectField label="State" value={state} placeholder="Choose state" options={INDIA_STATES.map((s) => s.name)} onChange={pickState} />
          <SelectField label="District" value={district} placeholder={state ? "Choose district" : "Choose the state first"} options={districtsOf(code)} onChange={pickDistrict} disabled={!state} />
          <SelectField label="City or town" value={city} placeholder={state ? "Choose or type the town" : "Choose the state first"} options={towns} onChange={pickCity} disabled={!state} allowOther />
          <Field label="Locality / area" placeholder="Whitefield" value={locality} onChangeText={setLocality} hint="Buyers see the metro, schools and hospitals near it. Pinning the location makes the distances exact." />
        </View>

        <View style={[styles.card, { gap: 10 }]}>
          <Text style={{ fontWeight: "700", fontSize: 15, color: colors.foreground }}>
            Photos <Text style={styles.muted}>({photos.length}/{MAX_PHOTOS}) · the first is the cover</Text>
          </Text>
          {photos.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {photos.map((b64, i) => (
                <Pressable key={i} onLongPress={() => setPhotos((p) => p.filter((_, j) => j !== i))} accessibilityHint="Long-press to remove">
                  <Image source={{ uri: `data:image/jpeg;base64,${b64}` }} style={{ width: 96, height: 72, borderRadius: 8 }} />
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Button title="Take photo" icon="camera-outline" variant="secondary" loading={busy === "photos"} onPress={() => addPhotos("camera")} />
            </View>
            <View style={{ flex: 1 }}>
              <Button title="Gallery" icon="images-outline" variant="secondary" onPress={() => addPhotos("gallery")} />
            </View>
          </View>
          {photos.length ? <Text style={[styles.muted, { fontSize: 12 }]}>Long-press a photo to remove it.</Text> : null}
        </View>

        <Field label="Title (optional)" placeholder={autoTitle} value={title} onChangeText={setTitle} />

        {ownerOrgId ? null : (
        <View style={[styles.card, { gap: 10 }]}>
          <Text style={{ fontWeight: "700", fontSize: 15, color: colors.foreground }}>Owner (only your team sees this)</Text>
          <Field label="Owner name" placeholder="Owner's full name" value={ownerName} onChangeText={setOwnerName} autoCapitalize="words" />
          <Field label="Owner mobile number" placeholder="10-digit mobile number" value={ownerPhone} onChangeText={setOwnerPhone} keyboardType="phone-pad" />
        </View>
        )}

        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={{ fontSize: 15, color: colors.foreground, flex: 1 }}>{ownerOrgId ? "Show on brix4.com" : "Show on my website and brix4.com"}</Text>
          <Switch value={isPublic} onValueChange={setIsPublic} trackColor={{ true: colors.brand }} />
        </View>

        <ErrorText message={error} />
        <Button title={busy === "save" ? "Saving…" : ownerOrgId ? "Post property" : "Save listing"} onPress={save} loading={busy === "save"} />
    </FormScroll>
  );
}
