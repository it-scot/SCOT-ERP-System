import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DepartmentsController } from './departments/departments.controller';
import { PrismaModule } from './prisma/prisma.module';
import { UserModule } from './users/user.module';

@Module({
  imports: [PrismaModule, UserModule],
  controllers: [AppController, DepartmentsController],
  providers: [AppService],
})
export class AppModule {}
