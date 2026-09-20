/** Unit test config. This scaffold's automated coverage lives in the
 * integration suite (jest-e2e.config.js) since almost all logic here is
 * transaction/DB-backed; this config exists so `pnpm test` has somewhere
 * to look and succeeds cleanly if/when unit tests are added later. */
module.exports = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '.',
  testEnvironment: 'node',
  testRegex: 'src/.*\\.spec\\.ts$',
  transform: { '^.+\\.(t|j)s$': 'ts-jest' },
  passWithNoTests: true,
};
