const fs = require('fs');
const path = require('path');

const backendDir = fs.realpathSync(path.resolve(__dirname, '../backend')).replace(/\\/g, '/');
const projectRoot = path.dirname(backendDir);
const backendNodeModules = path.resolve(backendDir, 'node_modules');

// Ensure ts-jest and Jest internal loaders locate packages in backend/node_modules
if (!process.env.NODE_PATH) {
  process.env.NODE_PATH = backendNodeModules;
} else if (!process.env.NODE_PATH.includes(backendNodeModules)) {
  process.env.NODE_PATH = `${backendNodeModules}${path.delimiter}${process.env.NODE_PATH}`;
}
require('module').Module._initPaths();

const tsJestPath = require.resolve('ts-jest', { paths: [backendDir] });

module.exports = {
  maxWorkers: 2,
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: projectRoot,
  testMatch: ['<rootDir>/unit-tests/**/*.spec.ts'],
  moduleDirectories: ['node_modules', path.posix.join(backendDir, 'node_modules')],
  modulePaths: [path.posix.join(backendDir, 'node_modules')],
  moduleNameMapper: {
    '^@nestjs/(.*)$': path.posix.join(backendDir, 'node_modules/@nestjs/$1'),
    '^@prisma/client$': path.posix.join(backendDir, 'node_modules/@prisma/client'),
    '^@prisma/(.*)$': path.posix.join(backendDir, 'node_modules/@prisma/$1'),
  },
  transform: {
    '^.+\\.(t|j)s$': [
      tsJestPath,
      {
        tsconfig: path.posix.join(projectRoot, 'unit-tests/tsconfig.spec.json'),
        diagnostics: false,
      },
    ],
  },
  collectCoverageFrom: [
    '<rootDir>/backend/src/**/*.ts',
    '!<rootDir>/backend/src/**/*.module.ts',
    '!<rootDir>/backend/src/**/index.ts',
    '!<rootDir>/backend/src/main.ts',
    '!<rootDir>/backend/src/**/*.interface.ts',
    '!<rootDir>/backend/src/**/*.dto.ts',
    '!<rootDir>/backend/src/**/*.schema.ts',
    '!<rootDir>/backend/src/test/**',
    '!**/node_modules/**',
  ],
  coverageDirectory: '<rootDir>/unit-tests/coverage',
  testEnvironment: 'node',
};
