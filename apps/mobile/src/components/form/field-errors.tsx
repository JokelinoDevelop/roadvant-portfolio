import type { AnyFieldMeta } from "@tanstack/react-form";
import { View } from "react-native";
import { z } from "zod";

import { AppText } from "@/components/ui/app-text";

type FieldErrorsProps = {
  meta: AnyFieldMeta;
};

const fieldErrorSchema = z.object({ message: z.string() });

export const FieldErrors = ({ meta }: FieldErrorsProps) => {
  if (!meta.isTouched || meta.errors.length === 0) {
    return null;
  }

  return (
    <View className="gap-y-1">
      {meta.errors.map((error, index) => {
        const parsed = fieldErrorSchema.safeParse(error);

        return (
          <AppText
            key={index}
            selectable
            className="text-meta text-destructive px-4"
          >
            {parsed.success ? parsed.data.message : String(error)}
          </AppText>
        );
      })}
    </View>
  );
};
