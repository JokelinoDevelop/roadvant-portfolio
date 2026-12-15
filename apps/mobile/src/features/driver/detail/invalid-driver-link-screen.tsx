import { Link } from "expo-router";

import { SafeAreaView } from "@/components/safe-area-view";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

import type { DriverDetailSource } from "../driver.keys";

type InvalidDriverLinkScreenProps = { detailSource: DriverDetailSource };

export function InvalidDriverLinkScreen({
  detailSource,
}: InvalidDriverLinkScreenProps) {
  const isRequest = detailSource === "requests";

  return (
    <SafeAreaView
      className="bg-background flex-1"
      edges={["top", "left", "right", "bottom"]}
    >
      <EmptyState
        illustration="link-expired"
        title="Invalid link"
        message="This link does not contain a valid request identifier. Open the item from your list."
        action={
          <Link
            href={isRequest ? "/(app)/requests" : "/(app)/deliveries"}
            replace
            asChild
          >
            <Button
              title={isRequest ? "Back to Requests" : "Back to Deliveries"}
              accessibilityRole="link"
            />
          </Link>
        }
      />
    </SafeAreaView>
  );
}
