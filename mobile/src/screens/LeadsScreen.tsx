import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, Pressable, Text, View } from "react-native";
import { LeadFilterSheet, SORTS } from "../components/LeadFilterSheet";
import { NotificationBell } from "../components/NotificationBell";
import { Button, ErrorText, Icon, LeadRow, SearchBox, colors, styles } from "../components/ui";
import { RowSkeleton } from "../components/Skeleton";
import { MicButton } from "../components/MicButton";
import { PAGE_SIZE, listLeads } from "../lib/data";
import { DEFAULT_LEAD_FILTER, filterCount, type LeadFilter, type ScoreBand } from "../lib/logic";
import { labelFor } from "../lib/shared";
import { useSession } from "../lib/session";
import type { LeadListItem } from "../lib/types";
import { Segments } from "./tools/common";

const BANDS: { value: ScoreBand; label: string }[] = [
  { value: "all", label: "All" },
  { value: "hot", label: "Hot" },
  { value: "warm", label: "Warm" },
  { value: "cold", label: "Cold" }
];

/** What the filter is showing, in words: "Contacted · Facebook · Best score". */
function describe(f: LeadFilter) {
  const stage = f.status === "open" ? null : f.status === "ready" ? "Ready to share" : f.status === "all" ? "Every lead" : labelFor("status", f.status);
  return [stage, f.source ? labelFor("source", f.source) : null, f.sort === "follow_up" ? null : `${SORTS.find((s) => s.value === f.sort)?.label} first`].filter(Boolean).join(" · ");
}

export function LeadsScreen({ openLead, addLead }: { openLead: (id: string) => void; addLead: () => void }) {
  const { org } = useSession();
  const [filter, setFilter] = useState<LeadFilter>(DEFAULT_LEAD_FILTER);
  const [filtering, setFiltering] = useState(false);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [leads, setLeads] = useState<LeadListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Wait for typing to pause before searching.
  useEffect(() => {
    const t = setTimeout(() => setQ(search), 350);
    return () => clearTimeout(t);
  }, [search]);

  const request = useRef(0); // a slow answer for an earlier filter must not replace a newer one
  const load = useCallback(
    async (nextPage: number) => {
      if (!org) return;
      const mine = ++request.current;
      setLoading(true);
      setError(null);
      try {
        const res = await listLeads(org.orgId, { ...filter, q, page: nextPage });
        if (mine !== request.current) return;
        setLeads((prev) => (nextPage === 0 ? res.leads : [...prev, ...res.leads]));
        setTotal(res.total);
        setPage(nextPage);
      } catch (e) {
        if (mine === request.current) setError((e as Error).message);
      } finally {
        if (mine === request.current) setLoading(false);
      }
    },
    [org, filter, q]
  );

  useEffect(() => {
    load(0);
  }, [load]);

  const chosen = filterCount(filter);
  const hasMore = (page + 1) * PAGE_SIZE < total;

  return (
    <View style={styles.screen}>
      <View style={{ padding: 16, paddingBottom: 8, gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={styles.h1}>Leads</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Button title="Add lead" icon="person-add-outline" onPress={addLead} />
            <NotificationBell />
          </View>
        </View>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <SearchBox placeholder="Name, phone or email" value={search} onChangeText={setSearch} autoCapitalize="none" returnKeyType="search" />
          </View>
          <MicButton onText={(t) => setSearch(t.replace(/[.?!]$/, ""))} />
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Pressable
            onPress={() => setFiltering(true)}
            accessibilityRole="button"
            accessibilityLabel={chosen ? `Filter, ${chosen} chosen` : "Filter"}
            style={[styles.chip, { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 12, height: 42 }, chosen > 0 && { borderColor: colors.brand, backgroundColor: colors.brandSoft }]}
          >
            <Icon name="options-outline" color={colors.brand} />
            <Text style={[styles.chipText, { fontWeight: "600", color: colors.brand }]}>{chosen ? `Filter · ${chosen}` : "Filter"}</Text>
          </Pressable>
          <View style={{ flex: 1 }}>
            <Segments value={filter.band} options={BANDS} onChange={(band) => setFilter((f) => ({ ...f, band }))} />
          </View>
        </View>
        <ErrorText message={error} />
        <Text style={styles.muted}>{loading && page === 0 ? " " : [`${total} lead${total === 1 ? "" : "s"}`, describe(filter)].filter(Boolean).join(" · ")}</Text>
      </View>
      <FlatList
        data={leads}
        keyExtractor={(l) => l.id}
        renderItem={({ item }) => <LeadRow lead={item} onPress={() => openLead(item.id)} />}
        onEndReached={() => hasMore && !loading && load(page + 1)}
        onEndReachedThreshold={0.5}
        refreshing={loading && page === 0 && leads.length > 0}
        onRefresh={() => load(0)}
        ListEmptyComponent={
          loading ? <RowSkeleton /> : <Text style={[styles.muted, { padding: 16 }]}>No leads here. Try another score, filter or search.</Text>
        }
      />
      <LeadFilterSheet
        visible={filtering}
        value={filter}
        onClose={() => setFiltering(false)}
        onApply={(f) => {
          setFilter(f);
          setFiltering(false);
        }}
      />
    </View>
  );
}
