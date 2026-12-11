import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import * as path from 'path';
import { AppointmentsModule } from './appointments/appointments.module';
import { AuthModule } from './auth/auth.module';
import { ConsultationsModule } from './consultations/consultations.module';
import { PrescriptionsModule } from './prescriptions/prescriptions.module';
import { PharmacyModule } from './pharmacy/pharmacy.module';
import { LaboratoryModule } from './laboratory/laboratory.module';
import { RadiologyModule } from './radiology/radiology.module';
import { IpdModule } from './ipd/ipd.module';
import configuration from './config/configuration';
import { DatabaseModule } from './database/database.module';
import { HospitalsModule } from './hospitals/hospitals.module';
import { DepartmentsModule } from './departments/departments.module';
import { DoctorAvailabilityModule } from './doctor-availability/doctor-availability.module';
import { DoctorsModule } from './doctors/doctors.module';
import { NursesModule } from './nurses/nurses.module';
import { PatientsModule } from './patients/patients.module';
import { RbacModule } from './rbac/rbac.module';
import { StaffModule } from './staff/staff.module';
import { UsersModule } from './users/users.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { BillingModule } from './billing/billing.module';
import { EmergencyModule } from './emergency/emergency.module';
import { AuditModule } from './audit/audit.module';
import { BloodBankModule } from './blood-bank/blood-bank.module';
import { AmbulanceModule } from './ambulance/ambulance.module';
import { OperationTheatreModule } from './operation-theatre/operation-theatre.module';
import { DocumentsModule } from './documents/documents.module';
import { NotificationsModule } from './notifications/notifications.module';
import { InsuranceModule } from './insurance/insurance.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { TenantContextInterceptor } from './common/interceptors/tenant-context.interceptor';

const isTestEnv = process.env.NODE_ENV === 'test';
const envFile = isTestEnv ? '../.env.test' : '../.env';
const envPath = path.resolve(__dirname, envFile);

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      envFilePath: isTestEnv ? [envPath, '.env.test'] : [envPath, '.env'],
    }),
    DatabaseModule,
    HospitalsModule,
    AuthModule,
    RbacModule,
    UsersModule,
    DepartmentsModule,
    DoctorsModule,
    NursesModule,
    StaffModule,
    DoctorAvailabilityModule,
    PatientsModule,
    AppointmentsModule,
    ConsultationsModule,
    PrescriptionsModule,
    PharmacyModule,
    LaboratoryModule,
    RadiologyModule,
    IpdModule,
    DashboardModule,
    BillingModule,
    EmergencyModule,
    AuditModule,
    BloodBankModule,
    AmbulanceModule,
    OperationTheatreModule,
    DocumentsModule,
    NotificationsModule,
    InsuranceModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_INTERCEPTOR,
      useClass: TenantContextInterceptor,
    },
  ],
})
export class AppModule {}

