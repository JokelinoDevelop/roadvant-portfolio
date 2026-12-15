import { IUpdateUser, updateUserSchema } from "./dto/update-user.dto";
import { UsersService } from "./users.service";

type UpdateUserResult = Awaited<ReturnType<UsersService["updateById"]>>;

export function toUpdateUserResponse(result: UpdateUserResult): IUpdateUser {
  return {
    email: result.email,
    name: result.name,
    role: updateUserSchema.shape.role.parse(result.role),
  };
}
