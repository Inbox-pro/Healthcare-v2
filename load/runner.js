#!/usr/bin/env node
/**
 * Cross-platform k6 runner for Inbox Health HMS
 * Discovers system k6 or falls back to bundled load/bin/k6.exe.
 * Always executes with cwd set to the project root for consistent report paths.
 */
const { spawnSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const projectRoot = path.resolve(__dirname, '..');

function findK6Binary() {
  // 1. Check local load/bin/k6.exe
  const localWin = path.resolve(__dirname, 'bin/k6.exe');
  const localUnix = path.resolve(__dirname, 'bin/k6');
  if (process.platform === 'win32' && fs.existsSync(localWin)) {
    return localWin;
  }
  if (fs.existsSync(localUnix)) {
    return localUnix;
  }

  // 2. Check if k6 is available in PATH
  const checkCmd = process.platform === 'win32' ? 'where.exe' : 'which';
  const check = spawnSync(checkCmd, ['k6'], { encoding: 'utf8' });
  if (check.status === 0 && check.stdout.trim()) {
    return 'k6';
  }

  // 3. Check node_modules/.bin/k6
  const nmBin = path.resolve(__dirname, '../node_modules/.bin/k6.exe');
  if (fs.existsSync(nmBin)) {
    return nmBin;
  }

  return 'k6';
}

const k6Bin = findK6Binary();
const rawArgs = process.argv.slice(2);

// If first arg is not "run" or other k6 command, default to "run"
if (rawArgs.length > 0 && !['run', 'version', 'help', 'login', 'cloud'].includes(rawArgs[0])) {
  rawArgs.unshift('run');
}

// Ensure file paths are resolved relative to caller's cwd before switching cwd to projectRoot
const args = rawArgs.map(arg => {
  if (arg.endsWith('.js') || arg.endsWith('.ts')) {
    const full = path.resolve(process.cwd(), arg);
    if (fs.existsSync(full)) {
      return path.relative(projectRoot, full);
    }
  }
  return arg;
});

// Ensure load/results and load/reports directories exist
const resultsDir = path.resolve(projectRoot, 'load/results');
const reportsDir = path.resolve(projectRoot, 'load/reports');
if (!fs.existsSync(resultsDir)) fs.mkdirSync(resultsDir, { recursive: true });
if (!fs.existsSync(reportsDir)) fs.mkdirSync(reportsDir, { recursive: true });

const result = spawnSync(k6Bin, args, {
  stdio: 'inherit',
  shell: true,
  cwd: projectRoot,
  env: process.env,
});

process.exit(result.status || 0);
