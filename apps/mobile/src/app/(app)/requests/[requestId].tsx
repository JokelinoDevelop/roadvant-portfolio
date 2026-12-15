import { useLocalSearchParams } from "expo-router";

import { DriverDetailScreen } from "@/features/driver/detail/driver-detail-screen";
import { InvalidDriverLinkScreen } from "@/features/driver/detail/invalid-driver-link-screen";
import { requestIdSchema } from "@/features/driver/detail/request-id.schema";

export default function DetailScreen() {
  const params = useLocalSearchParams();
  const requestId = requestIdSchema.safeParse(params.requestId);

  if (!requestId.success) {
    return <InvalidDriverLinkScreen detailSource="requests" />;
  }

  return <DriverDetailScreen key={requestId.data} requestId={requestId.data} />;
}
