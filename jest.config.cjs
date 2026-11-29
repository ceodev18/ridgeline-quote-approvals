/** @type {import('jest').Config} */
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  roots: ["<rootDir>/packages", "<rootDir>/apps"],
  testMatch: ["**/__tests__/**/*.test.ts"],
  moduleNameMapper: {
    "^(\\.{1,2}/.*)\\.js$": "$1",
    "^@ridgeline/shared$": "<rootDir>/packages/shared/src/index.ts",
    "^@ridgeline/domain$": "<rootDir>/packages/domain/src/index.ts",
    "^@ridgeline/application$": "<rootDir>/packages/application/src/index.ts",
    "^@ridgeline/infrastructure$": "<rootDir>/packages/infrastructure/src/index.ts",
    "^@ridgeline/api$": "<rootDir>/apps/api/src/index.ts"
  }
};