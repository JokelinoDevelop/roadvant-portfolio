import { applyDecorators, HttpStatus } from "@nestjs/common";
import { ApiResponse } from "@nestjs/swagger";

import { ApiErrorDto } from "../schemas/api-error.schema";

const descriptions: Partial<Record<HttpStatus, string>> = {
  [HttpStatus.BAD_REQUEST]: "The request failed validation",
  [HttpStatus.UNAUTHORIZED]: "No valid session",
  [HttpStatus.FORBIDDEN]: "Not allowed to perform this action",
  [HttpStatus.NOT_FOUND]: "The resource does not exist",
  [HttpStatus.CONFLICT]: "Conflicts with the current state",
  [HttpStatus.TOO_MANY_REQUESTS]: "Too many requests",
  [HttpStatus.INTERNAL_SERVER_ERROR]: "Unexpected server error",
  [HttpStatus.BAD_GATEWAY]:
    "An outside service (such as email) did not accept the request",
};

/** Documents one or more normalized error responses for an API operation. */
export function ApiErrors(...statuses: HttpStatus[]) {
  return applyDecorators(
    ...statuses.map((status) =>
      ApiResponse({
        description: descriptions[status],
        status,
        type: ApiErrorDto,
      })
    )
  );
}
