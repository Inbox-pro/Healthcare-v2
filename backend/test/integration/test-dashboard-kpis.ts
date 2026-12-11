import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../src/app.module';
import { DashboardService } from '../../src/dashboard/dashboard.service';
import { PrismaService } from '../../src/database/prisma.service';

async function runDashboardVerification() {
  console.log('--- STARTING DASHBOARD SERVICE VERIFICATION ---');
  const app = await NestFactory.createApplicationContext(AppModule, { logger: false });
  const dashboardService = app.get(DashboardService);
  const prisma = app.get(PrismaService);

  try {
    // 1. Super Admin User context (Global View)
    const superAdminUser = {
      id: 'super-admin-id',
      email: 'admin@demo.com',
      role: 'super_admin',
      hospitalId: null,
    };

    console.log('\n[1] Verifying Super Admin Global Dashboard Stats:');
    const globalStats = await dashboardService.getStats(superAdminUser);
    console.log('Global Stats:', JSON.stringify(globalStats, null, 2));

    // Assertions for Super Admin
    if (typeof globalStats.totalPatients !== 'number' || globalStats.totalPatients < 0) {
      throw new Error(`Invalid totalPatients: ${globalStats.totalPatients}`);
    }
    if (typeof globalStats.bedOccupancyRate !== 'number' || globalStats.bedOccupancyRate < 0 || globalStats.bedOccupancyRate > 100) {
      throw new Error(`Invalid bedOccupancyRate: ${globalStats.bedOccupancyRate}`);
    }
    if (globalStats.totalBeds > 0) {
      const calculatedRate = Math.round((globalStats.occupiedBeds / globalStats.totalBeds) * 100);
      if (globalStats.bedOccupancyRate !== calculatedRate) {
        throw new Error(`Bed occupancy rate mismatch! calculated: ${calculatedRate}, got: ${globalStats.bedOccupancyRate}`);
      }
      console.log(`✓ Bed Occupancy verification passed: ${globalStats.occupiedBeds}/${globalStats.totalBeds} (${globalStats.bedOccupancyRate}%)`);
    }

    // 2. Hospital Admin User context (Tenant-Isolated View)
    const tenantUser = {
      id: 'hosp-admin-id',
      email: 'hospadmin@demo.com',
      role: 'hospital_admin',
      hospitalId: '6ac5dc4ed073c207e2873064',
    };

    console.log('\n[2] Verifying Hospital Admin Tenant-Scoped Dashboard Stats:');
    const tenantStats = await dashboardService.getStats(tenantUser);
    console.log('Tenant Stats:', JSON.stringify(tenantStats, null, 2));

    // Confirm tenant isolation: tenant counts must be <= global counts
    if (tenantStats.totalPatients > globalStats.totalPatients) {
      throw new Error('Tenant isolation breach! Tenant patients > global patients');
    }
    console.log(`✓ Tenant isolation verified: ${tenantStats.totalPatients} patients <= ${globalStats.totalPatients} global`);

    // 3. Weekly & 30-Day Traffic Trend Verification
    console.log('\n[3] Verifying 7-Day & 30-Day Traffic Trends:');
    const trend7 = await dashboardService.getWeeklyTrend(superAdminUser, 7);
    console.log(`7-day trend items count: ${trend7.length}`);
    if (trend7.length !== 7) {
      throw new Error(`Expected 7 trend points, got ${trend7.length}`);
    }
    const lastDay7 = trend7[trend7.length - 1];
    if (lastDay7.day !== 'Today') {
      throw new Error(`Expected last day to be 'Today', got ${lastDay7.day}`);
    }
    console.log('7-day trend sample:', trend7.slice(-3));
    console.log('✓ 7-day trend format and "Today" label verified');

    const trend30 = await dashboardService.getWeeklyTrend(superAdminUser, 30);
    console.log(`30-day trend items count: ${trend30.length}`);
    if (trend30.length !== 30) {
      throw new Error(`Expected 30 trend points, got ${trend30.length}`);
    }
    console.log('✓ 30-day trend format verified');

    // 4. Monthly Financials Verification
    console.log('\n[4] Verifying Monthly Financial Revenue & Collections:');
    const financials = await dashboardService.getMonthlyFinancials(superAdminUser, 6);
    console.log('Monthly financials count:', financials.length);
    console.log('Monthly financials data:', financials);
    if (financials.length !== 6) {
      throw new Error(`Expected 6 monthly buckets, got ${financials.length}`);
    }
    financials.forEach((f) => {
      if (typeof f.month !== 'string' || typeof f.invoiced !== 'number' || typeof f.collections !== 'number') {
        throw new Error(`Invalid financial structure in: ${JSON.stringify(f)}`);
      }
    });
    console.log('✓ Monthly financials aggregation verified');

    // 5. Department Patient Share Verification
    console.log('\n[5] Verifying Department Stats:');
    const deptStats = await dashboardService.getDepartmentStats(superAdminUser);
    console.log('Department stats count:', deptStats.length);
    if (deptStats.length > 0) {
      console.log('Department sample:', deptStats[0]);
      if (typeof deptStats[0].value !== 'number' || typeof deptStats[0].name !== 'string') {
        throw new Error('Department stats must have name and value properties for Recharts compatibility');
      }
    }
    console.log('✓ Department stats verification passed');

    console.log('\n========================================');
    console.log('ALL DASHBOARD KPI VERIFICATIONS PASSED!');
    console.log('========================================');
  } catch (error) {
    console.error('VERIFICATION FAILED:', error);
    process.exit(1);
  } finally {
    await app.close();
  }
}

runDashboardVerification();
