import BriefingClient from "@/components/BriefingClient";
import seedData from "@/data/seed-digests.json";
import type { DailyDigest, InitialBriefingData } from "@/types/digest";

export default function HomePage() {
  const digests = [...((seedData as { digests: DailyDigest[] }).digests || [])].sort(
    (a, b) => b.date.localeCompare(a.date)
  );

  const initialData: InitialBriefingData = {
    digests,
    states: { bookmarks: [], readIds: [] },
    storageMode: "local",
  };

  return <BriefingClient initialData={initialData} />;
}
