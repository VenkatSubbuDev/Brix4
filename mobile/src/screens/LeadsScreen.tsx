import { useCallback, useEffect, useState } from "react";
import { FlatList, ScrollView, Text, View } from "react-native";
import { Button, Chip, ErrorText, LeadRow, SearchBox, styles } from "../components/ui";
import { RowSkeleton } from "../components/Skeleton";
import { MicButton } from "../components/MicButton";
import { PAGE_SIZE, listLeads } from "../lib/data";
import { LEAD_STATUSES } from "../lib/shared";
import { useSession } from "../lib/session";
import type { LeadListItem } from "../lib/types";

// "Ready to share" = qualified open leads (score 60+ with budget and locality confirmed), best first.
const TABS = [{ value: "open", label: "Open" }, { value: "ready", label: "Ready to share" }, ...LEAD_STATUSES, { value: "all", label: "All" }];

export function LeadsScreen({ openLead, addLead }: { openLead: (id: string) => void; addLead: () => void }) {
  const { org } = useSession();
  const [status, setStatus] = useState("open");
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

  const load = useCallback(
    async (nextPage: number) => {
      if (!org) return;
      setLoading(true);
      setError(null);
      try {
        const res = await listLeads(org.orgId, { status, q, page: nextPage });
        setLeads((prev) => (nextPage === 0 ? res.leads : [...prev, ...res.leads]));
        setTotal(res.total);
        setPage(nextPage);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setLoading(false);
      }
    },
    [org, status, q]
  );

  useEffect(() => {
    load(0);
  }, [load]);

  const hasMore = (page + 1) * PAGE_SIZE < total;

  return (
    <View style={styles.screen}>
      <View style={{ padding: 16, paddingBottom: 8, gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={styles.h1}>Leads</Text>
          <Button title="Add lead" icon="person-add-outline" onPress={addLead} />
        </View>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <SearchBox placeholder="Name, phone or email" value={search} onChangeText={setSearch} autoCapitalize="none" returnKeyType="search" />
          </View>
          <MicButton onText={(t) => setSearch(t.replace(/[.?!]$/, ""))} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {TABS.map((t) => (
            <Chip key={t.value} label={t.label} selected={status === t.value} onPress={() => setStatus(t.value)} />
          ))}
        </ScrollView>
        <ErrorText message={error} />
        <Text style={styles.muted}>{loading && page === 0 ? " " : `${total} lead${total === 1 ? "" : "s"}`}</Text>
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
          loading ? <RowSkeleton /> : <Text style={[styles.muted, { padding: 16 }]}>No leads here. Try another stage or search.</Text>
        }
      />
    </View>
  );
}
