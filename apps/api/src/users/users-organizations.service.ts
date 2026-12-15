import { Injectable } from "@nestjs/common";

import { UsersOrganizationsRepository } from "./users-organizations.repository";

@Injectable()
export class UsersOrganizationsService {
  constructor(
    private readonly usersOrganizationsRepository: UsersOrganizationsRepository
  ) {}

  getUserOrganizations(userId: string) {
    return this.usersOrganizationsRepository.getUserOrganizations(userId);
  }
}
