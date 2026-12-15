import { useLocalSearchParams } from "expo-router";
import { z } from "zod";

import { InvalidDriverLinkScreen } from "@/features/driver/detail/invalid-driver-link-screen";
import { requestIdSchema } from "@/features/driver/detail/request-id.schema";
import { ProofCaptureScreen } from "@/features/driver/proof/proof-capture-screen";

export default function ProofCaptureRoute() {
  const params = useLocalSearchParams();
  const requestId = requestIdSchema.safeParse(params.requestId);
  const stopId = z.uuid().safeParse(params.stopId);

  if (!(requestId.success && stopId.success)) {
    return <InvalidDriverLinkScreen detailSource="deliveries" />;
  }

  return (
    <ProofCaptureScreen
      key={`${requestId.data}:${stopId.data}`}
      requestId={requestId.data}
      stopId={stopId.data}
    />
  );
}
