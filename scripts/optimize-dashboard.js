const fs = require('fs');
const path = require('path');

const filePath = path.resolve(__dirname, '../backend/src/dashboard/dashboard.service.ts');
let code = fs.readFileSync(filePath, 'utf8');

// 1. Add class properties
const target1 = 'export class DashboardService {\n  private readonly logger = new Logger(DashboardService.name);';
const replace1 = [
  'export class DashboardService {',
  '  private readonly logger = new Logger(DashboardService.name);',
  '  private readonly statsCache = new Map<string, { timestamp: number; data: any }>();',
  '  private readonly STATS_CACHE_TTL_MS = 5000;'
].join('\n');

if (!code.includes('statsCache')) {
  code = code.replace(target1, replace1);
}

// 2. Add cache lookup at top of getStats
const target2 = [
  '    const { date: todayStr, startOfDay: todayStart, endOfDay: todayEnd } =',
  '      getHospitalDateBounds(options?.date, options?.tz);'
].join('\n');

const replace2 = [
  '    const { date: todayStr, startOfDay: todayStart, endOfDay: todayEnd } =',
  '      getHospitalDateBounds(options?.date, options?.tz);',
  '',
  '    const hospKey = currentUser?.hospitalId ? String(currentUser.hospitalId) : "all";',
  '    const roleKey = currentUser?.role ? String(currentUser.role) : "user";',
  '    const cacheKey = "stats_" + hospKey + "_" + roleKey + "_" + todayStr;',
  '    const cached = this.statsCache.get(cacheKey);',
  '    if (cached && (Date.now() - cached.timestamp < this.STATS_CACHE_TTL_MS)) {',
  '      return cached.data;',
  '    }'
].join('\n');

if (!code.includes('const cacheKey = "stats_"')) {
  code = code.replace(target2, replace2);
}

// 3. Save to cache before returning in Postgres block
const target3 = 'return {\n          totalPatients: pgTotalPatients,';
const replace3 = 'const statsResult = {\n          totalPatients: pgTotalPatients,';
if (code.includes(target3)) {
  code = code.replace(target3, replace3);
  const target4 = 'hospitalDate: todayStr,\n        };';
  const replace4 = 'hospitalDate: todayStr,\n        };\n        this.statsCache.set(cacheKey, { timestamp: Date.now(), data: statsResult });\n        return statsResult;';
  code = code.replace(target4, replace4);
}

// 4. Save to cache before returning in Mongo block
const target5 = 'return {\n      totalPatients,\n      newPatientsToday,';
const replace5 = 'const mongoStatsResult = {\n      totalPatients,\n      newPatientsToday,';
if (code.includes(target5)) {
  code = code.replace(target5, replace5);
  const target6 = 'hospitalDate: todayStr,\n    };';
  const replace6 = 'hospitalDate: todayStr,\n    };\n    this.statsCache.set(cacheKey, { timestamp: Date.now(), data: mongoStatsResult });\n    return mongoStatsResult;';
  code = code.replace(target6, replace6);
}

// 5. Add cache lookup at top of getWeeklyTrend
const target7 = '    const safeDays = Math.min(Math.max(daysCount, 7), 30);';
const replace7 = [
  '    const hospKey = currentUser?.hospitalId ? String(currentUser.hospitalId) : "all";',
  '    const roleKey = currentUser?.role ? String(currentUser.role) : "user";',
  '    const trendKey = "trend_" + hospKey + "_" + roleKey + "_" + daysCount + "_" + (tz || "");',
  '    const cachedTrend = this.statsCache.get(trendKey);',
  '    if (cachedTrend && (Date.now() - cachedTrend.timestamp < this.STATS_CACHE_TTL_MS)) {',
  '      return cachedTrend.data;',
  '    }',
  '',
  '    const safeDays = Math.min(Math.max(daysCount, 7), 30);'
].join('\n');

if (!code.includes('const trendKey = "trend_"')) {
  code = code.replace(target7, replace7);
}

// 6. Save to cache before returning in getWeeklyTrend
const target8 = 'return days;\n  }';
const replace8 = 'this.statsCache.set(trendKey, { timestamp: Date.now(), data: days });\n    return days;\n  }';
if (!code.includes('this.statsCache.set(trendKey')) {
  code = code.replace(target8, replace8);
}

fs.writeFileSync(filePath, code, 'utf8');
console.log('Successfully optimized DashboardService with in-memory TTL caching!');

