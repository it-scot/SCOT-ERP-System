import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CreateUserDto } from './dto/create-user.dto';
import { FindMeQueryDto } from './dto/find-me-query.dto';
import { FindUsersQueryDto } from './dto/find-users-query.dto';
import { RemoveUserQueryDto } from './dto/remove-user-query.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserService } from './user.service';

@Controller('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateUserDto) {
    return this.userService.create(dto);
  }

  @Get()
  findAll(@Query() query: FindUsersQueryDto) {
    return this.userService.findAll(query);
  }

  @Get('me')
  findMe(@Query() query: FindMeQueryDto) {
    return this.userService.findByEmail(query.email);
  }

  /** Must stay above `:id` so "next-employee-id" is not treated as an id. */
  @Get('next-employee-id')
  peekNextEmployeeId() {
    return this.userService.peekNextEmployeeId();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.userService.findOne(id);
  }

  @Patch(':id/profile')
  updateProfile(@Param('id') id: string, @Body() dto: UpdateProfileDto) {
    return this.userService.updateProfile(id, dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateUserDto) {
    return this.userService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Query() query: RemoveUserQueryDto) {
    return this.userService.remove(id, query.actorRole);
  }
}
