import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { AdminGuard, AuthGuard, CurrentUser, type AuthUser } from '../common/auth.guard';
import { ListLogsQueryDto, UpdateUserFlagsDto } from './admin.dto';
import { AdminService } from './admin.service';

@Controller('admin')
@UseGuards(AuthGuard, AdminGuard)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('users')
  listUsers() {
    return this.admin.listUsers();
  }

  @Patch('users/:id')
  updateUser(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateUserFlagsDto) {
    return this.admin.updateUser(user.id, id, dto);
  }

  @Post('users/:id/reset-password')
  resetPassword(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.admin.resetPassword(user.id, id);
  }

  @Get('logs')
  listLogs(@Query() query: ListLogsQueryDto) {
    return this.admin.listLogs(query);
  }
}
