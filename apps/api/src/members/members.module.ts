import { Module } from "@nestjs/common";

import { MembersController } from "./members.controller";
import { MembersRepository } from "./members.repository";
import { MembersService } from "./members.service";

@Module({
  controllers: [MembersController],
  exports: [MembersService],
  providers: [MembersRepository, MembersService],
})
export class MembersModule {}
