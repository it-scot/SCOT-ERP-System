import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DepartmentsController } from './departments/departments.controller';
import { LetterModule } from './letters/letter.module';
import { PrismaModule } from './prisma/prisma.module';
import { SettingsModule } from './settings/settings.module';
import { UserModule } from './users/user.module';

@Module({
  imports: [PrismaModule, UserModule, LetterModule, SettingsModule],
  controllers: [AppController, DepartmentsController],
  providers: [AppService],
})
export class AppModule {}
