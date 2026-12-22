import { useEffect, useMemo, useState } from "react";
import { Modal, Pressable, Text, TextInput, View } from "react-native";
import { getOrgProfile, getProfileName, getTemplates, logInteraction, siteUrl } from "../lib/data";
import {
  SHARE_TEMPLATES,
  describeListing,
  fillTemplate,
  formatINR,
  lookingFor,
  type MatchableRequirement,
  type MessageTemplate
} from "../lib/shared";
import { webUrl } from "../lib/web";
import { FormScroll, useKeyboardHeight } from "./FormScroll";
import { Button, Chip, ChipRow, ErrorText, Icon, colors, openWhatsApp, styles } from "./ui";

export type ShareListing = { id: string; title: string; price: number; listing_kind: "sale" | "rent"; locality: string | null; is_public?: boolean };

/** Public link for a listing on brix4.com (only public, available listings open for buyers). */
export const listingLink = (p: ShareListing) => (p.is_public === false ? null : webUrl(`https://brix4.com/property/${p.id}`));

/**
 * WhatsApp a lead with a ready message: pick a template (listing shares first, then the agency's own),
 * pick the listing, edit the text, open WhatsApp. Every send is logged on the lead's timeline with the listing.
 */
export function ShareSheet({
  visible,
  onClose,
  orgId,
  orgName,
  userId,
  lead,
  requirement,
  listings,
  initialListingId,
  onLogged
}: {
  visible: boolean;
  onClose: () => void;
  orgId: string;
  orgName: string;
  userId: string;
  lead: { id: string; full_name: string; phone: string | null };
  requirement: MatchableRequirement | null;
  listings: ShareListing[];
  initialListingId?: string | null;
  onLogged?: () => void;
}) {
  const keyboard = useKeyboardHeight();
  const [saved, setSaved] = useState<MessageTemplate[]>([]);
  const [ctx, setCtx] = useState<{ agent: string; site: string | null }>({ agent: "", site: null });
  const [templateId, setTemplateId] = useState(SHARE_TEMPLATES[0].id);
  const [listingId, setListingId] = useState<string | null>(initialListingId ?? listings[0]?.id ?? null);
  const [text, setText] = useState("");
  const [edited, setEdited] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    Promise.all([getTemplates(orgId), getProfileName(userId), getOrgProfile(orgId)]).then(([t, name, profile]) => {
      setSaved(t);
      setCtx({ agent: (name ?? orgName).split(" ")[0], site: profile?.slug ? siteUrl(profile.slug) : null });
    });
  }, [visible, orgId, userId, orgName]);

  useEffect(() => {
    if (visible) setListingId(initialListingId ?? listings[0]?.id ?? null);
  }, [visible, initialListingId, listings]);

  const templates = useMemo(() => [...(listings.length ? SHARE_TEMPLATES : []), ...saved], [listings.length, saved]);
  const template = templates.find((t) => t.id === templateId) ?? templates[0];
  const listing = listings.find((l) => l.id === listingId) ?? null;

  // Refill the message when the template or listing changes, unless the broker has typed over it.
  useEffect(() => {
    if (!template || edited) return;
    setText(
      fillTemplate(template.body, {
        name: lead.full_name.split(" ")[0],
        agent: ctx.agent,
        agency: orgName,
        looking_for: lookingFor(requirement),
        listing: listing ? describeListing(listing, formatINR) : null,
        property: listing?.title,
        link: listing ? (listingLink(listing) ?? ctx.site) : ctx.site,
        site: ctx.site
      })
    );
  }, [template, listing, ctx, lead.full_name, orgName, requirement, edited]);

  async function send() {
    if (!text.trim()) return setError("Write a message.");
    openWhatsApp(lead.phone, text);
    try {
      await logInteraction(orgId, lead.id, {
        kind: "whatsapp",
        outcome: null,
        note: `${listing ? `Shared ${listing.title}` : `Sent “${template?.name ?? "message"}”`}: ${text.slice(0, 300)}`,
        nextFollowUpAt: null,
        propertyId: listing?.id ?? null
      });
      onLogged?.();
    } catch {
      // WhatsApp still opened; the broker can log it by hand.
    }
    onClose();
  }

  return (
    <Modal transparent animationType="slide" visible={visible} onRequestClose={onClose}>
      <View style={{ flex: 1, paddingBottom: keyboard }}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(15,23,42,0.35)" }} onPress={onClose} accessibilityLabel="Close" />
        <View style={{ backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: "88%" }}>
          <FormScroll contentContainerStyle={[styles.content, { paddingTop: 18 }]}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={{ fontSize: 18, fontWeight: "700", color: colors.foreground, flexShrink: 1 }}>WhatsApp {lead.full_name.split(" ")[0]}</Text>
              <Pressable accessibilityLabel="Close" onPress={onClose} hitSlop={12}>
                <Icon name="close" size={22} color={colors.muted} />
              </Pressable>
            </View>

            <Text style={styles.label}>Message</Text>
            <ChipRow>
              {templates.map((t) => (
                <Chip
                  key={t.id}
                  label={t.name}
                  selected={template?.id === t.id}
                  onPress={() => {
                    setEdited(false);
                    setTemplateId(t.id);
                  }}
                />
              ))}
            </ChipRow>

            {listings.length ? (
              <>
                <Text style={styles.label}>Listing</Text>
                <ChipRow>
                  {listings.slice(0, 8).map((l) => (
                    <Chip
                      key={l.id}
                      label={`${l.title} · ${formatINR(l.price)}${l.listing_kind === "rent" ? "/mo" : ""}`}
                      selected={listingId === l.id}
                      onPress={() => {
                        setEdited(false);
                        setListingId(l.id);
                      }}
                    />
                  ))}
                  <Chip label="No listing" selected={!listingId} onPress={() => { setEdited(false); setListingId(null); }} />
                </ChipRow>
              </>
            ) : null}

            <TextInput
              value={text}
              onChangeText={(v) => {
                setEdited(true);
                setText(v);
              }}
              multiline
              accessibilityLabel="Message to send"
              style={[styles.input, { minHeight: 120, textAlignVertical: "top" }]}
            />
            <Text style={[styles.rowSub, { fontSize: 12 }]}>Edit anything before sending. It&apos;s added to the lead&apos;s timeline.</Text>
            <ErrorText message={error} />
            <Button title="Open in WhatsApp" icon="logo-whatsapp" variant="whatsapp" onPress={send} disabled={!lead.phone} />
          </FormScroll>
        </View>
      </View>
    </Modal>
  );
}
