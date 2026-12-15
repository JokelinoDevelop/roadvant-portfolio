import { useLocalSearchParams } from "expo-router";

import { DeliveryScreen } from "@/features/driver/delivery/delivery-screen";
import { InvalidDriverLinkScreen } from "@/features/driver/detail/invalid-driver-link-screen";
import { requestIdSchema } from "@/features/driver/detail/request-id.schema";

export default function DetailScreen() {
  const params = useLocalSearchParams();
  const requestId = requestIdSchema.safeParse(params.requestId);

  if (!requestId.success) {
    return <InvalidDriverLinkScreen detailSource="deliveries" />;
  }

  return <DeliveryScreen key={requestId.data} requestId={requestId.data} />;
}
