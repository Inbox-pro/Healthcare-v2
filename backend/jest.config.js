module.exports = {
  maxWorkers: 2,
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: 'src',
  testRegex: '.*\\.spec\\.ts$',
  transform: {
    '^.+\\.(t|j)s$': 'ts-jest',
  },
  collectCoverageFrom: [
    '**/*.(t|j)s',
    '!**/*.module.(t|j)s',
    '!**/index.(t|j)s',
    '!main.(t|j)s',
    '!**/*.interface.(t|j)s',
    '!**/*.dto.(t|j)s',
    '!**/*.schema.(t|j)s',
  ],
  coverageDirectory: '../coverage',
  testEnvironment: 'node',
};

