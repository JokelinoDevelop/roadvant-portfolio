import { useLocalSearchParams } from "expo-router";

import { InvalidDriverLinkScreen } from "@/features/driver/detail/invalid-driver-link-screen";
import { requestIdSchema } from "@/features/driver/detail/request-id.schema";
import { MessagesScreen } from "@/features/driver/messages/messages-screen";

export default function MessagesRoute() {
  const params = useLocalSearchParams();
  const requestId = requestIdSchema.safeParse(params.requestId);

  if (!requestId.success) {
    return <InvalidDriverLinkScreen detailSource="deliveries" />;
  }

  return <MessagesScreen key={requestId.data} requestId={requestId.data} />;
}
