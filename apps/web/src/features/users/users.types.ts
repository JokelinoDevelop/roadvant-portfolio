import type {
  FindAllUsersResponseDtoOutput,
  UsersControllerCreateUserData,
  UsersControllerFindAllData,
  UsersControllerUpdateUserByIdData,
} from "@roadvant/api-client";

export type User = FindAllUsersResponseDtoOutput["data"][number];

export type UsersListQueryParams = UsersControllerFindAllData["query"];

export type CreateUserBody = UsersControllerCreateUserData["body"];

export type UpdateUserBody = UsersControllerUpdateUserByIdData["body"];
