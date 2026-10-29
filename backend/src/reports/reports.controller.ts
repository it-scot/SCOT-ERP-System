import { Controller, Get, Query } from '@nestjs/common';
import { FindDepartmentReportQueryDto } from './dto/find-department-report-query.dto';
import { ReportsService } from './reports.service';

@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('department')
  department(@Query() query: FindDepartmentReportQueryDto) {
    return this.reports.department(query);
  }
}
