import { createZodDto } from "nestjs-zod";
import { z } from "zod";

const nextLoadNumberResponseSchema = z.object({
  /**
   * The number after the organization's highest in the sequence its latest
   * load uses; null when its latest load number has no number to continue.
   */
  loadNumber: z.string().nullable(),
});

export class NextLoadNumberResponseDto extends createZodDto(
  nextLoadNumberResponseSchema
) {}

export type NextLoadNumberResponseInput = z.input<
  typeof nextLoadNumberResponseSchema
>;
